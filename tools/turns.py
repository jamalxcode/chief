# Cuts Chief out of the two wide photos of him turned (wideL.png and wideR.png from build_face.py), for face.js,
# and works out how his outline has to swell or shrink to meet them, so one can turn into the other without a ghost.
# Needs MODNet (onnx-community/modnet-webnn) as modnet.onnx. Run it where those three files are:
#   python turns.py <repo>/public/assets
import json,sys
from pathlib import Path
import numpy as np,cv2,onnxruntime as ort
o=ort.SessionOptions();o.log_severity_level=4;s=ort.InferenceSession('modnet.onnx',o)
from PIL import Image
OUT=Path(sys.argv[1])
for n in 'LR':
    im=np.asarray(Image.open(f'wide{n}.png').convert('RGB')).astype(np.float32)/255
    void=cv2.dilate((im.sum(-1)<.01).astype(np.uint8),np.ones((9,9)))>0
    void=void&(np.mgrid[0:1254,0:1254][0]<900)
    y=s.run(None,{s.get_inputs()[0].name:((cv2.resize(im,(512,512),interpolation=cv2.INTER_AREA)-.5)/.5).transpose(2,0,1)[None]})[0].squeeze()
    raw=cv2.resize(y,(1254,1254),interpolation=cv2.INTER_CUBIC).clip(0,1)
    yy,xx=np.mgrid[0:1254,0:1254]/1254.;lum=im.mean(-1);sure=(cv2.erode((raw<.02).astype(np.uint8),np.ones((25,25)))>0)&(lum>.55)
    B=np.stack([np.ones_like(xx),xx,yy,xx*xx,yy*yy,xx*yy],-1);bg=np.stack([B@np.linalg.lstsq(B[sure][::50],im[...,c][sure][::50],rcond=None)[0] for c in range(3)],-1);bl=bg.mean(-1)
    dark=np.clip((bl-lum-.03)/(bl-.27),0,1);sat=np.clip((im.max(-1)-im.min(-1)-.06)/.15,0,1);own=np.maximum(dark**.85,sat)
    E=lambda k:cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(k,k))
    core=cv2.GaussianBlur(cv2.erode((raw>.95).astype(np.uint8),E(17),borderValue=1).astype(np.float32),(0,0),2.5);near=cv2.GaussianBlur(cv2.dilate((raw>.3).astype(np.uint8),E(41)).astype(np.float32),(0,0),4)
    a=np.maximum(own*near,core);
    fg=np.where(a[...,None]>.02,(im-(1-a[...,None])*bg)/np.maximum(a[...,None],.02),0.1).clip(0,1)
    inside=cv2.GaussianBlur(cv2.erode((a>.97).astype(np.uint8),E(7)).astype(np.float32),(0,0),3)[...,None]
    fg=np.clip(fg+.5*inside*(im-cv2.GaussianBlur(im,(0,0),2.2)),0,1)     # it is softer than the other photos
    out=(np.dstack([fg,a])*255).round().astype(np.uint8);im2=Image.fromarray(out,'RGBA').resize((832,832),Image.LANCZOS);im2.save(OUT/f'turn{n}.webp',quality=84,alpha_quality=90,method=6)

# Outline: how far each point is from his edge in the straight photo, and in the turned one.
m=json.loads((OUT/'face.json').read_text());S=m['size'];base=np.array(m['base'],float).reshape(-1,2);N=len(base)
head=np.array(m['head']);inner=np.array(m['inner'])
photo=np.asarray(Image.open(OUT/'neutral.webp').convert('RGB')).astype(np.float32)/255
mt=np.asarray(Image.open(OUT/'rooms/matte.webp').convert('RGB').resize(photo.shape[1::-1])).astype(np.float32)/255
own=np.maximum(np.clip((mt[...,1]-photo.mean(-1)-.02)/(mt[...,1]-.27),0,1)**.85,np.clip((photo.max(-1)-photo.min(-1)-.05)/.15,0,1))
uv=np.array(m['uv'][m['panels'].index('neutral')],float).reshape(-1,2)*photo.shape[1::-1]
def away(a):
    on=(cv2.GaussianBlur(cv2.copyMakeBorder(a.astype(np.float32),0,300,0,0,cv2.BORDER_REPLICATE),(0,0),3)>.5).astype(np.uint8)
    d=cv2.GaussianBlur(cv2.distanceTransform(1-on,cv2.DIST_L2,5)-cv2.distanceTransform(on,cv2.DIST_L2,5),(0,0),4)
    return d,np.gradient(d,axis=1),np.gradient(d,axis=0)
def at(f,p): return cv2.remap(f.astype(np.float32),p[:,0].astype(np.float32)[None],p[:,1].astype(np.float32)[None],cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)[0]
flat=away(np.maximum(own*mt[...,2],mt[...,0]));k0=S/photo.shape[1]
links=[set() for _ in range(N)]
for t in np.array(m['tri']).reshape(-1,3):
    for i in t: links[i]|=set(map(int,t))
m['swell']={}
for n in 'LR':
    a=np.asarray(Image.open(OUT/f'turn{n}.webp'))[...,3]/255.;side=away(a);k1=S/a.shape[1]
    d=np.array(m['deltas']['turn'+n],float).reshape(-1,2)*np.where(np.arange(N)<468,1,head)[:,None]
    p,q=uv,(base+d)/k1
    g=np.stack([at(flat[1],p)+at(side[1],q),at(flat[2],p)+at(side[2],q)],-1);g/=np.maximum(np.linalg.norm(g,axis=1,keepdims=True),.3)
    by=(at(flat[0],p)*k0-at(side[0],q)*k1).clip(-30,30)
    w=g*by[:,None]
    keep=(1-inner)*np.where((np.arange(N)<468)&(by<0),.15,1)      # his face stays put, and never folds where the outline draws in
    w*=keep[:,None]
    for _ in range(3):
        w=np.stack([w[list(l)].mean(0) if l else w[i] for i,l in enumerate(links)]);w[:468]*=keep[:468,None]**.5
    m['swell'][n]=np.round(w,1).tolist();print(n,'outline moves up to',np.abs(w).max().round(1),'typical',np.abs(by[np.abs(at(flat[0],p))<8]).mean().round(1))
(OUT/'face.json').write_text(json.dumps(m,separators=(',',':')))
