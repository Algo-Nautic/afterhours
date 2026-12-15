#!/usr/bin/env python3
"""Guard the clone-free publisher against existing local sync/cleanup writers."""
import argparse, fcntl, os, pathlib, subprocess, sys
p=argparse.ArgumentParser()
p.add_argument('--workspace',required=True,type=pathlib.Path)
p.add_argument('--owner',required=True)
p.add_argument('--stream',default='afterhours-stream')
p.add_argument('--media',default='afterhours-media')
p.add_argument('--apply',action='store_true')
p.add_argument('--cleanup',action='store_true')
a=p.parse_args()
if a.cleanup and not a.apply:p.error('--cleanup requires --apply')
root=a.workspace.resolve()
cmd=['node',str(pathlib.Path(__file__).with_name('run.mjs')),'--workspace',str(root),'--owner',a.owner,'--stream',a.stream,'--media',a.media]
locks=[]
if a.apply:
    for name in ['compact-sync.lock','cleanup.lock']:
        fp=(root/'work/afterhours-vault-tool'/name).open('a')
        try:fcntl.flock(fp,fcntl.LOCK_EX|fcntl.LOCK_NB)
        except BlockingIOError:sys.exit('Existing publisher/cleanup holds its lock. Lite publication refused.')
        locks.append(fp)
    cmd.append('--apply')
if a.cleanup:cmd.append('--cleanup')
env={**os.environ,'AFTERHOURS_LITE_LOCK_HELD':'1' if a.apply else '0'}
raise SystemExit(subprocess.call(cmd,env=env))
