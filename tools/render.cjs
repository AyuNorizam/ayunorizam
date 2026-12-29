// node render.cjs <w> <h> <fps> <outdir> <worker i> <workers n> [ext]   – resumable frame renderer (contiguous chunks shared by lock files)
const{chromium}=require('playwright'),{serve,ARGS}=require('./grab.cjs'),fs=require('fs'),path=require('path');
(async()=>{const[,,w,h,fps,out,me]=process.argv;fs.mkdirSync(out,{recursive:true});const[s,p]=await serve(path.resolve(__dirname,'..'));const b=await chromium.launch({args:ARGS});const g=await b.newPage({viewport:{width:640,height:360}});g.on('pageerror',e=>console.log('ERR',e.message));
await g.goto(`http://localhost:${p}/index.html?w=${w}&h=${h}`);const D=await g.evaluate(()=>init()),N=Math.round(D*fps),C=24;let done=0,t0=Date.now();
for(let c=0;c*C<N;c++){const lock=`${out}/c${c}.lock`;try{fs.writeFileSync(lock,me,{flag:'wx'})}catch{continue}
 for(let i=c*C;i<Math.min(N,(c+1)*C);i++){const f=`${out}/${String(i).padStart(5,'0')}.jpg`;if(fs.existsSync(f))continue;const d=await g.evaluate(t=>{shot({t});return document.querySelector('canvas').toDataURL('image/jpeg',.96)},i/fps);fs.writeFileSync(f+'.t',Buffer.from(d.split(',')[1],'base64'));fs.renameSync(f+'.t',f);done++;}
 console.log(me,'chunk',c,done,((Date.now()-t0)/done|0)+'ms/f');}
await b.close();s.close();console.log(me,'finished',N);})();
