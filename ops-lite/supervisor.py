#!/usr/bin/env python3
"""Native, opt-in Lite runner. Default is a read-only preflight; never starts on the existing Mac automatically."""
import argparse, fcntl, json, os, pathlib, shutil, signal, socket, subprocess, sys, time, urllib.request
parser=argparse.ArgumentParser()
parser.add_argument('--workspace',required=True,type=pathlib.Path)
parser.add_argument('--owner',required=True)
parser.add_argument('--stream',default='afterhours-stream')
parser.add_argument('--media',default='afterhours-media')
parser.add_argument('--run',action='store_true')
parser.add_argument('--cleanup',action='store_true')
parser.add_argument('--upgrades',action='store_true')
args=parser.parse_args()
root=args.workspace.resolve();work=root/'work';slskd=work/'slskd';vault=work/'afterhours-vault-tool';out=root/'outputs';here=pathlib.Path(__file__).resolve().parent
deps={n:bool(shutil.which(n)) for n in ('python3','node','ffmpeg','ffprobe')}
required=[slskd/'bin/slskd',slskd/'data/slskd.yml',slskd/'data/api-key',slskd/'library_worker.py',slskd/'discovery-import-watch.mjs',vault/'private-passphrase',vault/'stats-sync-config.json',vault/'enrich-catalogue.mjs',out/'music-progress.json',out/'slskd-progress.json',out/'amazon-playlists.json']
missing=[str(p.relative_to(root)) for p in required if not p.is_file()]
free=shutil.disk_usage(root).free
print(json.dumps({'mode':'run' if args.run else 'preflight','dependencies':deps,'missing':missing,'freeDiskBytes':free,'dockerRequired':False,'targetSearches':8,'targetTransfers':3}),flush=True)
if not args.run:sys.exit(0 if all(deps.values()) and not missing else 1)
if missing or not all(deps.values()):sys.exit('Required files or native dependencies missing.')
marker=json.loads((vault/'lite-cutover.json').read_text())
if not(marker.get('enabled') is True and marker.get('host')==socket.gethostname() and marker.get('owner')==args.owner and marker.get('stream')==args.stream and marker.get('media')==args.media):sys.exit('No explicit single-writer cutover marker for this host.')
# Hold both legacy publication/cleanup locks for entire lifetime. Remote cutover also requires the former host to be stopped.
locks=[]
for name in ('lite-supervisor.lock','compact-sync.lock','cleanup.lock'):
    fp=(vault/name).open('a')
    try:fcntl.flock(fp,fcntl.LOCK_EX|fcntl.LOCK_NB)
    except BlockingIOError:sys.exit('A publication/cleanup worker is already running; refusing duplicate writer.')
    locks.append(fp)
env={**os.environ,'AFTERHOURS_LITE_MODE':'1','AFTERHOURS_LITE_LOCK_HELD':'1','AFTERHOURS_MAX_SEARCHES':'8','AFTERHOURS_MAX_ACTIVE':'12','AFTERHOURS_MAX_TRANSFERS':'3','AFTERHOURS_SEARCH_DISPATCH':'4'}
children={};stop=False
def stop_handler(*_):
    global stop
    stop=True
for sig in (signal.SIGTERM,signal.SIGINT):signal.signal(sig,stop_handler)
logs=out/'lite-logs';logs.mkdir(exist_ok=True)
def launch(name,cmd,cwd=root):
    with (logs/(name+'.log')).open('a') as log:
        children[name]=subprocess.Popen(cmd,cwd=cwd,env=env,stdout=log,stderr=subprocess.STDOUT,start_new_session=True)
def running(name):return name in children and children[name].poll() is None
def terminate():
    for child in children.values():
        if child.poll() is None:
            try:os.killpg(child.pid,signal.SIGTERM)
            except ProcessLookupError:pass
    deadline=time.monotonic()+10
    for child in children.values():
        if child.poll() is None:
            try:child.wait(max(0,deadline-time.monotonic()))
            except subprocess.TimeoutExpired:
                try:os.killpg(child.pid,signal.SIGKILL)
                except ProcessLookupError:pass
def spinup():
    if not running('slskd'):launch('slskd',[str(slskd/'bin/slskd'),'--app-dir',str(slskd/'data'),'--config',str(slskd/'data/slskd.yml')],cwd=slskd)
    for _ in range(60):
        if stop:return False
        try:
            with urllib.request.urlopen('http://127.0.0.1:5030/',timeout=2) as r:
                if r.status==200:return True
        except Exception:time.sleep(1)
    return False
publisher=['node',str(here/'run.mjs'),'--workspace',str(root),'--owner',args.owner,'--stream',args.stream,'--media',args.media,'--apply']
if args.cleanup:publisher.append('--cleanup')
acq=['python3','-u',str(slskd/'library_worker.py'),'--metadata-pass','--precision-pass','--refresh-pass','--catalogue-pass','--scheduled-retry']
last_publish=last_acq=last_upgrade=-10**9
try:
    while not stop:
        if not running('slskd'):
            if not spinup():time.sleep(10);continue
        now=time.monotonic()
        if not running('publisher') and now-last_publish>=60:
            launch('publisher',publisher);last_publish=now
        if not running('discovery'):launch('discovery',['node',str(slskd/'discovery-import-watch.mjs')])
        if (vault/'lite-index.json').is_file() and not running('metadata'):launch('metadata',['node',str(vault/'enrich-catalogue.mjs')])
        # Stop scheduling new searches when local disk is low; retain pending sources.
        ample=shutil.disk_usage(root).free>=2*1024**3
        if ample and not running('acquisition') and not running('upgrades') and now-last_acq>=900:
            launch('acquisition',acq);last_acq=now
        elif args.upgrades and ample and not running('acquisition') and not running('upgrades') and (vault/'lite-catalogue-state.json').is_file() and now-last_upgrade>=3600:
            launch('upgrades',['python3','-u',str(slskd/'lossless-upgrade.py')]);last_upgrade=now
        # Bound our redirected logs; children use O_APPEND so in-place truncation
        # cannot leave them writing to a renamed, unlinked file. Only logs are trimmed.
        for name,child in list(children.items()):
            f=logs/(name+'.log')
            if f.exists() and f.stat().st_size>10*1024**2:
                with f.open('rb') as fp:
                    fp.seek(-1024**2,2);tail=fp.read()
                f.write_bytes(tail)
        time.sleep(5)
finally:terminate()
