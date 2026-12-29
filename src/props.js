// Counting objects and 3D lettering
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mat, taper, flower } from './auni.js';
export const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
export const M = (color, rough = .55, o = {}) => mat({ color, rough, ao: false, env: .7, ...o });
export const mesh = (g, m, x = 0, y = 0, z = 0, s = 1) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.position.set(x, y, z); Array.isArray(s) ? o.scale.set(...s) : o.scale.setScalar(s); return o; };
export const grp = (...c) => { const g = new THREE.Group(); c.flat().forEach(x => g.add(x)); return g; };
export const S = (r, w = 32) => new THREE.SphereGeometry(r, w, w >> 1);
export const RB = (x, y, z, r = .06, s = 4) => new RoundedBoxGeometry(x, y, z, s, Math.min(r, x / 2.01, y / 2.01, z / 2.01));
export const CY = (a, b, h, s = 32) => new THREE.CylinderGeometry(a, b, h, s);
const curve = (...p) => new THREE.CatmullRomCurve3(p.map(a => V(...a)));
const lathe = (p, s = 48) => new THREE.LatheGeometry(new THREE.SplineCurve(p.map(a => new THREE.Vector2(...a))).getPoints(60).map(v => (v.x = Math.max(0, v.x), v)), s);
let FONT; export const setFont = f => FONT = f;
export const NCOL = ['', '#f0524f', '#ff9130', '#f7b90f', '#4fb95a', '#24b3b3', '#4c8df0', '#9164e0', '#f06aa8', '#ff7043', '#ef4b7e'];
export const WORD = ['', 'SATU', 'DUA', 'TIGA', 'EMPAT', 'LIMA', 'ENAM', 'TUJUH', 'LAPAN', 'SEMBILAN', 'SEPULUH'];
/** puffy bevelled 3D text, centred on x, standing on y=0 */
export function text(str, h, color, { depth = .22, rough = .28, track = .02, bevel = .055, colors } = {}) {
  const k = h / (FONT.upm * .70), g = new THREE.Group(); let x = 0; const parts = [];
  for (const ch of str) {
    if (ch === ' ') { x += .30 * h; continue; } const G = FONT.g[ch], P = new THREE.ShapePath(); const f = v => v * k;
    for (const [op, a] of G.c) { if (op === 'moveTo') P.moveTo(f(a[0][0]), f(a[0][1])); else if (op === 'lineTo') P.lineTo(f(a[0][0]), f(a[0][1])); else if (op === 'curveTo') P.bezierCurveTo(...a.flat().map(f)); else if (op === 'qCurveTo') { for (let i = 0; i < a.length - 1; i++) { const c = a[i], e = i === a.length - 2 ? a[i + 1] : [(a[i][0] + a[i + 1][0]) / 2, (a[i][1] + a[i + 1][1]) / 2]; P.quadraticCurveTo(f(c[0]), f(c[1]), f(e[0]), f(e[1])); } } }
    const area = P.subPaths.map(s => THREE.ShapeUtils.area(s.getPoints())), big = area.reduce((m, v) => Math.abs(v) > Math.abs(m) ? v : m, 0), outer = P.subPaths.filter((s, i) => area[i] * big > 0), holes = P.subPaths.filter((s, i) => area[i] * big < 0);
    const sh = outer.map(o => { const s = new THREE.Shape(o.getPoints(14)); s.holes = outer.length === 1 ? holes.map(q => new THREE.Path(q.getPoints(14))) : []; return s; });
    const b = bevel * h * .6; const e = new THREE.ExtrudeGeometry(sh, { depth: depth * h, bevelEnabled: true, bevelThickness: b, bevelSize: b * .75, bevelOffset: -b * .2, bevelSegments: 6, curveSegments: 14 });
    e.translate(x, 0, -depth * h / 2); parts.push([e, parts.length]); x += f(G.w) + track * h;
  }
  for (const [e, i] of parts) { e.translate(-(x - track * h) / 2, 0, 0); g.add(mesh(e, M(colors ? colors[i % colors.length] : color, rough, { env: 1.1 }))); }
  g.userData.w = x; return g;
}
export const number = (n, h = 2.2) => text(String(n), h, NCOL[n], { depth: .26, bevel: .10, track: -.03 });

export function apple() {
  const b = mesh(lathe([[0, .40], [.10, .455], [.26, .50], [.44, .40], [.52, .12], [.46, -.18], [.30, -.42], [.14, -.47], [0, -.42]]), mat({ color: '#e3272c', rough: .25, ao: false, env: 1.1, fcolor: 'float st=vn(vec3(atan(vP.x,vP.z)*9.,vP.y*2.,1.));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95,.45,.12),smoothstep(.55,.9,st)*.35+smoothstep(.36,.46,vP.y)*.35);' }));
  const l = mesh(S(.2), M('#5fb84a', .5), .19, .66, 0, [1, .16, .5]); l.rotation.z = .5;
  const g = grp(b, mesh(taper(curve([0, .38, 0], [.02, .55, 0], [.07, .70, 0]), 10, k => .026 + .012 * k), M('#7a4a2b', .8)), l); g.children.forEach(c => c.position.y += .47); return g;
}
export function strawberry() {
  const p = [[0, .30], [.16, .31], [.31, .22], [.335, .06], [.25, -.16], [.12, -.33], [0, -.39]], b = mesh(lathe(p), M('#ee2f45', .32, { env: 1 })), g = grp(b), sm = M('#ffd76a', .5), sg = S(.022, 8), sp = new THREE.SplineCurve(p.map(a => new THREE.Vector2(...a)));
  for (let r = 0; r < 6; r++) { const q = sp.getPoint(.24 + r * .118), n = 11 - r; for (let i = 0; i < n; i++) { const a = (i + r % 2 * .5) / n * 6.283; g.add(mesh(sg, sm, Math.cos(a) * q.x * 1.0, q.y, Math.sin(a) * q.x * 1.0, [1, 1.5, 1])); } }
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, l = mesh(S(.14, 16), M('#54b04a', .55), Math.cos(a) * .13, .325, Math.sin(a) * .13, [1, .18, .42]); l.rotation.set(0, -a, -.28, 'YXZ'); g.add(l); }
  g.add(mesh(taper(curve([0, .3, 0], [.01, .4, 0], [.05, .48, 0]), 8, () => .022), M('#54b04a'))); g.children.forEach(c => c.position.y += .39); return g;
}
const eye = (r, x, y, z) => [mesh(S(r, 20), M('#1a1210', .15), x, y, z), mesh(S(r * .34, 10), new THREE.MeshBasicMaterial({ color: '#fff' }), x + r * .25, y + r * .4, z + r * .75)];
export function duck(col = '#ffd23b') {
  const y = M(col, .38), o = M('#ff8a2b', .4); const t = mesh(S(.2), y, -.40, .36, 0, [1, .6, .7]); t.rotation.z = -.7; const w = [1, -1].map(s => { const k = mesh(S(.22), M(new THREE.Color(col).multiplyScalar(.94), .42), -.06, .33, s * .29, [1.15, .72, .35]); k.rotation.z = -.15; return k; });
  const g = grp(mesh(S(.40), y, 0, .30, 0, [1.12, .76, .86]), t, w, mesh(S(.27), y, .24, .74, 0), mesh(S(.13), o, .50, .70, 0, [1.15, .38, .95]), eye(.045, .40, .81, .15), eye(.045, .40, .81, -.15), mesh(S(.06, 12), M('#ff9e8a', .7), .38, .70, .2, [.6, .7, .5])); g.rotation.y = -.75; return grp(g);
}
export function block(i) {
  const c = ['#ff7d7d', '#ffbd59', '#7fd17f', '#6fb7f7', '#c08cf0'][i], g = grp(mesh(RB(.62, .62, .62, .09), M(c, .42), 0, .31, 0)); const sh = [S(.13), RB(.24, .24, .1, .03), new THREE.TorusGeometry(.10, .04, 12, 32), CY(.15, .15, .08, 3), starG(.15, .06)][i];
  for (const [r, x, y, z] of [[0, 0, .31, .315], [Math.PI / 2, .315, .31, 0], [-Math.PI / 2, -.315, .31, 0]]) { const m = mesh(sh, M('#fffaf0', .5), x, y, z, i === 0 ? [1, 1, .35] : 1); m.rotation.y = r; if (i === 3) m.rotation.x = Math.PI / 2; g.add(m); } return g;
}
export function starG(r, d, inner = .52) { const s = new THREE.Shape(); const P = []; for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * inner : r; P.push([Math.cos(a) * q, Math.sin(a) * q]); } const mid = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; P.forEach((p, i) => { const pr = P[(i + 9) % 10], nx = P[(i + 1) % 10], k = i % 2 ? .22 : .30, a = mid(p, pr, k), b = mid(p, nx, k); i ? s.lineTo(...a) : s.moveTo(...a); s.quadraticCurveTo(...p, ...b); }); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: d * .8, bevelSize: r * .13, bevelSegments: 6, curveSegments: 8 }); g.translate(0, 0, -d / 2); return g; }
export function star(col = '#ffd84a') { return grp(mesh(starG(.40, .12), new THREE.MeshStandardMaterial({ color: col, emissive: '#ffb21a', emissiveIntensity: .75, roughness: .35 })), eye(.040, -.11, .02, .17), eye(.040, .11, .02, .17), mesh(new THREE.TorusGeometry(.06, .014, 8, 20, Math.PI), M('#7a3b12'), 0, -.04, .185).rotateZ(Math.PI)); }
export function balloon(col, string = 1.5) {
  const m = new THREE.MeshPhysicalMaterial({ color: col, roughness: .16, clearcoat: .6, envMapIntensity: 1.1, emissive: col, emissiveIntensity: .10 }), b = mesh(lathe([[0, .64], [.24, .60], [.46, .38], [.52, .08], [.42, -.26], [.20, -.55], [.05, -.68], [0, -.69]]), m), k = mesh(new THREE.ConeGeometry(.075, .1, 16), m, 0, -.73, 0), g = grp(b, k);
  if (string) { const s = mesh(taper(curve([0, -.76, 0], [.05, -.76 - string * .33, .02], [-.05, -.76 - string * .66, 0], [0, -.76 - string, 0]), 24, () => .010), M('#fff6ea', .8)); g.add(s); } return g;
}
export const BCOL = ['#ff5d6c', '#4aa8ff', '#ffc53a', '#5fcf73', '#b57bf0', '#ff9a4a', '#ff7fbf', '#38c8c8', '#8d8bff', '#ffe04a'];
export function butterfly(col, c2) {
  const wing = (w, h, dy) => { const s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(w * .2, h * .9, w * .9, h * 1.15, w, h * .62); s.bezierCurveTo(w * 1.08, h * .2, w * .6, -h * .1, 0, 0); const g = new THREE.ExtrudeGeometry(s, { depth: .012, bevelEnabled: true, bevelThickness: .012, bevelSize: .012, bevelSegments: 2, curveSegments: 18 }); if (dy < 0) g.scale(1, -1, 1); return g; };
  const wm = o => mat({ color: o, rough: .5, ao: false, side: THREE.DoubleSide, emissive: o, emissiveIntensity: .12 }), m1 = wm(col), m2 = wm(c2), W = [1, -1].map(s => { const p = grp(mesh(wing(.50, .46, 1), m1), mesh(wing(.36, .34, -1), m2), mesh(S(.065, 16), m2, .31, .27, .018, [1, 1, .2]), mesh(S(.045, 16), m1, .20, -.17, .018, [1, 1, .2])); p.scale.x = s; const h = grp(p); return h; });
  const dk = M('#5b3b34', .6), b = mesh(new THREE.CapsuleGeometry(.035, .30, 8, 16), dk), g = grp(W, b, mesh(S(.055, 16), dk, 0, .22, .01), [1, -1].map(s => mesh(taper(curve([0, .25, 0], [s * .05, .36, .02], [s * .11, .41, .03]), 10, k => .008 + (k > .85 ? .012 : 0)), dk))); g.userData.flap = a => { W[0].rotation.y = -a; W[1].rotation.y = a; }; return g;
}
export function plant(i) { // garden bloom that can grow out of the soil
  const C = [['#ff7f9f', '#ffd75a'], ['#ffd21a', '#e08a10'], ['#b68cf5', '#ffe27a'], ['#ff9b54', '#fff0a8'], ['#6cb8ff', '#fff2a0'], ['#ff6b6b', '#ffd75a'], ['#f59ae0', '#ffe27a']][i], f = flower(C[0], C[1], 6), g = new THREE.Group(), gr = M('#55b154', .6); f.scale.setScalar(1.02); f.position.set(0, 1.12, .06); f.rotation.x = -.22;
  f.add(mesh(S(.11, 20), M(C[1], .7), 0, 0, .06, [1, 1, .55])); g.add(mesh(taper(curve([0, 0, 0], [.03, .5, 0], [0, 1.1, 0]), 14, k => .036 - .008 * k), gr), f); for (const s of [1, -1]) { const l = mesh(S(.22, 20), gr, s * .19, .36 + s * .07, 0, [1, .22, .45]); l.rotation.z = s * .6; g.add(l); } g.userData.f = f; return g;
}
export function fish(col, c2) {
  const body = mesh(S(.40, 40), mat({ color: col, rough: .32, ao: false, env: 1, fcolor: `vec3 k=vec3(${new THREE.Color(c2).toArray().map(v => v.toFixed(3))});float b=smoothstep(.06,.045,abs(fract(vP.x*2.6+.25)-.5)-.10);diffuseColor.rgb=mix(diffuseColor.rgb,k,b*step(-.3,vP.x)*step(vP.x,.20));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.95,.85),smoothstep(-.12,-.32,vP.y)*.6);` }), 0, 0, 0, [1.12, .80, .50]); const fm = M(c2, .45, { side: THREE.DoubleSide });
  const fin = pts => { const s = new THREE.Shape(); s.moveTo(0, 0); for (const p of pts) s.quadraticCurveTo(...p); return new THREE.ExtrudeGeometry(s, { depth: .01, bevelEnabled: true, bevelSize: .02, bevelThickness: .018, bevelSegments: 3, curveSegments: 12 }); };
  const tail = grp(mesh(fin([[-.22, .34, -.36, .30], [-.26, .0, -.36, -.30], [-.22, -.34, 0, 0]]), fm)); tail.position.set(-.38, 0, 0); const top = mesh(fin([[-.05, .26, -.26, .24], [-.22, .05, -.34, -.04], [-.1, 0, 0, 0]]), fm, .10, .27, 0), side = [1, -1].map(s => { const p = grp(mesh(fin([[-.10, .10, -.22, .02], [-.16, -.14, 0, 0]]), fm)); p.position.set(.04, -.06, s * .19); p.rotation.y = -s * .7; return p; });
  const W = s => [mesh(S(.088, 20), M('#fff', .2), .27, .07, s * .135), mesh(S(.054, 16), M('#151015', .1), .305, .075, s * .185), mesh(S(.017, 8), new THREE.MeshBasicMaterial({ color: '#fff' }), .33, .10, s * .222)];
  const mo = mesh(new THREE.TorusGeometry(.035, .013, 8, 16), M('#d9573f'), .445, -.05, 0); mo.rotation.y = Math.PI / 2; const g = grp(body, tail, top, side, W(1), W(-1), mo); g.userData.swim = a => { tail.rotation.y = a * .6; side[0].rotation.x = a * .4; side[1].rotation.x = -a * .4; g.children[0].rotation.y = a * .05; }; return g;
}
