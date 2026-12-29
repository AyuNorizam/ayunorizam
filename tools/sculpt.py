"""Sculpts Auni as signed-distance volumes -> smooth 3D meshes with AO, skin weights and hair strands.
usage: sculpt.py <out_dir>"""
import sys,json,numpy as np
from skimage.measure import marching_cubes
OUT=sys.argv[1]; rng=np.random.default_rng(7)
A=lambda *v:np.array(v,'f8')
def ln(v): return np.sqrt((v**2).sum(-1))
def ell(p,c,r):
    q=p-A(*c); r=A(*r); k0=ln(q/r); k1=ln(q/r**2)+1e-9; return k0*(k0-1)/k1
def sph(p,c,r): return ln(p-A(*c))-r
def cap(p,a,b,r1,r2=None):
    a,b=A(*a),A(*b); r2=r1 if r2 is None else r2; ba=b-a; h=np.clip(((p-a)@ba)/(ba@ba),0,1); return ln(p-a-h[...,None]*ba)-(r1+(r2-r1)*h)
def box(p,c,s,r):
    q=np.abs(p-A(*c))-A(*s)+r; return ln(np.maximum(q,0))+np.minimum(q.max(-1),0)-r
def su(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b+(a-b)*h-k*h*(1-h)
def ss(a,b,k): return -su(-a,b,k)      # a minus b
def mir(p): q=p.copy(); q[...,0]=np.abs(q[...,0]); return q
def sm(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def torus(p,c,R,r,ax,sq=(1,1)):
    q=p-A(*c); ax=A(*ax)/np.linalg.norm(ax); u=np.cross(ax,[0,0,1.]) if abs(ax[2])<.9 else np.cross(ax,[0,1.,0]); u/=np.linalg.norm(u); v=np.cross(ax,u)
    x,y,z=q@u/sq[0],q@v/sq[1],q@ax; return np.hypot(np.hypot(x,y)-R,z)-r
# ---------- shapes
def head(p):
    m=mir(p)
    d=ell(p,(0,.17,-.07),(.93,.93,.95)); d=su(d,ell(p,(0,-.28,.14),(.68,.60,.72)),.34)
    d=su(d,sph(m,(.41,-.29,.42),.335),.2); d=su(d,ell(p,(0,-.75,.50),(.17,.13,.17)),.26)
    d=su(d,ell(p,(0,.32,.55),(.6,.4,.33)),.25)
    d=ss(d,ell(m,(.355,-.05,1.05),(.25,.17,.18)),.15)              # eye sockets
    d=su(d,ell(p,(0,-.02,.85),(.06,.18,.07)),.1)                  # low bridge
    d=su(d,ell(p,(0,-.225,.935),(.085,.066,.085)),.07); d=su(d,ell(m,(.078,-.242,.90),(.050,.040,.052)),.04)
    d=ss(d,ell(m,(.042,-.284,.95),(.020,.013,.028)),.02)          # nostrils
    d=su(d,ell(p,(0,-.44,.84),(.24,.13,.09)),.12)                 # muzzle
    e=ell(m,(.95,-.14,.02),(.085,.20,.135)); e=ss(e,ell(m,(1.02,-.12,.09),(.06,.13,.08)),.04); d=su(d,e,.05)
    return d
def neck(p): return su(cap(p,(0,-.55,-.1),(0,-1.3,-.08),.27,.29),ell(p,(0,-1.5,-.03),(.52,.28,.31)),.22)
ARM=A(np.cos(np.radians(45)),-np.sin(np.radians(45)),0); SH=A(.44,-1.42,-.03)
def shirt(p):
    m=mir(p); y=p[...,1]
    t=np.clip((-1.3-y)/1.35,0,1); w=.50+.23*t**.8; dz=.355+.14*t
    q=np.stack([p[...,0]/w,p[...,2]/dz],-1); d=(ln(q)-1)*np.minimum(w,dz)*.92
    d=np.maximum(d,-(y+2.72)); d=np.where(d>-.3,su(d,d*0+9,.01),d)
    d=-su(-d,-(y+1.30+.3*(np.abs(p[...,0])/.6)**2),.16)          # sloping shoulders
    sl=cap(m,SH,SH+ARM*.44,.235,.265); sl=-su(-sl,-((m-SH-ARM*.44)@ARM),.03)
    d=su(d,sl,.13); d=np.minimum(su(d,torus(m,SH+ARM*.41,.235,.045,ARM),.03),d)
    d=su(d,torus(p,(0,-2.68,0),1,.028,(0,1,0),(.715,.478)),.03)
    f=.018*np.sin(9*p[...,0]+3.5*y+2*p[...,2])*sm(-1.5,-2.5,y)+.012*np.sin(15*p[...,0]-5*y+1)*sm(-1.7,-2.6,y)
    f=f+.012*np.sin(16*((m-SH)@ARM)+5*p[...,2])*sm(.05,.2,(m-SH)@ARM)*sm(.42,.3,(m-SH)@ARM); d=d+f
    n=ell(p,(0,-1.2,.06),(.405,.24,.40)); d=ss(d,n,.03)           # wide neck opening
    q=p.copy(); s=.24*np.sqrt(np.clip(1-(p[...,0]/.42)**2,0,1)); return d
def binding(p):  # ribbed collar follows the neck opening: |shirt surface ∩ neck ellipsoid|
    m=mir(p); a=shirt0(p); n=ell(p,(0,-1.2,.06),(.405,.24,.40)); return np.hypot(a,n)-.03
shirt0=lambda p: shirt(p)
def shorts(p):
    m=mir(p); d=ell(p,(0,-2.72,0),(.6,.34,.42)); l=cap(m,(.27,-2.75,0),(.31,-3.18,0),.31,.30); l=-su(-l,-(-(p[...,1]+3.2)),.03)
    d=su(d,l,.1); return d+.01*np.sin(12*p[...,0]+6*p[...,1])
def arm(p):   # along +x, palm +z, thumb +y
    d=cap(p,(-.05,0,0),(.55,0,0),.158,.128); d=su(d,cap(p,(.55,0,0),(.98,0,0),.128,.088),.05); d=su(d,ell(p,(.68,0,0),(.2,.133,.128)),.06)
    pl=box(p,(1.2,0,0),(.17,.166,.062),.06); pl=su(pl,ell(p,(1.12,.1,.03),(.12,.075,.06)),.05); pl=su(pl,ell(p,(1.12,-.09,.03),(.12,.06,.055)),.05)
    d=su(d,pl,.09)
    for a,b,c,r in FING: 
        f=su(cap(p,a,b,r*1.04,r),cap(p,b,c,r,r*.9),.015); d=su(d,f,.018)
    return d
FING=[((1.10,.12,.01),(1.24,.235,.03),(1.35,.30,.035),.050)]+[((1.33,y,0),(1.33+l*.5,y*1.12,0),(1.33+l,y*1.2,0),.041) for y,l in((.128,.27),(.044,.30),(-.042,.275),(-.124,.225))]
def leg(p):  # hip at origin, down -y
    d=cap(p,(0,0,0),(0,-.62,0),.2,.165); d=su(d,cap(p,(0,-.62,0),(0,-1.12,-.01),.165,.115),.06); return su(d,ell(p,(0,-.6,.06),(.13,.13,.13)),.06)
def sock(p): d=cap(p,(0,-.92,-.01),(0,-1.2,0),.135,.13); return np.maximum(d,p[...,1]+.93)
def shoe(p):
    d=su(ell(p,(0,-1.23,.12),(.17,.13,.29)),ell(p,(0,-1.16,-.05),(.165,.17,.17)),.1); return np.maximum(d,-(p[...,1]+1.33))
def sole(p):
    q=p-A(0,-1.33,.08); r=np.hypot(q[...,0]/.2,q[...,2]/.36); a=(r-1)*.2; b=np.abs(q[...,1])-.035; return np.hypot(np.maximum(a,0),np.maximum(b,0))+np.minimum(np.maximum(a,b),0)-.02
# ---------- meshing
M={}; blob=[]; off=0
def put(name,**k):
    global off; e={}
    for n,a in k.items():
        a=np.ascontiguousarray(a.astype('u4' if n=='index' else 'f4')); e[n]=[off,a.size,1 if a.ndim==1 else a.shape[1]]; blob.append(a.tobytes()); off+=a.nbytes
    M[name]=e; print(name,{n:v[1]//v[2] for n,v in e.items()},flush=True)
def mesh(f,lo,hi,h):
    ax=[np.arange(a,b+h,h) for a,b in zip(lo,hi)]; v=np.zeros([len(a) for a in ax],'f4')
    Y,Z=np.meshgrid(ax[1],ax[2],indexing='ij')
    for i in range(0,len(ax[0]),16):
        x=ax[0][i:i+16]; P=np.stack([np.broadcast_to(x[:,None,None],(len(x),)+Y.shape),np.broadcast_to(Y,(len(x),)+Y.shape),np.broadcast_to(Z,(len(x),)+Y.shape)],-1); v[i:i+16]=f(P)
    V,F,_,_=marching_cubes(v,0,spacing=(h,)*3); V=V+A(*lo)
    e=h*.6; n=np.stack([f(V+A(*[e*(i==j) for j in range(3)]))-f(V-A(*[e*(i==j) for j in range(3)])) for i in range(3)],-1); n/=ln(n)[:,None]+1e-9
    V-=n*f(V)[:,None]*.9
    a,b,c=V[F[:,0]],V[F[:,1]],V[F[:,2]]
    if ((np.cross(b-a,c-a)*n[F[:,0]]).sum(-1)).mean()<0: F=F[:,::-1]
    return V,n,F
def ao(V,n,f,s=(.03,.07,.14,.25,.4),k=1.5):
    o=0
    for i,t in enumerate(s): o=o+np.maximum(0,t-f(V+n*t))/t*(.62**i)
    return np.clip(1-k*o/2.4,.12,1)
body=lambda p:np.minimum(np.minimum(head(p),neck(p)),shirt(p))
if __name__=='__main__':
    V,n,F=mesh(head,(-1.15,-1.05,-1.15),(1.15,1.25,1.2),.0185); put('head',position=V,normal=n,ao=ao(V,n,body),index=F)
    V,n,F=mesh(neck,(-.7,-1.62,-.5),(.7,-.5,.5),.025); put('neck',position=V,normal=n,ao=ao(V,n,body,k=1.9),index=F)
    V,n,F=mesh(shirt,(-1.1,-2.85,-.65),(1.1,-1.0,.65),.02)
    def shw(V):
        m=mir(V); w=sm(-.12,.2,(m-SH)@ARM)*sm(-2.0,-1.75,V[:,1]); return np.stack([1-w,np.where(V[:,0]>0,w,0),np.where(V[:,0]<=0,w,0)],-1)
    fs=lambda p:np.minimum(shirt(p),neck(p)); put('shirt',position=V,normal=n,ao=ao(V,n,fs),w=shw(V),index=F)
    V,n,F=mesh(binding,(-.6,-1.6,-.6),(.6,-1.0,.6),.0135); put('collar',position=V,normal=n,ao=ao(V,n,fs,k=1.0),w=shw(V),index=F)
    V,n,F=mesh(shorts,(-.75,-3.3,-.55),(.75,-2.3,.55),.025)
    l=sm(-2.7,-3.0,V[:,1]); w=np.stack([1-l,l*(V[:,0]>0),l*(V[:,0]<=0)],-1); put('shorts',position=V,normal=n,ao=ao(V,n,lambda p:np.minimum(shorts(p),shirt(p))),w=w,index=F)
    V,n,F=mesh(arm,(-.25,-.25,-.2),(1.75,.42,.2),.0125)
    W=np.zeros((len(V),13)); x=V[:,0]; el=sm(.42,.68,x); wr=sm(.9,1.08,x); W[:,0]=1-el; W[:,1]=el*(1-wr); W[:,2]=el*wr
    fd=np.stack([np.minimum(cap(V,a,b,r),cap(V,b,c,r)) for a,b,c,r in FING],-1); fi=fd.argmin(-1)
    for k,(a,b,c,r) in enumerate(FING):
        a,b,c=A(*a),A(*b),A(*c); u=(c-a)/np.linalg.norm(c-a); s=(V-a)@u; lb=np.linalg.norm(b-a); near=(fi==k)*sm(.075,.03,fd[:,k]); t0=sm(-.03,.05,s)*near; t1=sm(lb-.035,lb+.035,s)*t0
        W[:,2]-=t0*W[:,2]; W[:,3+2*k]+=t0-t1; W[:,4+2*k]+=t1
    W=np.clip(W,0,None); W/=W.sum(1,keepdims=True); o=np.argsort(-W,1)[:,:4]; ww=np.take_along_axis(W,o,1); ww/=ww.sum(1,keepdims=True)
    put('arm',position=V,normal=n,ao=ao(V,n,arm,s=(.02,.045,.09),k=1.),si=o,sw=ww,index=F)
    for nm,f,lo,hi,h in(('leg',leg,(-.3,-1.35,-.3),(.3,.25,.3),.025),('sock',sock,(-.2,-1.4,-.2),(.2,-.85,.2),.02),('shoe',shoe,(-.25,-1.4,-.3),(.25,-.95,.48),.018),('sole',sole,(-.3,-1.45,-.4),(.3,-1.2,.55),.02)):
        V,n,F=mesh(f,lo,hi,h); put(nm,position=V,normal=n,ao=ao(V,n,f),w=np.stack([1-sm(-.5,-.74,V[:,1]),sm(-.5,-.74,V[:,1])],-1),index=F)
    # ---------- hair
    def hairline(d):   # >0 : scalp covered with hair (d = unit direction from head centre)
        x,y,z=d.T; front=y-(.74-.42*np.abs(x)**1.5); side=-(z-.16+.05*y)  # high rounded forehead, hair behind temples
        return np.maximum(np.minimum(front*1.2,9),side*1.3)-np.maximum(0,-(y+.62))*3
    HC=A(0,.05,-.05)
    def capf(p):
        q=p-HC; d=q/(ln(q)[...,None]+1e-9); sh=d.shape; h=hairline(d.reshape(-1,3)).reshape(sh[:-1]); s=ell(p,(0,.17,-.07),(.93,.93,.95)); s=su(s,ell(p,(0,-.22,-.1),(.86,.66,.8)),.25)
        return -su(-(s-.025),-(-h*.5),.05)
    V,n,F=mesh(capf,(-1.15,-1.0,-1.2),(1.15,1.25,1.1),.028); put('haircap',position=V,normal=n,ao=np.clip(ao(V,n,body),.3,1),index=F)
    def surf(d):
        lo=np.zeros(len(d)); 
        for _ in range(40): lo+=np.maximum(ell(HC+d*lo[:,None],(0,.17,-.07),(.93,.93,.95)),-1)*1. if 0 else 0; 
        a=np.full(len(d),.3); b=np.full(len(d),1.6)
        f=lambda q:np.minimum(su(ell(q,(0,.17,-.07),(.93,.93,.95)),ell(q,(0,-.22,-.1),(.86,.66,.8)),.25),head(q))
        for _ in range(26): c=(a+b)/2; i=f(HC+d*c[:,None])<0; a=np.where(i,c,a); b=np.where(i,b,c)
        return a
    P=[];Nn=[];U=[];Ao=[];Sw=[];I=[]; base=0
    def tube(path,wid,thk,seed,sway):
        """flattened, tapered lock with a frame that hugs the head"""
        global base_; nonlocal_=None
        L=len(path); t=np.gradient(path,axis=0); t/=ln(t)[:,None]+1e-9; out=path-A(0,-.05,-.08); out[:,1]*=np.clip(1+(path[:,1])*1.2,.0,1); out-= (out*t).sum(-1)[:,None]*t; out/=ln(out)[:,None]+1e-9; sd=np.cross(t,out)
        K=9; an=np.arange(K)/(K-1)*2*np.pi; c,s=np.cos(an),np.sin(an)
        X=path[:,None]+sd[:,None]*c[None,:,None]*wid[:,None,None]+out[:,None]*s[None,:,None]*thk[:,None,None]
        nn=sd[:,None]*c[None,:,None]*thk[:,None,None]+out[:,None]*s[None,:,None]*wid[:,None,None]; nn/=ln(nn)[...,None]+1e-9
        v=np.linspace(0,1,L); idx=[]
        a=np.arange(L-1)[:,None]*K+np.arange(K-1)[None]; q=np.stack([a,a+K,a+1,a+1,a+K,a+K+1],-1).reshape(-1,3)
        return X.reshape(-1,3),nn.reshape(-1,3),np.stack([np.tile(an/(2*np.pi),L),np.repeat(v,K),np.full(L*K,seed)],-1),np.repeat(sway,K),q
    def add(path,wid,thk,seed,shade=1.):
        nonlocal_=0; global base
        sway=sm(-.1,-1.2,path[:,1]); X,nn,u,s,q=tube(path,wid,thk,seed,sway)
        P.append(X);Nn.append(nn);U.append(u);Sw.append(s);Ao.append(np.full(len(X),shade)*np.clip(.75+.25*(s*0+1)*sm(-1.2,.2,X[:,1]),0,1));I.append(q[:,::-1]+base); base+=len(X)
    nrm=lambda d:d/ln(d)[...,None]
    obs=lambda q:np.minimum(np.minimum(head(q),neck(q)),shirt(q-A(0,.25,0)))
    def lock(side,u,layer,w,ln_,seed,wave):
        # u 0 = framing the face, 1 = centre back.  part line sits slightly to viewer-left
        pz=.60-.95*u; start=nrm(A(-.13+.02*side,1.0,pz)[None])[0]
        th=np.radians(9-99*u); end=nrm(A(side*np.cos(th),-.22-.05*u,np.sin(th))[None])[0]
        k=np.linspace(0,1,15)[:,None]; om=np.arccos(np.clip(start@end,-1,1)); d=(np.sin((1-k)*om)*start+np.sin(k*om)*end)/np.sin(om)
        lift=np.sin(k[:,0]*np.pi)*(.10*(1-u)+.04); d=nrm(d+np.outer(lift,A(0,0,-.35*(1-u))+A(0,.25,0)))
        r=surf(d)+.035+.035*layer+.06*np.sin(k[:,0]*np.pi)*(.4+u); p=HC+d*r[:,None]
        T=16; g=np.linspace(0,1,T+1)[1:]; e=p[-1]; o=nrm((e*A(1,0,1))[None])[0]; dn=e[1]-ln_
        ph=side*2.2+u*7.5+(seed-.5)*2.6; sd=np.cross(o,[0,1,0]); 
        c=.17*np.sin(g*np.pi)-.03*g**2+.13*sm(.66,1,g)
        q=e+np.outer(c+wave*.8*np.sin(g*10.+ph)*g,o)+np.outer(wave*1.25*np.sin(g*9.5+ph*1.3)*g**.7,sd)-np.outer(g*dn,A(0,1,0))
        path=np.vstack([p,q])
        for _ in range(4):
            dd=obs(path); G=np.stack([obs(path+A(*[.01*(i==j) for j in range(3)]))-dd for i in range(3)],-1); G=nrm(G+1e-9); push=np.maximum(0,.045+.03*layer-dd); push[:3]=0; path=path+G*push[:,None]
        for _ in range(2): path[1:-1]=.25*path[:-2]+.5*path[1:-1]+.25*path[2:]
        # resample smoothly
        s=np.concatenate([[0],np.cumsum(ln(np.diff(path,axis=0)))]); ts=np.linspace(0,s[-1],34); path=np.stack([np.interp(ts,s,path[:,i]) for i in range(3)],-1)
        for _ in range(2): path[1:-1]=.25*path[:-2]+.5*path[1:-1]+.25*path[2:]
        v=np.linspace(0,1,34); wid=w*(.35+.65*sm(0,.25,v))*(1-.94*sm(.62,1,v)**1.2); return path,wid,wid*.40+.004
    for side in(-1,1):
        for layer,cnt,w in((0,24,.125),(1,24,.10),(2,30,.062)):
            for i in range(cnt):
                u=np.clip((i+.5)/cnt+rng.normal(0,.015),0,1)
                if layer==2: u=u**1.2
                pth,wd,tk=lock(side,u,layer,w*rng.uniform(.85,1.2),-1.16-.10*u+rng.uniform(-.12,.12),rng.random(),rng.uniform(.13,.20)); add(pth,wd,tk,rng.random(),.72+.14*layer)
    for i in range(90):  # flyaway wisps and baby hair
        side=rng.choice([-1,1]); u=rng.random()**1.5; pth,wd,tk=lock(side,u,2.3+rng.random(),.011,-1.15+rng.uniform(-.2,.35),rng.random(),rng.uniform(.06,.11)); add(pth,np.maximum(wd,.004),np.maximum(wd*.8,.004),rng.random(),1.)
    for i in range(60):
        x=rng.uniform(-.62,.62); y=.74-.42*abs(x)**1.5; d0=nrm(A(x,y+.06,np.sqrt(max(.02,1-x*x-y*y)))[None])[0]; g=np.linspace(0,1,12)[:,None]; sg=np.sign(x+.13)
        d=nrm(d0+g*A(sg*rng.uniform(.10,.28),rng.uniform(-.10,.02),0)-g**2*A(0,rng.uniform(.0,.09),0)); r=surf(d)+.02+.05*np.sin(g[:,0]*2.6)*rng.uniform(.3,1); w=.011*(1-.75*g[:,0]); add(HC+d*r[:,None],w,w,rng.random(),1.)
    put('hair',position=np.vstack(P),normal=np.vstack(Nn),ao=np.concatenate(Ao),uvs=np.vstack(U),sway=np.concatenate(Sw),index=np.vstack(I))
    open(OUT+'/auni.bin','wb').write(b''.join(blob)); json.dump(M,open(OUT+'/auni.json','w')); print('MB',off/1e6)
