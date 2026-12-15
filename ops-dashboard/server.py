#!/usr/bin/env python3
"""Read-only loopback operations dashboard. Never serve raw tracker files."""
import argparse, collections, datetime, json, pathlib, subprocess, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE=pathlib.Path(__file__).resolve().parent
PARSER=argparse.ArgumentParser()
PARSER.add_argument('--workspace',type=pathlib.Path,required=True)
PARSER.add_argument('--port',type=int,default=8767)
ARGS=PARSER.parse_args()
ROOT=ARGS.workspace.resolve()
CACHE={'catalogue':None,'error':None}
LOCK=threading.Lock()
def load(name):
    try:return json.loads((ROOT/'outputs'/name).read_text())
    except (OSError,ValueError):return {}
def catalogue_loop():
    while True:
        try:
            result=subprocess.run(['node',str(HERE/'catalogue.mjs'),str(ROOT)],capture_output=True,text=True,check=True,timeout=45)
            data=json.loads(result.stdout)
            with LOCK:CACHE.update(catalogue=data,error=None,checked=time.time())
        except (OSError,ValueError,subprocess.SubprocessError):
            with LOCK:CACHE['error']='Catalogue verification temporarily unavailable; last verified snapshot retained.'
        time.sleep(20)
def transfer(row):
    t=row.get('transfer') or {}
    return {k:t.get(k) for k in ('state','size','bytesTransferred','percentComplete','averageSpeed','bytesRemaining') if t.get(k) is not None}
def snapshot():
    main=load('slskd-progress.json'); up=load('afterhours-lossless-upgrades.json'); sync=load('afterhours-stream-sync-status.json'); cleanup=load('afterhours-cleanup-ledger.json'); meta=load('afterhours-music-features.json')
    with LOCK: cache=dict(CACHE)
    cat=cache.get('catalogue') or {}; linked={str(t['number']):t for t in cat.get('tracks',[]) if t.get('ready') and t.get('number') is not None}
    rows=[]
    for n,r in main.get('tracks',{}).items():
        u=up.get('tracks',{}).get(n,{})
        rows.append({'number':n,'title':r.get('title','Unknown'),'artist':r.get('artist','Unknown'),'status':r.get('status','unknown'),'transfer':transfer(r) if r.get('status')=='queued' else {},'quality':linked.get(n,{}).get('quality'),'published':n in linked,'upgrade':u.get('status'),'upgradeTransfer':transfer(u) if u.get('status')=='queued' else {}})
    formats=collections.Counter(t.get('quality') or 'Unknown' for t in linked.values())
    active=[t for r in rows for t in (r['transfer'],r['upgradeTransfer']) if t]
    return {'time':time.time(),'mainUpdated':main.get('updated_at'),'upgradeUpdated':up.get('updated_at'),'total':len(rows),'published':len(linked) if cat else None,'verifiedCommit':cat.get('commit'),'catalogueChecked':cache.get('checked'),'catalogueWarning':cache.get('error'),'formats':formats,'acquisition':dict(collections.Counter(r['status'] for r in rows)),'upgrades':up.get('counts',{}),'activeTransfers':len(active),'transferSpeed':sum(float(t.get('averageSpeed') or 0) for t in active if 'progress' in str(t.get('state','')).lower()),'cloud':{k:sync.get(k) for k in ('state','updated_at','uploaded_tracks','remote_commit','encrypted_bytes')},'freedBytes':cleanup.get('totalFreed',0),'enriched':len(meta.get('tracks',{})),'rows':rows}
class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        # Bind only to loopback and reject foreign Host headers (DNS rebinding).
        if self.headers.get('Host','') not in {f'127.0.0.1:{ARGS.port}',f'localhost:{ARGS.port}'}:
            self.send_error(403);return
        route=self.path.split('?',1)[0]
        if route=='/api/progress':body=json.dumps(snapshot()).encode(); content='application/json; charset=utf-8'
        elif route=='/':body=(HERE/'index.html').read_bytes();content='text/html; charset=utf-8'
        else:self.send_error(404);return
        self.send_response(200);self.send_header('Content-Type',content);self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');self.send_header('X-Frame-Options','DENY');self.send_header('Cross-Origin-Resource-Policy','same-origin');self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body)
    def log_message(self,*args):pass
if __name__=='__main__':
    threading.Thread(target=catalogue_loop,daemon=True).start()
    print(f'Afterhours operations dashboard: http://127.0.0.1:{ARGS.port}/',flush=True)
    ThreadingHTTPServer(('127.0.0.1',ARGS.port),Handler).serve_forever()
