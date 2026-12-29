# Usage: python3 make.py UVR-MDX-NET-Inst_HQ_4.onnx (needs numpy). Writes vocals.onnx and weights.bin here: the weights at half
# precision, half the download, widened to full precision before use. Computing in half precision too was measurably less exact (-15 dB error; this way -59 dB).
import numpy as np,sys
from collections import Counter
def rv(b,i):
  s=r=0
  while 1:
    c=b[i];i+=1;r|=(c&127)<<s;s+=7
    if c<128:return r,i
def wv(n):
  o=bytearray()
  while 1:
    c=n&127;n>>=7;o.append(c|(128 if n else 0))
    if not n:return bytes(o)
def parse(b):
  i=0;o=[]
  while i<len(b):
    t,i=rv(b,i);f,w=t>>3,t&7
    if w==0:v,i=rv(b,i)
    elif w==2:
      n,i=rv(b,i);v=b[i:i+n];i+=n
    elif w==5:v=b[i:i+4];i+=4
    else:v=b[i:i+8];i+=8
    o.append((f,w,v))
  return o
def ser(fs):
  o=bytearray()
  for f,w,v in fs:
    o+=wv(f<<3|w)
    if w==0:o+=wv(v)
    elif w==2:o+=wv(len(v))+v
    else:o+=v
  return bytes(o)
get=lambda fs,k:[v for f,w,v in fs if f==k]
src=open(sys.argv[1],'rb').read();M=parse(src);G=parse(get(M,7)[0]);blob=bytearray();ops=Counter();worst=0
def tensor(t):
  global worst
  fs=parse(t);dims=[]
  for f,w,v in fs:
    if f==1:
      if w==0:dims.append(v)
      else:
        i=0
        while i<len(v):x,i=rv(v,i);dims.append(x)
  ty=get(fs,2)[0]
  if ty!=1:return None,None,None,dims
  raw=get(fs,9);a=np.frombuffer(raw[0],'<f4') if raw else np.frombuffer(b''.join(v for f,w,v in fs if f==4),'<f4')
  worst=max(worst,float(np.abs(a).max()) if a.size else 0);return a,get(fs,8)[0] if get(fs,8) else b'',fs,dims
def ext(name,dims,a):
  while len(blob)%16:blob.append(0)
  off=len(blob);d=a.astype('<f2').tobytes();blob.extend(d);kv=lambda k,v:(13,2,ser([(1,2,k),(2,2,v)]))
  return ser([(1,0,x) for x in dims]+[(2,0,10),(8,2,name),kv(b'location',b'weights.bin'),kv(b'offset',str(off).encode()),kv(b'length',str(len(d)).encode()),(14,0,1)])
def vi(v,ty): # value_info element type
  fs=parse(v);out=[]
  for f,w,x in fs:
    if f==2:
      x=ser([(g,u,ser([(p,q,ty if p==1 and z in(1,10) else z) for p,q,z in parse(y)]) if g==1 else y) for g,u,y in parse(x)])
    out.append((f,w,x))
  return ser(out)
half,wide=[],[];casts=[]
for f,w,v in G:
  if f==5:
    a,name,fs,dims=tensor(v)
    if a is None:half.append((f,w,v));wide.append((f,w,v));continue
    half.append((5,2,ext(name,dims,a)));e=parse(half[-1][2]);wide.append((5,2,ser([(p,q,z+b'_h' if p==8 else z) for p,q,z in e])))
    casts.append((1,2,ser([(1,2,name+b'_h'),(2,2,name),(4,2,b'Cast'),(5,2,ser([(1,2,b'to'),(3,0,1),(20,0,2)]))])))
  elif f==1:
    n=parse(v);op=get(n,4)[0].decode();ops[op]+=1;o=[]
    for p,q,z in n:
      if p==5:
        at=parse(z);nn=get(at,1)[0]
        if op=='Cast' and nn==b'to':at=[(g,u,10 if g==3 and y==1 else y) for g,u,y in at]
        nt=[]
        for g,u,y in at:
          if g==5:
            a,nm,fs,dims=tensor(y)
            if a is not None:y=ser([(1,0,x) for x in dims]+[(2,0,10),(9,2,a.astype('<f2').tobytes())]);print('const',op,dims)
          nt.append((g,u,y))
        z=ser(nt)
      o.append((p,q,z))
    half.append((1,2,ser(o)));wide.append((f,w,v))
  elif f in(11,12,13):half.append((f,w,vi(v,10)));wide.append((f,w,v))
  else:half.append((f,w,v));wide.append((f,w,v))
# The half-precision graph still takes and gives ordinary floats
cast=lambda a,b,to:(1,2,ser([(1,2,a),(2,2,b),(4,2,b'Cast'),(5,2,ser([(1,2,b'to'),(3,0,to),(20,0,2)]))]))
def swap(x):
  f,w,v=x
  if f!=1:return x
  return (1,2,ser([(p,q,(b'input_h' if z==b'input' else b'output_h' if z==b'output' else z) if p in(1,2) else z) for p,q,z in parse(v)]))
half=[swap(x) for x in half];k=next(i for i,x in enumerate(half) if x[0]==1);half.insert(k,cast(b'input',b'input_h',10))
k=max(i for i,x in enumerate(half) if x[0]==1);half.insert(k+1,cast(b'output_h',b'output',1))
half=[(f,w,vi(v,1)) if f in(11,12) else (f,w,v) for f,w,v in half]
first=next(i for i,x in enumerate(wide) if x[0]==1);wide[first:first]=casts
open('weights.bin','wb').write(blob);open('vocals.onnx','wb').write(ser([(f,w,ser(wide) if f==7 else v) for f,w,v in M]))
