"""Insert breathing room into the finished voice track: retime.py <assets> <scene>:<seconds> ...  (pads before each scene's end)"""
import sys,json,numpy as np,soundfile as sf
A=sys.argv[1]; T=json.load(open(A+'/timeline.json')); y,sr=sf.read(A+'/voice.wav',dtype='float32')
for a in sys.argv[2:]:
    n,p=a.split(':'); p=float(p); s=next(s for s in T['scenes'] if s['id']==n); c=max(l['t']+l['d'] for l in s['lines'])+.12
    y=np.concatenate([y[:int(c*sr)],np.zeros(int(p*sr),'f4'),y[int(c*sr):]]); f=lambda t:round(t+p,3) if t>=c else t
    for q in T['scenes']:
        q['start'],q['end']=f(q['start']),f(q['end']); q['counts']=[f(t) for t in q['counts']]
        for l in q['lines']: l['t']=f(l['t']); l['ph']=[[k,f(u),f(v)] for k,u,v in l['ph']]
    T['duration']=round(T['duration']+p,3)
sf.write(A+'/voice.wav',y,sr); json.dump(T,open(A+'/timeline.json','w'),ensure_ascii=False); print(T['duration'])
