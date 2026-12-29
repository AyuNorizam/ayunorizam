// Renderer, studio lighting and film-style post (depth of field, bloom, scene-blend, grade)
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
export class Stage {
  constructor(canvas, W, H, { shadow = 2048, samples = 4 } = {}) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    r.setPixelRatio(1); r.setSize(W, H, false); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping;
    this.W = W; this.H = H; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(30, W / H, .3, 120);
    const pm = new THREE.PMREMGenerator(r); this.scene.environment = pm.fromScene(new RoomEnvironment(), .06).texture;
    const s = this.scene; this.key = new THREE.DirectionalLight('#fff', 2.6); this.key.castShadow = true; const sh = this.key.shadow; sh.mapSize.set(shadow, shadow); sh.radius = 5; sh.bias = -.0006; sh.normalBias = .022; Object.assign(sh.camera, { left: -4.6, right: 4.6, top: 4.6, bottom: -3.2, near: 1, far: 26 });
    this.fill = new THREE.DirectionalLight('#fff', .5); this.rim = new THREE.DirectionalLight('#fff', 1.6); this.hemi = new THREE.HemisphereLight('#fff', '#fff', .8); s.add(this.key, this.key.target, this.fill, this.rim, this.hemi);
    const rt = () => { const t = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples }); t.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); return t; };
    this.A = rt(); this.B = rt(); const small = () => new THREE.WebGLRenderTarget(W >> 2, H >> 2, { type: THREE.HalfFloatType }); this.b1 = small(); this.b2 = small(); this.c1 = small(); this.c2 = small();
    const vs = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}'; this.qs = new THREE.Scene(); this.qc = new THREE.Camera(); this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.qs.add(this.q);
    const sm = (f, un) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: 'varying vec2 u;' + f, uniforms: un, depthTest: false, depthWrite: false });
    this.bright = sm('uniform sampler2D t;uniform float th;void main(){vec3 c=texture2D(t,u).rgb;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(min(c,vec3(6.))*smoothstep(th,th+.7,l),1.);}', { t: { value: null }, th: { value: 1.05 } });
    this.blur = sm('uniform sampler2D t;uniform vec2 d;void main(){vec3 s=vec3(0.);float w=0.;for(int i=-8;i<=8;i++){float g=exp(-float(i*i)/26.);s+=texture2D(t,u+d*float(i)).rgb*g;w+=g;}gl_FragColor=vec4(s/w,1.);}', { t: { value: null }, d: { value: new THREE.Vector2() } });
    const scene = `
      float lin(float z){float n=.3,f=120.;return n*f/(f-z*(f-n));}
      float coc(float z){return clamp((abs(z-focus)-range)/(z>focus?14.:5.),0.,1.)*ap;}
      vec3 dof(sampler2D t,sampler2D dt,vec2 p){ float z=lin(texture2D(dt,p).r); float c0=coc(z); vec3 s=texture2D(t,p).rgb; if(c0<.0006) return s; float w=1.; float a=ign*6.283;
        for(int i=1;i<=18;i++){ float r=sqrt(float(i)/18.); a+=2.39996; vec2 o=vec2(cos(a),sin(a)*asp)*r*c0; float zz=lin(texture2D(dt,p+o).r); float cc=coc(zz); float k=smoothstep(r*c0*.55,r*c0,cc)+.0001; if(zz>z) k=max(k,step(c0*.5,cc)); vec3 q=min(texture2D(t,p+o).rgb,vec3(3.)); k*=1.+dot(q,vec3(.3))*.5; s+=q*k; w+=k; } return s/w; }`;
    this.comp = sm(`uniform sampler2D a,b,da,db,bl;uniform float mixv,focus,range,ap,asp,tm,bloom,fade;uniform vec2 ctr,res;uniform vec3 tint;float ign;
      ${scene}
      float hh(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      vec3 agx(vec3 c){ c=max(c,0.); const float a=.5; return mix(c,a+(1.-a)*(1.-exp(-(c-a)/(1.-a))),step(a,c)); }
      void main(){ ign=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); vec3 c; float glow=0.; vec2 q=(u-ctr)*vec2(1./asp,1.);
        if(mixv<=0.) c=dof(a,da,u); else if(mixv>=1.) c=dof(b,db,u); else { float an=atan(q.y,q.x); float R=mixv*1.25-.05; float r=length(q)+smoothstep(.05,.45,R)*(.022*sin(an*7.+tm*3.)+.014*sin(an*13.-tm*4.)); float m=smoothstep(R+.02,R-.05,r); c=m<=0.?dof(a,da,u):(m>=1.?dof(b,db,u):mix(texture2D(a,u).rgb,texture2D(b,u).rgb,m)); glow=exp(-pow((r-R)/.035,2.)); vec2 g=floor(gl_FragCoord.xy/ (res.y/90.)); vec2 f=fract(gl_FragCoord.xy/(res.y/90.))-.5; float st=step(.80,hh(g))*exp(-dot(f,f)*28.)*exp(-pow((r-R)/.10,2.))*(.5+.5*sin(tm*18.+hh(g+3.)*6.28)); glow=(glow*.5+st*2.)*smoothstep(.12,.5,R); }
        c+=texture2D(bl,u).rgb*bloom; c=mix(c,vec3(1.6,1.45,1.25),clamp(glow,0.,1.)*.8); c*=tint*1.03; c=agx(c)/.945; 
        float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.10); vec2 vq=(u-.5); c*=1.-dot(vq,vq)*.30; c=mix(vec3(1.,.95,.9),c,fade);
        c=clamp(c,0.,1.); c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); c+=(hh(gl_FragCoord.xy+tm)-.5)/255.; gl_FragColor=vec4(c,1.);}`,
      { a: { value: null }, b: { value: null }, da: { value: null }, db: { value: null }, bl: { value: null }, mixv: { value: 0 }, focus: { value: 9 }, range: { value: 1.6 }, ap: { value: .012 }, asp: { value: W / H }, tm: { value: 0 }, bloom: { value: .5 }, fade: { value: 1 }, ctr: { value: new THREE.Vector2(.5, .45) }, res: { value: new THREE.Vector2(W, H) }, tint: { value: new THREE.Color(1, 1, 1) } });
  }
  light(L) {
    this.key.position.set(...L.keyPos).add(this.key.target.position); this.key.color.set(L.key[0]); this.key.intensity = L.key[1]; this.fill.position.set(...(L.fillPos || [-6, 2, 8])); this.fill.color.set(L.fill[0]); this.fill.intensity = L.fill[1];
    this.rim.position.set(...(L.rimPos || [-4, 6, -7])); this.rim.color.set(L.rim[0]); this.rim.intensity = L.rim[1]; this.hemi.color.set(L.hemi[0]); this.hemi.groundColor.set(L.hemi[1]); this.hemi.intensity = L.hemi[2]; this.scene.environmentIntensity = L.env ?? .35;
    this.scene.fog = L.fog ? new THREE.Fog(...L.fog) : null; this.scene.background = null; this.r.setClearColor(L.clear || '#fff', 1);
  }
  pass(m, target) { this.q.material = m; this.r.setRenderTarget(target); this.r.render(this.qs, this.qc); }
  /** draw(which) must configure visibility + lights for the scene that is about to be rendered */
  frame({ draw, mix = 0, focus = 9, range = 1.6, ap = .012, t = 0, bloom = .45, fade = 1, ctr = [.5, .45], th = 1.05 }) {
    const r = this.r, C = this.comp.uniforms;
    if (mix < 1) { draw(0); r.setRenderTarget(this.A); r.clear(); r.render(this.scene, this.cam); }
    if (mix > 0) { draw(1); r.setRenderTarget(this.B); r.clear(); r.render(this.scene, this.cam); }
    const m = mix > .5 ? this.B : this.A; this.bright.uniforms.t.value = m.texture; this.bright.uniforms.th.value = th; this.pass(this.bright, this.b1);
    for (const k of [1, 2.2]) { this.blur.uniforms.t.value = this.b1.texture; this.blur.uniforms.d.value.set(k * 4 / this.W, 0); this.pass(this.blur, this.b2); this.blur.uniforms.t.value = this.b2.texture; this.blur.uniforms.d.value.set(0, k * 4 / this.H); this.pass(this.blur, this.b1); }
    C.a.value = this.A.texture; C.b.value = this.B.texture; C.da.value = this.A.depthTexture; C.db.value = this.B.depthTexture; C.bl.value = this.b1.texture; C.mixv.value = mix; C.focus.value = focus; C.range.value = range; C.ap.value = ap; C.tm.value = t; C.bloom.value = bloom; C.fade.value = fade; C.ctr.value.set(...ctr);
    this.pass(this.comp, null);
  }
}
