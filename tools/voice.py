"""Malay voice-over: synthesise, verify, time and lip-sync every line.
usage: voice.py <tts_models_dir> <out_dir>   (see README)"""
import sys,re,json,os,math,numpy as np,soundfile as sf,sherpa_onnx as so
from scipy.signal import resample_poly
M,OUT=sys.argv[1:3]; os.makedirs(OUT,exist_ok=True)
SID=3; SEMI=4.0; SR=44100
N="satu dua tiga empat lima enam tujuh lapan sembilan sepuluh".split()
# (kind, text/number, gap-after seconds). "count" n -> spoken numbers 1..n, one per appearing object
S=[
 ('intro',1.7,[('say','Hai kawan-kawan!',.18),('say','Apa khabar?',.45),('say','Hari ini Auni nak ajak kawan-kawan belajar nombor!',.2),('say','Jom kita kira sama-sama!',.35)]),
 ('n1',.35,[('say','Ini nombor satu!',.25),('say','Satu epal.',.25),('say','Cuba kawan-kawan ikut Auni.',.25),('say','Satu!',.6)]),
 ('n2',.35,[('say','Ini nombor dua!',.2),('say','Jom kira.',.2),('count',2,.2),('say','Ada dua belon!',.45)]),
 ('n3',.35,[('say','Ini nombor tiga!',.2),('say','Mari kira strawberi ni.',.2),('count',3,.15),('say','Pandainya!',.45)]),
 ('n4',.35,[('say','Ini nombor empat!',.2),('say','Cuba kira itik Auni.',.2),('count',4,.55)]),
 ('n5',.35,[('say','Ini nombor lima!',.2),('say','Auni ada lima jari.',.2),('say','Jom kira sama-sama!',.2),('count',5,.55)]),
 ('n6',.8,[('say','Ini nombor enam!',.2),('say','Wah, ada banyak rama-rama!',.2),('say','Mari kira.',.15),('count',6,.5)]),
 ('n7',.35,[('say','Ini nombor tujuh!',.2),('say','Jom kira bunga yang cantik ni.',.2),('say','Satu hingga tujuh!',.2),('count',7,.6)]),
 ('n8',.8,[('say','Ini nombor lapan!',.2),('say','Tengok ikan berenang!',.2),('say','Mari kira semuanya.',.15),('count',8,.5)]),
 ('n9',.8,[('say','Ini nombor sembilan!',.2),('say','Banyaknya belon!',.2),('say','Jom kira sama-sama sampai sembilan!',.2),('count',9,.5)]),
 ('n10',.8,[('say','Wah!',.12),('say','Ini nombor sepuluh!',.25),('say','Kita dah sampai nombor sepuluh!',.25),('say','Hebatnya kawan-kawan!',.7)]),
 ('end',.8,[('say','Jom kita sebut sekali lagi!',.2),('count',10,.35),('say','Yeay!',.2),('say','Kita dah berjaya belajar nombor satu hingga sepuluh!',.25),('say','Terima kasih kawan-kawan.',.2),('say','Jumpa lagi!',1.9)]),
]
D=M+'/sherpa-onnx-supertonic-3-tts-int8-2026-05-11/'
m=so.OfflineTtsSupertonicModelConfig(**{k:D+k+'.int8.onnx' for k in('duration_predictor','text_encoder','vector_estimator','vocoder')},tts_json=D+'tts.json',unicode_indexer=D+'unicode_indexer.bin',voice_style=D+'voice.bin')
tts=so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(supertonic=m,num_threads=4)))
D=M+'/sherpa-onnx-whisper-small/small-'
asr=so.OfflineRecognizer.from_whisper(encoder=D+'encoder.int8.onnx',decoder=D+'decoder.int8.onnx',tokens=D+'tokens.txt',language='ms',num_threads=4)
def hear(x):
    s=asr.create_stream(); s.accept_waveform(SR,np.concatenate([np.zeros(8000,'f4'),x,np.zeros(8000,'f4')])); asr.decode_stream(s); return s.result.text.strip()
def env(x,h=441):
    n=len(x)//h; return np.sqrt((x[:n*h].reshape(n,h)**2).mean(1)+1e-12)
def trim(x,p=.02):
    e=env(x); i=np.where(e>.035*e.max())[0]; a=max(0,i[0]*441-int(p*SR)); b=min(len(x),(i[-1]+1)*441+int(.05*SR)); x=x[a:b].copy()
    f=int(.008*SR); x[:f]*=np.linspace(0,1,f); x[-f:]*=np.linspace(1,0,f); return x
def synth(t,speed):
    g=so.GenerationConfig(); g.sid=SID; g.speed=speed; g.num_steps=14; g.extra={'lang':'id'}
    r=tts.generate(t,g); assert r.sample_rate==SR
    x=np.array(r.samples,'f4'); q=2**(SEMI/12); x=resample_poly(x,1000,int(round(1000*q))).astype('f4')  # child-like pitch + formants
    x=trim(x); return x*(.11/np.sqrt((x**2).mean()))
def split(x,n):
    """split a spoken list on its n-1 longest pauses"""
    e=env(x); q=e<.09*np.percentile(e,95); runs=[];i=0
    while i<len(q):
        if q[i]:
            j=i
            while j<len(q) and q[j]: j+=1
            if i>0 and j<len(q): runs.append((j-i,i,j))
            i=j
        else:i+=1
    if len(runs)<n-1: return None
    r=sorted(sorted(runs,reverse=True)[:n-1],key=lambda a:a[1]); c=[0]+[(a+b)//2*441 for _,a,b in r]+[len(x)]
    if min(a for a,_,_ in r)<4: return None
    return [trim(x[c[k]:c[k+1]]) for k in range(n)]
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
import difflib
def ok(t,h):
    f=lambda s:re.sub('[^a-z]','',s.lower()); d={str(i+1):w for i,w in enumerate(N)}
    h=re.sub(r'\d+',lambda k:d.get(k[0],k[0]),h); return difflib.SequenceMatcher(None,f(t),f(h)).ratio()
def best(t):
    c=[]
    for sp in(.72,.68,.76,.8):
        x=synth(t,sp); h=hear(x); r=ok(t,h); c.append((r,x,h))
        if r>.93: break
    r,x,h=max(c,key=lambda a:a[0]); print(f'{r:.2f} {len(x)/SR:.2f}s  {t}  <- {h}',flush=True); return x
def counts():
    """gather several takes of every number (spoken in a list, and alone) and keep the clearest"""
    T=[[] for _ in N]
    for sep,sp in(("! ",.74),(". ",.74)):
        p=split(synth(sep.join(w.capitalize() for w in N)+sep.strip(),sp),10)
        if p: [T[i].append((y,'list')) for i,y in enumerate(p)]
    for i,w in enumerate(N):
        for sp in(.74,.8,.68): T[i].append((synth(w.capitalize()+'!',sp),'solo'))
    out=[]
    for i,w in enumerate(N):
        c=[]
        for y,k in T[i]:
            h=hear(y); d=len(y)/SR; c.append((ok(w,h)+(.05 if k=='list' else 0)-max(0,d-.85)-max(0,.3-d)*2,h,round(d,2),k,y))
        c.sort(key=lambda a:-a[0]); print('count',w,[a[:4] for a in c],flush=True); out.append(c[0][-1])
    return out
ten=counts()
T=0; clips=[]; scenes=[]; cache={}
for name,lead,items in S:
    t0=T; T+=lead; ct=[]; says=[]
    for kind,v,gap in items:
        if kind=='say':
            if v not in cache: x=best(v); cache[v]=(x,lipsync(x,v))
            x,l=cache[v]; clips.append((T,x)); says.append(dict(t=round(T,3),d=round(len(x)/SR,3),text=v,ph=[(p,round(T+a,3),round(T+b,3)) for p,a,b in l])); T+=len(x)/SR+gap
        else:
            for i in range(v):
                x=ten[i]; k=('c',i)
                if k not in cache: cache[k]=lipsync(x,N[i])
                clips.append((T,x)); ct.append(round(T,3)); says.append(dict(t=round(T,3),d=round(len(x)/SR,3),text=N[i],count=i+1,ph=[(p,round(T+a,3),round(T+b,3)) for p,a,b in cache[k]])); T+=max(len(x)/SR+.06,.68)
            T+=gap
    scenes.append(dict(id=name,start=round(t0,3),end=round(T,3),counts=ct,lines=says))
y=np.zeros(int(T*SR)+SR,'f4')
for t,x in clips: i=int(t*SR); y[i:i+len(x)]+=x
sf.write(OUT+'/voice.wav',y,SR); json.dump(dict(duration=round(T,3),scenes=scenes),open(OUT+'/timeline.json','w'),ensure_ascii=False)
print('TOTAL',T); [print(s['id'],s['start'],s['end']) for s in scenes]
