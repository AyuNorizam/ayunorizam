"""Use a recorded voice-over (e.g. ElevenLabs) of skrip/skrip-elevenlabs.txt.  import_voice.py <recording.wav, 44.1 kHz mono> <assets>
Cuts the recording into the lines of timeline.json, keeps the speaker's own pauses inside a scene, keeps the old room
between scenes for the transitions, and rebuilds voice.wav + timeline.json with fresh lip-sync."""
import sys,json,numpy as np,soundfile as sf
from lipsync import env,lipsync
from concurrent.futures import ProcessPoolExecutor
R,A=sys.argv[1:3]; x,SR=sf.read(R,dtype='float32'); assert SR==44100 and x.ndim==1; H=441
T=json.load(open(A+'/timeline.json')); L=[l for s in T['scenes'] for l in s['lines']]
e=env(x); n=len(e); db=20*np.log10(e/np.percentile(e,95)); quiet=db<-26
sp=[]; i=0; last=0; runs=[]
while i<n:
    j=i
    while j<n and quiet[j]==quiet[i]: j+=1
    if quiet[i] and j-i>=12: runs.append((i,j))
    i=j
for i,j in runs+[(n,n)]:
    if i-last>5: sp.append([last,i])
    last=j
# match pieces to lines on length: a piece holds 1..4 whole lines (dynamic programming)
w=np.array([len(l['text'])+3. for l in L]); w*=sum(b-a for a,b in sp)/w.sum(); old=np.array([l['d']*100 for l in L]); w=.5*w+.5*old*(sum(b-a for a,b in sp)/old.sum())
P,K=len(sp),len(L); D=np.full((P+1,K+1),1e9); B=np.zeros((P+1,K+1),int); D[0,0]=0
for p in range(P):
    d=sp[p][1]-sp[p][0]
    for k in range(K):
        if D[p,k]>=1e9: continue
        for m in range(1,min(4,K-k)+1):
            c=D[p,k]+np.log(d/(w[k:k+m].sum()+8*(m-1)))**2+(m-1)*.25
            if c<D[p+1,k+m]: D[p+1,k+m]=c; B[p+1,k+m]=m
assert D[P,K]<1e9,(P,K); k=K; cuts=[None]*K
for p in range(P,0,-1):
    m=B[p,k]; k-=m; a,b=sp[p-1]; f=np.convolve(e,np.ones(3)/3,'same'); c=[a]
    for q in range(1,m):  # split at the quietest moment near the expected boundary
        g=a+(b-a)*w[k:k+q].sum()/w[k:k+m].sum(); u,v=max(c[-1]+12,int(g-22)),min(b-12,int(g+22)); c.append(u+int(np.argmin(f[u:v])))
    c.append(b)
    if m>1: print('split',[(round(s/100,2),L[k+q]['text']) for q,s in enumerate(c[:-1])],'cut levels dB',[round(float(db[s]),1) for s in c[1:-1]])
    for q in range(m): cuts[k+q]=(c[q],c[q+1],q>0,q<m-1)
def clip(c):
    a,b,j0,j1=c; a=a*H-(0 if j0 else int(.03*SR)); b=b*H+(0 if j1 else int(.07*SR)); a=max(0,a); y=x[a:b].copy();
    if not j0: f=int(.02*SR); y[:f]*=np.linspace(0,1,f)
    if not j1: f=int(.05*SR); y[-f:]*=np.linspace(1,0,f)
    return a/SR,y
C=[clip(c) for c in cuts]; g=.11/np.sqrt(np.mean(np.concatenate([y for _,y in C])**2)); C=[(a,y*g) for a,y in C]
if __name__=='__main__':
    with ProcessPoolExecutor(4) as ex: ph=list(ex.map(lipsync,[y for _,y in C],[l['text'] for l in L]))
    t=0; k=0; out=[]
    for s in T['scenes']:
        ls=s['lines']; lead=ls[0]['t']-s['start']; tail=s['end']-ls[-1]['t']-ls[-1]['d']; s['start']=round(t,3); off=t+lead-C[k][0]
        for l in ls:
            a,y=C[k]; l['t']=round(a+off,3); l['d']=round(len(y)/SR,3); l['ph']=[(p,round(l['t']+u,3),round(l['t']+v,3)) for p,u,v in ph[k]]; out.append((a+off,y)); k+=1
        s['counts']=[l['t'] for l in ls if 'count' in l]; t=ls[-1]['t']+ls[-1]['d']+tail; s['end']=round(t,3)
    T['duration']=round(t,3); v=np.zeros(int(t*SR)+SR,'f4')
    for a,y in out: i=int(round(a*SR)); v[i:i+len(y)]+=y
    sf.write(A+'/voice.wav',v,SR); json.dump(T,open(A+'/timeline.json','w'),ensure_ascii=False)
    for (a,y),l in zip(C,L): print(f"{a:6.2f} -> {l['t']:6.2f} {l['d']:.2f} {l['text']}")
    print('duration',T['duration'],'peak',np.abs(v).max())
