# Cuts Chief out of his grey photo for face.js: what is surely him, how bright the backdrop is, and where his edges are.
# For her, run it with --pale: her cheeks and jaw are nearly as light as the grey, so there it goes by the outline instead.
# Needs MODNet (onnx-community/modnet-webnn) as modnet.onnx and the neutral photo as neutral.png.
import sys,numpy as np,cv2,onnxruntime as ort
im=cv2.imread('neutral.png')[:,:,::-1].astype(np.float32)/255
o=ort.SessionOptions();o.log_severity_level=4
s=ort.InferenceSession('modnet.onnx',o);i=s.get_inputs()[0];print(i.shape,i.type)
S=i.shape[2] if isinstance(i.shape[2],int) else 512
y=s.run(None,{i.name:((cv2.resize(im,(S,S),interpolation=cv2.INTER_AREA)-.5)/.5).transpose(2,0,1)[None]})[0].squeeze()
raw=cv2.resize(y,(1254,1254),interpolation=cv2.INTER_CUBIC).clip(0,1)
# backdrop: smooth fit through pixels surely behind him
yy,xx=np.mgrid[0:1254,0:1254]/1254.;sure=cv2.erode((raw<.02).astype(np.uint8),np.ones((25,25)))>0
B=np.stack([np.ones_like(xx),xx,yy,xx*xx,yy*yy,xx*yy],-1)
bg=np.stack([B@np.linalg.lstsq(B[sure][::50],im[...,c][sure][::50],rcond=None)[0] for c in range(3)],-1)
print('backdrop error',np.abs(im-bg)[sure].mean(),np.percentile(np.abs(im-bg)[sure],99))
lum=im.mean(-1);bl=bg.mean(-1)
# hair and shirt are near .1 against a grey of .78, so how dark a pixel is says how much of it is him
dark=np.clip((bl-lum-.02)/(bl-.27),0,1)
sat=np.clip((im.max(-1)-im.min(-1)-.05)/.15,0,1)
own=np.maximum(dark**.85,sat)
core=cv2.erode((raw>.95).astype(np.uint8),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(17,17))).astype(np.float32)
near=cv2.dilate((raw>.3).astype(np.uint8),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(41,41))).astype(np.float32)
core=cv2.GaussianBlur(core,(0,0),2.5);near=cv2.GaussianBlur(near,(0,0),4)
if '--pale' in sys.argv:
    line=np.clip((cv2.GaussianBlur(raw,(0,0),2.5)-.72)/.26,0,1);low=np.clip((yy*1254-600)/60,0,1)
    # not along her dark top, which stands out from the grey by itself: the outline would leave it a black edge
    top=cv2.dilate(((dark>.75)&(yy*1254>800)&(raw>.5)).astype(np.uint8),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(25,25))).astype(np.float32)
    low=low*(1-cv2.GaussianBlur(top,(0,0),5))
    core=core*(1-low)+line*low;near=near*(1-low)+line*low
a=np.maximum(own*near,core)
np.save('a.npy',a.astype(np.float32))
band=np.clip(cv2.GaussianBlur(cv2.dilate((raw>.5).astype(np.uint8),np.ones((3,3))).astype(np.float32)-core,(0,0),2),0,1)
cv2.imwrite('matte.png',(cv2.resize(np.stack([near,bl,core],-1),(627,627),interpolation=cv2.INTER_AREA)*255).round().astype(np.uint8))  # r surely him, g backdrop, b near him
sc=np.zeros_like(im);sc[:]=[.35,.18,.08];sc[:,627:]=[.05,.07,.13]
out=im+(1-a[...,None])*(sc-bg)
cv2.imwrite('try.jpg',(out[...,::-1].clip(0,1)*255).astype(np.uint8))
