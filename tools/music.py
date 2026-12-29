"""Original background music + sound effects, ducked under the voice.  music.py <assets> [--no-voice]  (--no-voice writes music_fx.wav for a separate voice-over)"""
import sys,json,numpy as np,soundfile as sf
from scipy.signal import butter,sosfilt,fftconvolve
A=sys.argv[1]; T=json.load(open(A+'/timeline.json')); v,SR=sf.read(A+'/voice.wav',dtype='float32'); D=T['duration']; N=int((D+.3)*SR); rng=np.random.default_rng(3)
v=np.pad(v,(0,max(0,N-len(v))))[:N]; mus=np.zeros((N,2)); fx=np.zeros((N,2)); hz=lambda m:440*2**((m-69)/12)
def add(b,t,x,g=1,pan=0):
    i=int(t*SR); 
    if i>=N or i<0: return
    x=x[:N-i]; b[i:i+len(x),0]+=x*g*np.cos((pan+1)*np.pi/4)*1.2; b[i:i+len(x),1]+=x*g*np.sin((pan+1)*np.pi/4)*1.2
tt=lambda d:np.arange(int(d*SR))/SR
C={}
def memo(f):
    def g(*a):
        k=(f.__name__,)+a
        if k not in C: C[k]=f(*a)
        return C[k]
    return g
@memo
def pluck(m,d=.9): # ukulele: Karplus-Strong
    n=int(SR/hz(m)); b=rng.uniform(-1,1,n); b=np.convolve(b,np.ones(4)/4,'same'); L=int(d*SR); o=np.zeros(L); o[:n]=b
    for i in range(n,L,n-1): 
        j=min(n-1,L-i); o[i:i+j]=.4965*(o[i-n:i-n+j]+o[i-n+1:i-n+1+j])
    return o*np.minimum(1,(d-tt(d))*20)
@memo
def bell(m,d=1.3): t=tt(d); f=hz(m); return (np.sin(2*np.pi*f*t)*np.exp(-3.6*t)+.45*np.sin(2*np.pi*f*3.99*t)*np.exp(-9*t)+.12*np.sin(2*np.pi*f*9.1*t)*np.exp(-20*t))*np.minimum(1,t*400)*np.minimum(1,(d-t)*20)
@memo
def marimba(m,d=.5): t=tt(d); f=hz(m); return (np.sin(2*np.pi*f*t)*np.exp(-9*t)+.25*np.sin(2*np.pi*f*4*t)*np.exp(-26*t))*np.minimum(1,t*500)
@memo
def bass(m,d=.42): t=tt(d); f=hz(m); return np.tanh(1.4*(np.sin(2*np.pi*f*t)+.25*np.sin(4*np.pi*f*t)))*np.exp(-4*t)*np.minimum(1,t*200)*np.minimum(1,(d-t)*40)
@memo
def shaker(k): t=tt(.07); return sosfilt(butter(2,6500,'hp',fs=SR,output='sos'),rng.normal(0,1,len(t)))*np.exp(-60*t)*np.minimum(1,t*300)
@memo
def clap(k): t=tt(.16); return sosfilt(butter(2,[900,3800],'bp',fs=SR,output='sos'),rng.normal(0,1,len(t)))*(np.exp(-45*t)+.6*np.exp(-60*abs(t-.012)))
@memo
def kick(k): t=tt(.2); return np.sin(2*np.pi*(52*t+34*(1-np.exp(-28*t))/28*3))*np.exp(-15*t)
def whoosh(d): t=tt(d); n=rng.normal(0,1,len(t)); a=sosfilt(butter(2,[500,2500],'bp',fs=SR,output='sos'),n); b=sosfilt(butter(2,[2500,8000],'bp',fs=SR,output='sos'),n); k=t/d; return (a*(1-k)+b*k)*np.sin(np.pi*k)**2
def pop_(m): t=tt(.13); f=hz(m)*(1+1.2*np.exp(-45*t)); return np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-26*t)*np.minimum(1,t*900)
# ---- bouncy major-key tune, 116 bpm, bars of 4
bpm=116; q=60/bpm; bar=4*q; prog=[(60,[0,4,7]),(57,[0,3,7]),(65,[0,4,7]),(67,[0,4,7]),(60,[0,4,7]),(64,[0,3,7]),(65,[0,4,7]),(67,[0,4,7,10])]
tune=[[(0,76),(1,79),(1.5,76),(2,72),(3,74)],[(0,72),(.5,74),(1,76),(2,69)],[(0,72),(1,77),(1.5,76),(2,74),(3,72)],[(0,74),(1,71),(2,67),(3,71)],[(0,76),(.5,76),(1,79),(2,84),(3,79)],[(0,83),(1,79),(2,76)],[(0,77),(.5,79),(1,81),(2,77),(3,74)],[(0,74),(.5,76),(1,74),(2,71),(3,67)]]
sea=next(s for s in T['scenes'] if s['id']=='n8'); night=next(s for s in T['scenes'] if s['id']=='n10')
for b in range(int(D/bar)+1):
    t0=b*bar; r,ch=prog[b%8]; soft=sea['start']<t0+bar/2<sea['end'] or night['start']<t0+bar/2<night['end']-2
    for k in (0,2): add(mus,t0+k*q,bass(r-24 if r-24>=36 else r-12),.30)
    if not soft:
        for k in (0,2): add(mus,t0+k*q,kick(0),.32)
        for k in (1,3): add(mus,t0+k*q,clap(0),.10,.1)
        for k in range(8): add(mus,t0+k*q/2,shaker(k%3),.05 if k%2 else .028,-.4)
        for k in (0,1,1.5,2.5,3,3.5):
            for j,c in enumerate(ch[:3]+[12]): add(mus,t0+k*q+j*.011,pluck((r if r<64 else r-12)+c),.085,.35)
    else:
        for k in range(8): c=(ch[:3]+[12])[[0,1,2,3,2,1,2,3][k]]; add(mus,t0+k*q/2,bell(r+12+c),.045,(-1)**k*.5)
    for k,m in tune[b%8]: 
        add(mus,t0+k*q,marimba(m),.13,-.25)
        if (b//8)%2 or soft: add(mus,t0+k*q,bell(m+12),.028,.3)
scale=[72,74,76,77,79,81,83,84,86,88]
S={s['id']:s for s in T['scenes']}
for s in T['scenes']:
    ls=s['lines']; n=s['id']
    if n not in('intro','end'):
        ti=s['start']+(ls[0]['t']-s['start'])*.55; add(fx,ti+.33,kick(1),.45); add(fx,ti+.33,marimba(48),.35)
        for j,m in enumerate((84,88,91)): add(fx,ls[0]['t']+ls[0]['d']*.5+j*.06,bell(m),.05,.3)
    for i,c in enumerate(s['counts']): add(fx,c-.03,pop_(scale[i]),.16,-.3+.07*i); add(fx,c,bell(scale[i]+12),.055,-.3+.07*i)
for i,(a,b) in enumerate(zip(T['scenes'],T['scenes'][1:])):
    if b['id'] in('n6','n8','n9','n10','end'):
        add(fx,b['start']-.3,whoosh(1.15),.16)
        for j in range(12): add(fx,b['start']-.15+j*.055,bell(84+[0,2,4,7,9,12,14,16,19,21,24,26][j],.8),.030,np.sin(j))
for i in range(6): add(fx,.08+i*.27,pop_(55+(i%2)*3),.10,.8-i*.16)  # running steps
t=S['intro']['lines'][2]['t']
for i in range(3): add(fx,t+i*.22+.05,pop_(76+4*i),.15,.3)
add(fx,S['n1']['lines'][1]['t']+.2,kick(1),.5); add(fx,S['n1']['lines'][1]['t']+.2,pop_(72),.15)
for i in range(10): add(fx,S['n10']['start']+.75+i*.43,bell(scale[i]+12,1.6),.085,-.7+.15*i)
y=next(l['t'] for l in S['end']['lines'] if l['text']=='Yeay!')
for j,m in enumerate((72,76,79,84,88,91,96)): add(fx,y-.05+j*.07,bell(m),.07,np.sin(j))
add(fx,y,whoosh(.7),.12)
for t0,t1 in((S['end']['lines'][-3]['t']+.6,S['end']['lines'][-3]['t']+3.2),(S['n10']['end']-.6,S['n10']['end'])):
    for u in np.arange(t0,t1,.30): add(fx,u,clap(0),.16,rng.uniform(-.4,.4))
# room for music, light presence for voice
ir=rng.normal(0,1,(int(.9*SR),2))*np.exp(-6.5*tt(.9))[:,None]; ir/=np.sqrt((ir**2).sum(0)); rv=lambda x,g:x+g*np.stack([fftconvolve(x[:,c],ir[:,c])[:N] for c in(0,1)],1)
mus=rv(mus,.16); fx=rv(fx,.22); v=sosfilt(butter(2,110,'hp',fs=SR,output='sos'),v); v=v+.18*sosfilt(butter(1,[2500,6000],'bp',fs=SR,output='sos'),v); vs=np.stack([v,v],1); vs=vs+.05*np.stack([fftconvolve(v,ir[:,c])[:N] for c in(0,1)],1)
e=np.abs(v); w=int(.25*SR); e=np.convolve(e,np.ones(w)/w,'same'); duck=1-.58*np.clip(e/.05,0,1)
end=np.clip((D-np.arange(N)/SR)/1.6,0,1); NV='--no-voice' in sys.argv; duck=np.ones(N) if NV else duck; mus*=(duck*end*np.minimum(1,np.arange(N)/SR/.3))[:,None]; rms=lambda x:np.sqrt((x**2).mean())
m=vs*1.25+mus*(.050/rms(mus))+fx*.9; m=m-vs*1.25 if NV else m; m=m*(.75 if NV else 1); m=np.tanh(m*1.05)/np.tanh(1.05); m=m*min(1,.89/np.abs(m).max()) if NV else m*.89/np.abs(m).max(); sf.write(A+('/music_fx.wav' if NV else '/mix.wav'),m[:int(D*SR)],SR); sp=e>.02; print('voice/music dB while speaking',20*np.log10(rms(vs[sp]*1.25)/rms((mus*(.050/rms(mus)))[sp])))
