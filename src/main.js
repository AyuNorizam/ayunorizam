import { Director } from './director.js';
const q = new URLSearchParams(location.search), W = +q.get('w') || 1280, H = +q.get('h') || 720;
window.init = async () => { window.d = await Director.make(document.querySelector('canvas'), W, H, new URL('assets/', location.href).href, { shadow: +q.get('sh') || 2048 }); d.look0 = d.camAt(0).p.constructor; return d.duration; };
window.shot = o => { const t = performance.now(); d.render(o.t); if (o.cam) { const c = d.camAt; d.camAt = () => ({ p: new d.look0(...o.cam[0]), g: new d.look0(...o.cam[1]), f: 28 }); d.render(o.t); d.camAt = c; } d.st.r.getContext().readPixels(0, 0, 1, 1, 6408, 5121, new Uint8Array(4)); return performance.now() - t; };
if (q.has('play')) (async () => { await init(); const a = new Audio('assets/mix.m4a'); document.body.onclick = () => a.play(); const f = () => { d.render(a.currentTime); requestAnimationFrame(f); }; f(); })();
