"""Bake the eight by eight concrete surface and two decal families.
Run from the repo root with Blender's bundled NumPy and FFmpeg on PATH.
Coordinates below are in board squares from the upper left corner.
"""
import math
from pathlib import Path
import subprocess
import numpy as np

folder=Path(__file__).resolve().parents[1]/'public'/'arena'
folder.mkdir(exist_ok=True)
rng=np.random.default_rng(21971)
U=rng.uniform
tau=2*math.pi
N=2048
T=N//8

def save(name,arr,q=92):
    h,w,c=arr.shape
    raw=np.clip(arr,0,255).astype(np.uint8)
    subprocess.run(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgba' if c==4 else 'rgb24',
        '-s',f'{w}x{h}','-i','-','-frames:v','1','-c:v','libwebp','-quality',str(q),'-compression_level','5',
        str(folder/(name+'.webp'))],input=raw.tobytes(),check=True)

def noise(size,pitch):
    n=size//pitch
    a=rng.standard_normal((n,n)).astype('f')
    if pitch==1:return a
    t=np.arange(size,dtype='f')/pitch
    p=t.astype(int)
    f=t-p
    f=(f*f*(3-2*f)).astype('f')
    row=a[:,p]*(1-f)+a[:,(p+1)%n]*f
    return row[p]*(1-f[:,None])+row[(p+1)%n]*f[:,None]

def normal(name,h,strength):
    dx=(np.roll(h,1,1)-np.roll(h,-1,1))*strength
    dy=(np.roll(h,-1,0)-np.roll(h,1,0))*strength
    n=np.stack([dx,dy,np.ones_like(dx)],axis=2)
    save(name,127.5+127.5*n/np.sqrt(np.sum(n*n,axis=2,keepdims=True)),94)

# Local distance fields. Each scar has its own split directions and depth.
def line(mat,a,b,r,w):
    x,y=a
    dx,dy=b[0]-x,b[1]-y
    l=max(0,int(min(x,b[0])-r-2)); t=max(0,int(min(y,b[1])-r-2))
    u=min(mat.shape[1],int(max(x,b[0])+r+3)); v=min(mat.shape[0],int(max(y,b[1])+r+3))
    if l>=u or t>=v:return
    yy,xx=np.ogrid[t:v,l:u]
    f=np.clip(((xx-x)*dx+(yy-y)*dy)/max(.001,dx*dx+dy*dy),0,1)
    d=np.hypot(xx-x-f*dx,yy-y-f*dy)
    s=mat[t:v,l:u]
    np.maximum(s,w*np.clip(1-d/r,0,1)**.72,out=s)

def fissure(mat,pt,angle,length,width,level=0):
    if length<3:return
    count=max(2,int(length/U(5,12)))
    for k in range(count):
        theta=angle+U(-.77,.77)
        ds=length/count*U(.68,1.45)
        end=pt+ds*np.array([math.cos(theta),math.sin(theta)])
        r=width*(1-k/count)**.7*U(.72,1.4)+.53
        line(mat,pt,end,r,U(.68,1))
        if level<2 and U()<.128:
            fissure(mat,end,angle+rng.choice([-1,1])*U(.6,1.6),length*U(.13,.46),width*.48,level+1)
        pt=end
        angle+=U(-.24,.24)

def crater(mat,x,y,r):
    w=math.ceil(r*1.9)
    yy,xx=np.mgrid[-w:w,-w:w]
    a=np.arctan2(yy,xx)
    d=np.hypot(xx,yy)/r
    d*=1+.135*np.sin(a*5)+.068*np.cos(a*9)+.037*np.cos(a*19)+U(-.06,.06,d.shape)
    s=mat[y-w:y+w,x-w:x+w]
    np.maximum(s,np.clip((1.07-d)*2,0,1)*U(.76,1,d.shape),out=s)
    for i in range(10):
        theta=tau*(i+U(.1,.9))/10
        ray=np.array([math.cos(theta),math.sin(theta)])
        fissure(mat,np.array([x,y])+ray*r*.43,theta,r*U(1.55,4.3),U(.8,3.8))
        for j in range(6):
            pt=np.array([x,y])+ray*U(.92,1.63)*r+U(-3,3,2)
            line(mat,pt,pt+U(-5,5,2),U(1.3,5),U(.32,.94))

def stains(n):
    return noise(n,n//4)*.48+noise(n,n//16)*.35+noise(n,n//64)*.17+noise(n,3 if n%3==0 else 2)*.18

# A few large, intentional fractures and isolated older impacts.
f=np.zeros((N,N),'f')
for x,y,r in [(6.48,3.53,36),(4.39,5.54,18),(1.78,3.84,12),(2.16,1.31,13),(.49,6.83,8),(5.09,.85,8)]:
    crater(f,int(x*T),int(y*T),r)
for x,y,a,length,w in [(3.58,4.86,.73,478,4),(4.42,5.51,1.35,268,2.8),(7.94,3.51,2.62,244,2.6),
                         (1.12,3.39,.6,208,2),(1.77,7.99,-.79,221,2),(5.6,.02,1.92,312,2),
                         (2.02,2.01,-2.38,142,2.4),(7.3,6.21,.45,210,2.2)]:
    fissure(f,np.array([x*T,y*T]),a,length,w)
for _ in range(33):
    pt=U(.09,7.91,2)
    pt[rng.integers(2)]=rng.integers(1,8)
    fissure(f,pt*T,U(0,tau),U(26,122),U(.45,1.52))

n1=noise(N,1)
n2=noise(N,2)
n3=noise(N,8)
n4=noise(N,32)
weather=stains(N)
y,x=np.indices((N,N),dtype='f')
salt=n1*.42+n2*.37+n3*.15
# Deflect hand-placed fissures around aggregate rather than drawing straight
# segments. Then bake the warm crushed stone on the lips of the older blows.
f=f[np.clip((y+n2*.50+n3*.78).round().astype(int),0,N-1),np.clip((x+noise(N,4)*.88+n1*.21).round().astype(int),0,N-1)]
rind=np.zeros_like(f)
for px,py,r in [(6.48,3.53,.143),(4.39,5.54,.074),(1.78,3.84,.05),(2.16,1.31,.06)]:
    rad=np.hypot(x/T-px,y/T-py)/r
    rough=rad+n2*.08+.12*n3+.16*n4
    rind+=np.clip(1.3-abs(rough-1)*2.1,0,1)*np.clip(2.9-rad,0,1)
dist=np.minimum.reduce([x%T,y%T,T-1-x%T,T-1-y%T])
dust=np.clip(1-(dist+salt*4)/16,0,1)**2
chip=np.clip((4-dist+1.65*n3+1.4*salt)/5,0,1)
for i in range(74):
    pt=np.array([rng.integers(1,8),rng.integers(1,8)])*T
    line(chip,pt,pt+U(-13,13,2),U(3,19),U(.34,1))
pits=np.clip(n1*.54+n2*.53+n3*.24-1.25,0,1)
fallout=np.zeros_like(f)
for px,py,r in [(2.71,4.53,.45),(6.48,3.53,.52),(.8,2.7,.37),(4.43,5.62,.28),(6.69,7.22,.35)]:
    d=((x/T-px)**2+(y/T-py)**2)/r**2
    fallout+=np.clip(1-d+salt*.23+n4*.23,0,1)*np.clip(1.78-d,0,1)
scratches=np.zeros_like(f)
for i in range(160):
    center=U(0,N,2)
    angle=U(0,tau)
    for j in range(rng.integers(1,7)):
        v=angle+U(-.12,.12)
        a=center+U(-13,13,2)
        line(scratches,a,a+np.array([math.cos(v),math.sin(v)])*U(6,53),U(.54,1.4),U(.3,1))
dark=((x//T+y//T)%2).astype('f')
aging=np.repeat(np.repeat(U(-9,9,(8,8)),T,0),T,1)
h=.16*n1+.24*n2+.26*n3+.55*n4-1.48*pits-3.4*chip-5*f+3*rind-1.2*scratches
lip=np.clip(np.roll(f,2,1)+np.roll(f,2,0)-2*f,0,1)
light=151-103*dark+aging+13*weather+16*salt+4*n4-27*pits-16*chip-21*dust+51*lip
light=light*(1-np.clip(f*1.9,0,.94))*(1-fallout*.58)+rind*(74+24*salt)*(1-.9*f)+lip*31+np.maximum(0,scratches*76-12)
rust=(dust*.6+scratches*1.21+pits*.14)*np.maximum(.27,weather+.55)
save('concrete',np.stack([light+42*rust+7*scratches+9*rind-5*dark,light+3+17*rust,light+9-9*rust-9*rind+dark*3],axis=2))
normal('relief',h,.48)
save('packed',np.stack([248-150*f-77*chip-72*pits-38*dust,187+12*weather+24*n2+15*f-37*scratches,14+19*dark+45*scratches],axis=2),86)

# Two transparent tiles for each type of contact. Alpha fades to zero
# before each tile boundary, including at the smallest useful mip.
rows=[]
for kind in ('break','char'):
    cells=[]
    for variant in range(2):
        n=256
        yy,xx=np.mgrid[-128:128,-128:128]
        grain=noise(n,1)
        g=noise(n,8)*.53+noise(n,2)*.39+grain*.28
        r=np.hypot(xx,yy)/128
        d=r+.075*g
        if kind=='break':
            c=np.zeros((n,n),'f')
            crater(c,128,128,25+variant*4)
            rim=np.clip(np.roll(c,3,0)+np.roll(c,3,1)-2*c,0,1)
            v=24+np.maximum(0,g*18)+rim*159+grain*10
            alpha=np.clip(c*2+rim+np.maximum(0,1.1-1.69*d)*.75,0,1)
            rgb=[v*1.08,v,v*.93]
        else:
            carbon=np.clip(.87-d,0,1)
            v=17+grain*5+12*g
            rim=np.exp(-((d-.549)*12)**2)*np.maximum(0,g+.48)
            alpha=np.clip(carbon*1.75+.43*rim,0,.94)
            rgb=[v+79*rim,v*.84+24*rim,v*.81+4*rim]
        cells.append(np.stack([*rgb,255*alpha*np.clip((1-r)*7,0,1)],axis=2))
    rows.append(np.hstack(cells))
save('marks',np.vstack(rows),96)
