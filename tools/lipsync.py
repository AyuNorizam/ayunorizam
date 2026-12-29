"""Letter-level lip-sync alignment shared by voice.py and import_voice.py (44.1 kHz mono input)"""
import re,math,numpy as np
def env(x,h=441):
    n=len(x)//h; return np.sqrt((x[:n*h].reshape(n,h)**2).mean(1)+1e-12)
# ---- lip sync: Viterbi alignment of letters to acoustic classes at 10 ms
V=set('aiueo')
def letters(t):
    t=t.lower(); t=re.sub('ng','N',t); t=re.sub('ny','Y',t); return [c for c in re.sub(r'[^a-zNY ]',' ',t).strip()]
def lipsync(x,t):
    e=env(x); L=np.log(e+1e-4); L=(L-np.percentile(L,5))/(np.percentile(L,95)-np.percentile(L,5)+1e-6); n=len(e)
    z=np.array([np.mean(np.abs(np.diff(np.sign(x[i*441:(i+1)*441]))))/2 for i in range(n)]); z=np.clip(z/.25,0,1)
    P=letters(t); tgt={**{v:(1,.15,8) for v in V},**{c:(.55,.1,5) for c in'mnNYlwjr'},**{c:(.2,.3,5) for c in'bpdtgkc'},**{c:(.4,1,7) for c in'szf'},'h':(.4,.4,5),'y':(.7,.2,5),' ':(.1,.1,3)}
    K=len(P); C=np.full((K,n),9.)
    for k,p in enumerate(P):
        a,b,_=tgt.get(p,(.5,.3,5)); C[k]=(L-a)**2*(1 if p in V else 1.2)+.8*(z-b)**2
    INF=1e9; mn=2; dp=np.full((K,n+1),INF); bt=np.zeros((K,n+1),int); cs=np.concatenate([np.zeros((K,1)),np.cumsum(C,1)],1)
    for k in range(K):
        dur=tgt.get(P[k],(0,0,5))[2]
        for j in range(1,n+1):
            for l in range(1,min(j,45)+1):
                pv=0 if k==0 and j==l else (dp[k-1,j-l] if k else INF)
                if pv>=INF: continue
                v=pv+cs[k,j]-cs[k,j-l]+.12*math.log(max(l,1)/dur)**2*2+(1 if l<mn else 0)
                if v<dp[k,j]: dp[k,j]=v; bt[k,j]=l
    j=n; o=[]
    for k in range(K-1,-1,-1):
        l=bt[k,j]; o.append((P[k],round((j-l)*.01,3),round(j*.01,3))); j-=l
    return o[::-1]
