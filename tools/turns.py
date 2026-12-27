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
FEATHER=(6,26)      # how far inside his face the two photos start to blend, and over how far
NECK_FADE=20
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
smooth=lambda w: np.stack([w[list(l)].mean(0) if l else w[i] for i,l in enumerate(links)])
ramp=lambda x: np.clip(x,0,1)**2*(3-2*np.clip(x,0,1))
# Turning squeezes his far cheek until the mesh folds over itself, which shows as dashes. Ease it there until it lies flat.
T=np.array(m['tri']).reshape(-1,3)
def area(p):
    a,b,c=(p[T[:,i]] for i in range(3));return (b[:,0]-a[:,0])*(c[:,1]-a[:,1])-(b[:,1]-a[:,1])*(c[:,0]-a[:,0])
T=T[abs(area(base))>.5]           # the closed lips are folded shut already
flat0=area(base)
def unfold(d,shape,least=.1):
    for step in range(400):
        bad=set()
        for p in shape(d): bad|=set(T[area(p)/flat0<least].ravel().tolist())
        if not bad: break
        near=d.copy()
        for i in bad: near[i]=d[list(links[i])].mean(0)
        d=d*.6+near*.4
    print('  eased for',step,'steps, folds left',sum(int((area(p)*flat0<0).sum()) for p in shape(d)));return d
# Which parts come from the turned photo: hair, ears, cheeks and jaw. His features stay with the photo that
# holds the expression, and they meet on plain skin. The neck fades back to the straight photo above the
# collar, so his shirt never changes.
OVAL=[10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109]
ring=base[OVAL];chin=base[152,1]
from_edge=np.array([cv2.pointPolygonTest(ring.astype(np.float32),(float(x),float(y)),True) for x,y in base])
features=ramp((from_edge-FEATHER[0])/FEATHER[1])
above=1-ramp((base[:,1]-chin-4)/NECK_FADE)
rim=(1-features)*above
m['neck']=np.round(ramp((base[:,1]-chin+55)/35)*(from_edge<3),3).tolist()
m['rim']=np.round(rim,3).tolist()
m['swell']={}
soft=lambda im,k: cv2.GaussianBlur(im,(0,0),k)
for n in 'LR':
    pic=np.asarray(Image.open(OUT/f'turn{n}.webp')).astype(np.float32)/255;a=pic[...,3];side=away(a);k1=S/a.shape[1]
    grip=np.where(np.arange(N)<468,1,head)[:,None]
    d=unfold(np.array(m['deltas']['turn'+n],float).reshape(-1,2),lambda d:[base+d*grip,base+d*head[:,None]])
    m['deltas']['turn'+n]=np.round(d,1).tolist();d=d*grip
    p,q=uv,(base+d)/k1
    g=np.stack([at(flat[1],p)+at(side[1],q),at(flat[2],p)+at(side[2],q)],-1);g/=np.maximum(np.linalg.norm(g,axis=1,keepdims=True),.3)
    by=(at(flat[0],p)*k0-at(side[0],q)*k1).clip(-30,30)
    keep=(1-features)*above*np.where((np.arange(N)<468)&(by<0),.5,1)      # his features stay put, and nothing folds where the outline draws in
    w=g*by[:,None]*keep[:,None]
    for _ in range(3): w=smooth(w)*np.where(np.arange(N)<468,keep**.5,above)[:,None]
    w=unfold(w,lambda w:[base+d+w]+[base+d*f+w for f in (.25,.4,.6,.8)])
    m['swell'][n]=np.round(w,1).tolist()
    # Match its colour to the straight photo wherever both show skin, changing slowly across the picture.
    skin=(from_edge>6)|((np.arange(N)>=468)&(base[:,1]>chin+8)&(base[:,1]<chin+40)&(abs(base[:,0]-base[152,0])<45))
    q=(base+d+w)/k1
    A=np.stack([at(soft(photo[...,c],9/k0),p) for c in range(3)],-1);B=np.stack([at(soft(pic[...,c]*a,9/k1)/np.maximum(soft(a,9/k1),.05),q) for c in range(3)],-1)
    r=np.log(np.maximum(A,.03)/np.maximum(B,.03)).clip(-.4,.4)[skin];at_=q[skin]*k1
    yy,xx=np.mgrid[0:S:32,0:S:32];spots=np.stack([xx,yy],-1).reshape(-1,2)
    near=np.exp(-((spots[:,None]-at_[None])**2).sum(-1)/2/28**2)+1e-9
    gain=(near@r)/near.sum(1,keepdims=True)
    gain=cv2.resize(gain.reshape(xx.shape+(3,)).astype(np.float32),pic.shape[1::-1],interpolation=cv2.INTER_CUBIC)
    lum=pic[...,:3].mean(-1,keepdims=True);only=np.clip((lum-.12)/.2,0,1)                                # hair stays as it is
    pic[...,:3]=np.clip(pic[...,:3]*np.exp(gain*only),0,1)
    Image.fromarray((pic*255).round().astype(np.uint8),'RGBA').save(OUT/f'turn{n}.webp',quality=86,alpha_quality=90,method=6)
    print(n,'outline moves up to',np.abs(w).max().round(1),'colour off by',np.abs(r).mean(0).round(3))
(OUT/'face.json').write_text(json.dumps(m,separators=(',',':')))
