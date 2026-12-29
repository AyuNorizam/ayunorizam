// Auni: one rigged 3D character used, unchanged, in every scene.
import * as THREE from 'three';
const V = (x, y, z) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

const NOISE = `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}`;

// Standard PBR + baked AO (tinted) + optional soft subsurface + pattern hooks
export function mat(o = {}) {
  const { color = '#fff', rough = .6, sss = 0, ao = true, vhead = '', vbody = '', fhead = '', fcolor = '', fnormal = '', fend = '', uniforms = {}, env = 1, ...rest } = o;
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, envMapIntensity: env, ...rest });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${ao ? 'attribute float ao;' : ''}varying float vAo;varying vec3 vP;varying vec3 vN0;${NOISE}\n${vhead}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvAo=${ao ? 'ao' : '1.'};vP=position;vN0=normal;\n${vbody}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vAo;varying vec3 vP;varying vec3 vN0;${NOISE}\n${fhead}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${fcolor}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${fnormal}`)
      .replace('#include <opaque_fragment>', `
        vec3 aoT=${sss ? 'mix(vec3(.62,.30,.21),vec3(1.),vAo)' : 'vec3(vAo)'};
        outgoingLight*=mix(vec3(1.),aoT*${sss ? 'vec3(1.)' : 'vec3(vAo*.35+.65)'},.9);
        ${sss ? `float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),2.6);
        outgoingLight+=diffuseColor.rgb*vec3(1.,.40,.26)*(fr*.30+.05)*${sss.toFixed(2)}*vAo;` : `float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);outgoingLight+=diffuseColor.rgb*fr*.22*vAo;`}
        ${fend}
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => vhead + vbody + fhead + fcolor + fnormal + fend + sss + ao;
  return m;
}
export const SKIN = '#f0b896';
const HAIR = '#38231b';

export async function loadAuni(base) {
  const man = await (await fetch(base + 'auni.json')).json(), buf = await (await fetch(base + 'auni.bin')).arrayBuffer();
  const geo = n => {
    const g = new THREE.BufferGeometry(), e = man[n];
    for (const k in e) {
      const [off, len, sz] = e[k];
      if (k === 'index') g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, off, len).slice(), 1));
      else g.setAttribute({ si: 'skinIndex', sw: 'skinWeight' }[k] || k, new THREE.BufferAttribute(k === 'si' ? new Uint16Array(new Float32Array(buf, off, len)) : new Float32Array(buf, off, len).slice(), sz));
    }
    return g;
  };
  return new Auni(geo);
}

class Auni {
  constructor(geo) {
    const root = this.root = new THREE.Group(), body = this.body = new THREE.Group(); root.add(body);
    // ---- uniforms that drive the face
    const U = this.U = { mW: { value: .2 }, mO: { value: 0 }, mS: { value: .6 }, mP: { value: 0 }, sm: { value: .5 }, blink: { value: 0 }, sway: { value: new THREE.Vector3() }, tm: { value: 0 } };
    const mouth = `uniform float mW,mO,mS,mP,sm;
      // signed distance-ish to the lip opening, in rest-pose head space
      vec3 mouthD(vec2 p){ float x=p.x/mW, a=abs(x), k=1.-x*x; float c=-.462+mS*.115*(x*x-.30);
        float up=c+mO*.040*pow(max(k,0.),.5)-.010*exp(-x*x*22.)*(1.-mO*.5), lo=c-mO*.185*pow(max(k,0.),.50);
        float din=min(up-p.y,p.y-lo); return vec3(a<1.?din:-1.,up,lo); }`;
    const add = (g, m, p = body, sh = true) => { const o = new THREE.Mesh(g, m); o.castShadow = sh; o.receiveShadow = true; o.frustumCulled = false; p.add(o); return o; };

    // ---- head
    const head = this.head = new THREE.Group(); this.neckPivot = new THREE.Group(); this.neckPivot.position.set(0, -.72, -.08); body.add(this.neckPivot); head.position.set(0, .47, .08); this.neckPivot.add(head);
    const skinMat = extra => mat({ color: SKIN, rough: .52, sss: 1, env: .75, ...extra });
    const faceDeform = `
      { float jaw=smoothstep(-.44,-.62,position.y)*smoothstep(.0,.35,position.z); transformed.y-=jaw*mO*.075; transformed.z-=jaw*mO*.02;
        vec3 ck=vec3(abs(position.x),position.y,position.z)-vec3(.43,-.36,.62); float c=exp(-dot(ck,ck)*9.); transformed+=c*sm*vec3(sign(position.x)*.028,.045,.03);
        float inM=smoothstep(.55,.8,position.z)*exp(-pow((position.y+.47)/.13,2.))*exp(-pow(position.x/.27,2.)); transformed.z+=inM*mP*.05; }`;
    this.headMesh = add(geo('head'), skinMat({
      uniforms: U, vhead: 'uniform float mW,mO,mS,mP,sm;', vbody: faceDeform, fhead: mouth,
      fcolor: `
        float face=smoothstep(.35,.7,vP.z); vec3 md=mouthD(vP.xy); if(face>.5&&md.x>0.&&mO>.02) discard;
        float ax=abs(vP.x);
        float bl=exp(-(pow((ax-.47)/.19,2.)+pow((vP.y+.29)/.14,2.)))*face; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.93,.36,.28),bl*.30);
        float nz=exp(-(pow(vP.x/.13,2.)+pow((vP.y+.19)/.09,2.)))*face; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.27,.17),nz*.20);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.33,.2),smoothstep(.84,.95,ax)*.3);
        // lips: soft rose, full lower lip
        float lx=clamp(abs(vP.x)/(mW*1.04),0.,1.); float th=pow(1.-lx*lx,.55);
        float ul=(vP.y-md.y)/(.040*th+.004), ll=(md.z-vP.y)/(.052*th+.004); float lip=face*step(lx,.999)*( (vP.y>md.y?smoothstep(1.15,.75,ul):(vP.y<md.z?smoothstep(1.15,.72,ll):1.)));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.27,.23),lip*.72);
        float seam=face*exp(-abs(vP.y-md.y)/.006)*step(lx,.995)*(1.-smoothstep(0.,.1,mO)); diffuseColor.rgb*=1.-.62*seam;
        float cn=exp(-(pow((abs(vP.x)-mW*1.05)/.022,2.)+pow((vP.y+.462-mS*.080)/.024,2.)))*face; diffuseColor.rgb*=1.-.32*cn;
        // brow ridge softness under eyebrows handled by geometry`,
      fnormal: `{ // rounded lips via analytic bump
        float hL=lip*.5+.5*lip*(vP.y>md.y?sin(clamp(ul,0.,1.)*3.14):sin(clamp(ll,0.,1.)*3.14)); vec3 dp=vec3(dFdx(hL),dFdy(hL),0.);
        vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition); vec3 r1=cross(sy,normal),r2=cross(normal,sx); float dt=dot(sx,r1); normal=normalize(abs(dt)*normal-.018*sign(dt)*(dp.x*r1+dp.y*r2)); }
        roughnessFactor=mix(roughnessFactor,.30,lip);`,
    }), head);
    // mouth interior
    this.inner = add(this.headMesh.geometry, new THREE.MeshBasicMaterial({ color: '#4a100f', side: THREE.BackSide }), head, false); this.inner.receiveShadow = false;
    const cav = add(new THREE.SphereGeometry(1, 32, 20), new THREE.MeshBasicMaterial({ color: '#4a100f', side: THREE.BackSide }), head, false); cav.position.set(0, -.52, .60); cav.scale.set(.34, .27, .25);
    const teethG = new THREE.CapsuleGeometry(.045, .20, 6, 16); teethG.rotateZ(Math.PI / 2);
    { const p = teethG.attributes.position; for (let i = 0; i < p.count; i++) { const x2 = p.getX(i) ** 2; p.setZ(i, p.getZ(i) * .6 - 1.5 * x2); p.setY(i, p.getY(i) + 1.6 * x2); } teethG.computeVertexNormals(); }
    this.teeth = add(teethG, new THREE.MeshStandardMaterial({ color: '#fffaf2', roughness: .3, emissive: '#fff4e6', emissiveIntensity: .25 }), head, false); this.teeth.position.set(0, -.425, .80);
    this.tongue = add(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshStandardMaterial({ color: '#d9606a', roughness: .4, emissive: '#7a1f28', emissiveIntensity: .5 }), head, false); this.tongue.scale.set(.15, .06, .12); this.tongue.position.set(0, -.62, .66);

    { const p = this.headMesh.geometry.attributes.position; this.surfZ = (x, y) => { let b = 9, z = 0; for (let i = 0; i < p.count; i++) { if (p.getZ(i) < .2) continue; const d = (p.getX(i) - x) ** 2 + (p.getY(i) - y) ** 2; if (d < b) { b = d; z = p.getZ(i); } } return z; }; }
    // ---- eyes
    this.eyes = []; this.lids = []; this.lowLids = []; this.brows = [];
    const eyeMat = new THREE.ShaderMaterial({
      uniforms: { look: { value: new THREE.Vector2() }, blink: U.blink, dim: this.dim = { value: 1 }, spark: this.spark = { value: 0 } },
      vertexShader: `varying vec3 vP;varying vec3 vW;void main(){vP=normalize(position);vW=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 vP;varying vec3 vW;uniform vec2 look;uniform float dim,blink,spark;
        float h(float n){return fract(sin(n*127.1)*43758.5);}
        void main(){ vec3 d=normalize(vec3(sin(look.x),sin(look.y),1.)); vec3 r=normalize(cross(vec3(0,1,0),d)),u=cross(d,r); vec2 q=vec2(dot(vP,r),dot(vP,u)); float a=length(q); if(vP.z<0.)a=1.5;
          vec3 c=mix(vec3(.93,.90,.88),vec3(.80,.66,.62),smoothstep(.62,1.,abs(vP.x))*.7);
          float R=.71; float an=atan(q.y,q.x); float fib=.5+.5*sin(an*34.+3.*sin(an*9.)); float t=a/R;
          vec3 ir=mix(vec3(.022,.010,.007),vec3(.105,.045,.022),smoothstep(-.35,.95,-q.y/R)); ir*=.72+.45*fib*smoothstep(.45,.8,t); ir=mix(ir,vec3(.20,.09,.04),.5*exp(-pow((q.y+R*.62)/.15,2.)-pow(q.x/.30,2.)));
          ir=mix(vec3(.008,.005,.005),ir,smoothstep(.43,.52,t)); ir=mix(ir,vec3(.02,.008,.006),smoothstep(.80,1.,t));
          c=mix(ir,c,smoothstep(R-.018,R+.025,a));
          c*=1.-.62*smoothstep(.20,.86,vP.y+.04)-.12*smoothstep(-.5,-.9,vP.y);
          float hl=smoothstep(.150,.115,length((q-vec2(-.20,.23))*vec2(1.,.92))); float h2=smoothstep(.070,.045,length(q-vec2(.20,-.20))); float h3=smoothstep(.045,.028,length(q-vec2(-.02,.33)));
          c=mix(c,vec3(1.),hl); c=mix(c,vec3(1.,.95,.9),h2*.75); c=mix(c,vec3(1.),h3*.6);
          gl_FragColor=vec4(c*dim,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    this.look = eyeMat.uniforms.look;
    const R = .252, lidM = mat({ color: SKIN, rough: .5, sss: 1, ao: false, env: .75, side: THREE.DoubleSide, fcolor: 'diffuseColor.rgb*=.93;' }), lashM = new THREE.MeshStandardMaterial({ color: '#120b0a', roughness: .5 });
    for (const s of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(s * .350, -.045, .632); g.rotation.y = s * .20; g.scale.set(1.06, .98, .96); head.add(g);
      const e = add(new THREE.SphereGeometry(R, 48, 32), eyeMat, g, false); e.rotation.y = -s * .20;
      const lidG = new THREE.SphereGeometry(R * 1.055, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2); const lid = new THREE.Group(); g.add(lid); add(lidG, lidM, lid, false);
      // lash line: thick tapered rim + a few outer lashes, moving with the lid
      const pts = []; for (let i = 0; i <= 28; i++) { const a = Math.PI * (.03 + .94 * i / 28); pts.push(V(Math.cos(a) * R * 1.066, 0, Math.sin(a) * R * 1.066)); }
      add(taper(new THREE.CatmullRomCurve3(pts), 28, k => .004 + .008 * Math.sin(k * Math.PI) ** .6), lashM, lid, false);
      for (let i = 0; i < 6; i++) { const a = (s > 0 ? 0 : Math.PI) + s * (.50 + i * .17), b = V(Math.cos(a) * R * 1.07, 0, Math.sin(a) * R * 1.07), o = b.clone().normalize(); const L = .040 - i * .004; add(taper(new THREE.QuadraticBezierCurve3(b, b.clone().addScaledVector(o, L * .7).add(V(s * .01, -.004, 0)), b.clone().addScaledVector(o, L).add(V(s * .035, L * .55, 0))), 8, k => .0055 * (1 - k) + .001), lashM, lid, false); }
      const low = new THREE.Group(); g.add(low); const lo = add(lidG, lidM, low, false); lo.rotation.x = Math.PI;
      this.eyes.push(e); this.lids.push(lid); this.lowLids.push(low);
      const bp = []; for (let i = 0; i <= 10; i++) { const k = i / 10; const bx = s * (.17 + .39 * k), by = .285 + .055 * Math.sin(k * Math.PI * .85 + .1) - .05 * k * k; bp.push(V(bx, by, this.surfZ(bx, by) + .008)); }
      const brow = add(taper(new THREE.CatmullRomCurve3(bp), 24, k => .007 + .011 * Math.sin(Math.min(1, k * 1.25 + .12) * Math.PI * .72) * (1 - k * .55), .62), new THREE.MeshStandardMaterial({ color: '#7a523c', roughness: .95 }), head, false); this.brows.push(brow);
    }

    // ---- hair
    const swayV = `{ float sw=${'SW'}; transformed.x+=sw*(sway.x+.018*sin(tm*1.7+position.y*3.+position.z*2.)); transformed.z+=sw*(sway.z+.010*sin(tm*1.3+position.x*4.)); transformed.y+=sw*sway.y; }`;
    add(geo('haircap'), mat({ color: '#2a1812', rough: .9, env: .1, fend: 'outgoingLight-=totalSpecular*.8;' }), head);
    this.hair = add(geo('hair'), mat({
      color: HAIR, rough: .48, env: .55, side: THREE.DoubleSide, uniforms: U,
      vhead: 'attribute vec3 uvs;attribute float sway_;varying vec3 vU;uniform vec3 sway;uniform float tm;'.replace('float sway_', 'float swayA'), vbody: 'vU=uvs;' + swayV.replace('SW', 'swayA'),
      fhead: 'varying vec3 vU;',
      fcolor: `float st=vn(vec3(vU.x*16.,vU.y*2.,vU.z*90.)),s2=vn(vec3(vU.x*34.,vU.y*2.,vU.z*50.)); float str=.6*st+.4*s2; diffuseColor.rgb*=.75+.55*str; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.155,.075,.042),smoothstep(.35,1.,vU.y)*.55*str+.05);`,
      fnormal: `{vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);vec3 r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1);normal=normalize(abs(dt)*normal-.004*sign(dt)*(dFdx(str)*r1+dFdy(str)*r2));}`,
      fend: `{ outgoingLight-=totalSpecular*.72; // soft anisotropic hair sheen band
        vec3 vv=normalize(vViewPosition); float b=pow(saturate(dot(normal,normalize(vv+vec3(-.15,.75,.35)))),14.); outgoingLight+=vec3(.42,.30,.24)*b*(.35+.6*str)*.16*vAo; }`,
    }), head);
    this.hair.geometry.setAttribute('swayA', this.hair.geometry.attributes.sway);
    head.add(this.flower = flower()); this.flower.position.set(-1.00, .42, .42); this.flower.scale.setScalar(1.02); this.flower.lookAt(V(-2.3, .85, 2.6));

    // ---- torso (spine, shoulder L, shoulder R skinning)
    const bone = (p, x, y, z) => { const b = new THREE.Bone(); b.position.set(x, y, z); p.add(b); return b; };
    const chest = this.chest = bone(body, 0, 0, 0), sl = bone(chest, .44, -1.42, -.03), sr = bone(chest, -.44, -1.42, -.03); this.sh = [sl, sr];
    body.updateMatrixWorld(true);
    const skin = (g, m, bones, w) => {
      if (w) { const a = g.attributes.w, n = a.count, I = new Uint16Array(n * 4), W = new Float32Array(n * 4); for (let i = 0; i < n; i++) for (let k = 0; k < a.itemSize; k++) { I[i * 4 + k] = k; W[i * 4 + k] = a.array[i * a.itemSize + k]; } g.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); }
      const o = new THREE.SkinnedMesh(g, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; body.add(o); o.bind(new THREE.Skeleton(bones), new THREE.Matrix4()); return o;
    };
    const cloth = `float wv=vn(vP*vec3(150.,150.,150.)),w2=vn(vP*vec3(60.,190.,60.)); diffuseColor.rgb*=.93+.13*mix(wv,w2,.5);`;
    const bump = `{float hh=vn(vP*130.);vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);vec3 r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1);normal=normalize(abs(dt)*normal-.0016*sign(dt)*(dFdx(hh)*r1+dFdy(hh)*r2));}`;
    const shirtM = mat({ color: '#f8e0cb', rough: .92, env: .7, fcolor: cloth + `
      if(vP.z>0.){ vec2 e=(vP.xy-vec2(.27,-1.80))/.085; float r=length(e),an=atan(e.y,e.x); float pet=.62+.38*abs(cos(an*2.5+.8)); float th2=.88+.12*sin((e.x+e.y)*26.);
        float stem=smoothstep(.10,.05,abs(e.x-.10*sin(e.y*2.)))*step(-2.1,e.y)*step(e.y,-.6); vec2 lf=(e-vec2(.32,-1.45))*mat2(.8,.6,-.6,.8); stem=max(stem,smoothstep(1.,.8,length(lf/vec2(.36,.15))));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.33,.50,.20)*th2,stem); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.90,.40,.44)*th2,smoothstep(pet+.05,pet-.03,r)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.72,.68)*th2,smoothstep(pet-.12,pet-.22,r)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95,.66,.14)*th2,smoothstep(.30,.24,r)); }`, fnormal: bump });
    skin(geo('shirt'), shirtM, [chest, sl, sr], true); skin(geo('collar'), mat({ color: '#f8e8dc', rough: .9, env: .7, fcolor: cloth, fnormal: bump }), [chest, sl, sr], true);
    this.neck = add(geo('neck'), skinMat({}), body);
    // ---- arms
    this.arms = [1, -1].map((s, i) => {
      const g = geo('arm'); if (s < 0) { const p = g.attributes.position, n = g.attributes.normal; for (let j = 0; j < p.count; j++) { p.setX(j, -p.getX(j)); n.setX(j, -n.getX(j)); } const ix = g.index.array; for (let j = 0; j < ix.length; j += 3) { const t = ix[j]; ix[j] = ix[j + 1]; ix[j + 1] = t; } }
      const up = bone(body, 0, 0, 0), fo = bone(up, s * .55, 0, 0), ha = bone(fo, s * .45, 0, 0), bones = [up, fo, ha], fing = [];
      const F = [[[1.10, .12, .01], [1.24, .235, .03]], ...[[.128, .27], [.044, .30], [-.042, .275], [-.124, .225]].map(([y, l]) => [[1.33, y, 0], [1.33 + l * .5, y * 1.12, 0]])];
      for (const [a, b] of F) { const k = bone(ha, s * (a[0] - 1), a[1], a[2]), j = bone(k, s * (b[0] - a[0]), b[1] - a[1], b[2] - a[2]); bones.push(k, j); fing.push([k, j]); }
      body.updateMatrixWorld(true);
      const m = skin(g, skinMat({ fcolor: `{float kn=exp(-pow((abs(vP.x)-1.33)/.05,2.))+exp(-pow((abs(vP.x)-.6)/.12,2.))*step(vP.z,0.)+smoothstep(1.5,1.62,abs(vP.x)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.82,.33,.2),clamp(kn,0.,1.)*.16); float palm=smoothstep(.02,.05,vP.z)*smoothstep(1.02,1.12,abs(vP.x)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.90,.52,.37),palm*.45);}` }), bones);
      ha.scale.setScalar(1.22); return { s, up, fo, ha, fing, m };
    });
    // ---- legs
    const hips = this.hips = bone(body, 0, 0, 0), hl = bone(hips, .29, -2.76, 0), hr = bone(hips, -.29, -2.76, 0); body.updateMatrixWorld(true);
    skin(geo('shorts'), mat({ color: '#b98d74', rough: .9, env: .6, fcolor: cloth }), [hips, hl, hr], true);
    this.legs = [hl, hr].map(h => {
      const kn = bone(h, 0, -.62, 0); const save = [h.position.clone()]; const grp = [];
      for (const [n, m] of [['leg', skinMat({})], ['sock', mat({ color: '#fffaf2', rough: .95 })], ['shoe', mat({ color: '#f6a9b4', rough: .55 })], ['sole', mat({ color: '#fffdf8', rough: .7 })]]) {
        const g = geo(n), a = g.attributes.w; const up = new Float32Array(a.count * 4), I = new Uint16Array(a.count * 4); for (let i = 0; i < a.count; i++) { const lower = n === 'leg' ? a.array[i * 2 + 1] : 1; up[i * 4] = 1 - lower; up[i * 4 + 1] = lower; I[i * 4 + 1] = 1; } g.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(up, 4)); g.translate(h.position.x, h.position.y, h.position.z);
        body.updateMatrixWorld(true); const o = new THREE.SkinnedMesh(g, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; body.add(o); o.bind(new THREE.Skeleton([h, kn]), new THREE.Matrix4()); grp.push(o);
      }
      return { h, kn, base: h.position.clone() };
    });
  }

  /** Two-bone IK in body space. t: wrist target, f: finger direction, n: palm normal, pole: elbow hint */
  arm(i, t, f, n, pole) {
    const A = this.arms[i], s = A.s, S = V(s * .44, -1.42, -.03).applyQuaternion(this.chest.quaternion), a = .55, b = .45;
    const d = t.clone().sub(S); let L = clamp(d.length(), .2, a + b - .004); d.normalize();
    const ca = (a * a + L * L - b * b) / (2 * a * L), p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    const u = d.clone().multiplyScalar(ca).addScaledVector(p, Math.sqrt(Math.max(0, 1 - ca * ca))).normalize(), E = S.clone().addScaledVector(u, a), W = S.clone().addScaledVector(d, L), fo = W.clone().sub(E).normalize();
    const basis = (x, z) => { const X = x.clone().multiplyScalar(s), Z = z.clone().addScaledVector(x, -z.dot(x)).normalize(), Y = Z.clone().cross(X); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); };
    const hq = basis(f.clone().normalize(), n);
    // forearm roll: carry the hand's palm normal back along the forearm; upper arm gets a third of it
    const fr = Q().setFromUnitVectors(f.clone().normalize(), fo), nf = n.clone().applyQuaternion(fr);
    const fq = basis(fo, nf), ur = Q().setFromUnitVectors(fo, u), uq = basis(u, nf.clone().applyQuaternion(ur));
    A.up.position.copy(S); A.up.quaternion.copy(uq); A.fo.quaternion.copy(uq.clone().invert().multiply(fq)); A.ha.quaternion.copy(fq.clone().invert().multiply(hq));
    // sleeve follows the upper arm direction
    const rest = V(s * Math.SQRT1_2, -Math.SQRT1_2, 0); this.sh[i].quaternion.copy(this.chest.quaternion.clone().invert().multiply(Q().setFromUnitVectors(rest, u)));
  }
  /** curls: [thumb,index,middle,ring,little] 0 open … 1 closed */
  fingers(i, c) {
    const A = this.arms[i], s = A.s;
    A.fing.forEach(([k, j], q) => { const x = c[q]; if (q === 0) { k.rotation.set(0, -s * x * .75, -s * x * 1.05); j.rotation.set(0, -s * x * .7, -s * x * .75); } else { k.rotation.set(0, -s * x * 1.5, s * (1 - x) * (2.45 - q) * .135); j.rotation.set(0, -s * x * 1.85, 0); } });
  }
  face({ blink = 0, open = 0, wide = .2, smile = .6, pucker = 0, lookX = 0, lookY = 0, brow = 0, squint = 0, t = 0 }) {
    const U = this.U; U.mW.value = wide; U.mO.value = open; U.mS.value = smile; U.mP.value = pucker; U.sm.value = clamp(smile * .8 + squint * .5, 0, 1.2); U.tm.value = t; this.look.value.set(lookX, lookY);
    this.teeth.visible = this.tongue.visible = open > .05; this.teeth.position.y = -.462 - smile * .0345 + open * .040 - .010 * (1 - open * .5) + .045 - Math.min(.048, open * .075); // a thin strip under the upper lip this.teeth.scale.x = clamp(wide / .22, .5, 1.15); this.tongue.position.y = -.60 - open * .075;
    for (const i of [0, 1]) { this.lids[i].rotation.x = -.65 + lookY * -.25 + blink * 1.05 + squint * .08; this.lids[i].rotation.z = (i ? -1 : 1) * .07 * (1 - blink); this.lowLids[i].rotation.x = .80 - blink * .28 - squint * .22; this.brows[i].position.y = brow * .055 - blink * .012; this.brows[i].rotation.z = 0; }
  }
}

export function taper(curve, seg, rf, flat = 1) {
  const g = new THREE.TubeGeometry(curve, seg, 1, 8, false), p = g.attributes.position, c = V();
  for (let i = 0; i <= seg; i++) { curve.getPointAt(i / seg, c); const r = rf(i / seg); for (let j = 0; j <= 8; j++) { const k = i * 9 + j; p.setXYZ(k, c.x + (p.getX(k) - c.x) * r, c.y + (p.getY(k) - c.y) * r, c.z + (p.getZ(k) - c.z) * r * flat); } }
  return g;
}

/** yellow allamanda bloom, five overlapping petals around a deep golden throat */
export function flower(col = '#fbc916', mid = '#d98a08', n = 5) {
  const g = new THREE.Group(), pos = [], idx = [], col2 = [], a = new THREE.Color(col), b = new THREE.Color(mid), W = 12, H = 14;
  for (let k = 0; k < n; k++) {
    const an = k / n * Math.PI * 2 + .3, o = pos.length / 3;
    for (let i = 0; i <= H; i++) for (let j = 0; j <= W; j++) {
      const v = i / H, u = j / W * 2 - 1, w = (.05 + .165 * Math.sin(Math.min(1, v) * Math.PI * .72)) * (v > .72 ? Math.sqrt(Math.max(0, 1 - ((v - .72) / .285) ** 2)) : 1);
      const r = v * .44, x = u * w + .03 * Math.sin(v * 3.1), z = -.10 + .16 * smooth(0, .42, v) - .07 * smooth(.5, 1, v) + .035 * u * u * v + .022 * u + .008 * Math.sin(v * 8 + u * 3 + k * 2);
      pos.push(r * Math.cos(an) - x * Math.sin(an), r * Math.sin(an) + x * Math.cos(an), z); const c = b.clone().lerp(a, smooth(.05, .38, v)); col2.push(c.r, c.g, c.b);
      if (i < H && j < W) { const q = o + i * (W + 1) + j; idx.push(q, q + W + 1, q + 1, q + 1, q + W + 1, q + W + 2); }
    }
  }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(col2, 3)); G.setIndex(idx); G.computeVertexNormals();
  const m = new THREE.Mesh(G, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, side: THREE.DoubleSide, emissive: col, emissiveIntensity: .04 })); m.castShadow = m.receiveShadow = true; g.add(m);
  const c = new THREE.Mesh(new THREE.SphereGeometry(.045, 16, 12), new THREE.MeshStandardMaterial({ color: mid, roughness: .6 })); c.position.z = -.05; g.add(c); return g;
}
