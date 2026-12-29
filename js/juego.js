// ─────────────────────────────────────────────────────────────
//  UMBRAL: puzzles con portales para A-Frame / WebXR
//
//  Cómo se ven los portales: en vez de renderizar a texturas, se dibuja
//  una copia del mundo entero, transformada, recortada con el stencil a
//  la forma del portal. Todo pasa en el mismo render, así que cada ojo
//  del visor obtiene su perspectiva exacta y a resolución completa.
// ─────────────────────────────────────────────────────────────
{
const T = AFRAME.THREE, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const ANCHO = 0.75, ALTO = 1.15;              // semiejes del portal
const COLOR = [new T.Color('#ff2f7d'), new T.Color('#ffd21f')];
const VEL = 3.2, SALTO = 4.3, GRAV = 9.8, VMAX = 18, RADIO = 0.22, CUBO = 0.27;
const MEDIA_VUELTA = new T.Matrix4().makeRotationY(Math.PI);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
for (const c of COLOR) c.convertLinearToSRGB(); // el shader escribe sRGB directo

// ═════ Sonido (sintetizado, sin archivos) ═════
let ac;
const son = (f0, f1, dur, tipo = 'sine', vol = 0.12, demora = 0) => {
  if (!ac) return;
  const t = ac.currentTime + demora, o = ac.createOscillator(), g = ac.createGain();
  o.type = tipo; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur);
};
const activarSonido = () => {
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch (e) { /* sin audio */ }
};
const S = {
  portal: i => { son(i ? 330 : 220, i ? 990 : 660, 0.22, 'triangle'); son(90, 50, 0.25); },
  falla: () => son(160, 70, 0.16, 'square', 0.05),
  cruce: () => { son(520, 130, 0.3); son(780, 200, 0.22, 'sine', 0.05); },
  boton: si => son(si ? 300 : 420, si ? 600 : 210, 0.16, 'triangle'),
  agarra: () => son(240, 380, 0.09, 'triangle', 0.07),
  meta: () => [392, 494, 587, 784].forEach((f, i) => son(f, f, 0.5, 'triangle', 0.09, i * 0.1))
};

// ═════ Materiales ═════
const G = {
  uTime: { value: 0 },
  uPInv: { value: [new T.Matrix4(), new T.Matrix4()] }, // mundo → local de cada portal
  uPPos: { value: [V(), V()] }, uPCol: { value: COLOR.map(c => V(c.r, c.g, c.b)) },
  uPEsc: { value: [0, 0] },   // apertura 0..1
  uHueco: { value: 0 },       // 1 si los dos portales están conectados
  uMeta: { value: V() }, uMetaLuz: { value: 0 }
};
const VERT = `
attribute vec2 aUv, aTam; attribute vec3 aCol; attribute float aTipo;
uniform mat4 uSrc;
varying vec3 vS, vN, vCol; varying vec2 vUv2, vTam; varying float vTipo, vDist;
void main(){
  vS=(uSrc*vec4(position,1.)).xyz; vN=mat3(uSrc)*normal;
  vCol=aCol; vUv2=aUv; vTam=aTam; vTipo=aTipo;
  vec4 mv=modelViewMatrix*vec4(position,1.); vDist=length(mv.xyz);
  gl_Position=projectionMatrix*mv;
}`;
const FRAG = `
precision highp float;
uniform vec4 uClip; uniform float uTime,uHueco,uMetaLuz,uBrillo; uniform mat4 uPInv[2];
uniform vec3 uPPos[2],uPCol[2],uMeta,uTinte; uniform float uPEsc[2];
varying vec3 vS,vN,vCol; varying vec2 vUv2,vTam; varying float vTipo,vDist;
#ifdef CARTEL
uniform sampler2D uMapa;
#endif
float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
void main(){
  if(dot(vS,uClip.xyz)+uClip.w<0.) discard;
  #ifdef ESTATICO
  if(uHueco>.5) for(int i=0;i<2;i++){
    vec3 l=(uPInv[i]*vec4(vS,1.)).xyz; vec2 e=l.xy/vec2(${ANCHO},${ALTO})/max(uPEsc[i],.01);
    if(abs(l.z)<.02&&dot(e,e)<1.) discard;
  }
  #endif
  #ifdef CARTEL
  vec3 c=texture2D(uMapa,vUv2).rgb;
  #else
  vec3 n=normalize(vN), c=vCol;
  if(vTipo>1.5){ c=mix(vCol,uTinte,step(2.5,vTipo))*(vTipo>2.5?uBrillo:1.); }
  else{
    vec2 b=min(vUv2,vTam-vUv2); float borde=min(b.x,b.y);
    if(vTipo<.5){
      vec2 q=vUv2/vec2(1.,1.25), f=abs(fract(q)-.5), id=floor(q);
      c*=.94+.08*h(id+floor(vTam+.5));
      c*=1.-.24*smoothstep(.482,.492,max(f.x,f.y));
    } else {
      float r=abs(fract(vUv2.y*2.)-.5);
      c*=.88+.2*smoothstep(.1,.45,r); c*=.93+.1*h(floor(vUv2/vec2(2.,.5)));
    }
    c*=mix(.66,1.,smoothstep(0.,.75,borde));
    float sol=max(dot(n,normalize(vec3(.35,.8,.45))),0.);
    vec3 luz=mix(vec3(.50,.60,.70),vec3(.74,.80,.82),n.y*.5+.5)+vec3(.50,.36,.22)*sol;
    for(int i=0;i<2;i++){ vec3 d=uPPos[i]-vS; float a=dot(d,d);
      luz+=uPCol[i]*uPEsc[i]*.55*(.4+.6*max(dot(n,d/sqrt(a+.01)),0.))/(1.+a*1.4); }
    vec3 d=uMeta-vS; float a=dot(d,d);
    luz+=vec3(.55,1.,.86)*uMetaLuz*.9/(1.+a*.5);
    c*=luz;
  }
  #endif
  float prof=smoothstep(-1.,-13.,vS.y);
  c=mix(c,vec3(.93,.76,.62),max(prof*.9,1.-exp(-vDist*.009)));
  gl_FragColor=vec4(c,1.);
}`;
const VCIELO = `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const FCIELO = `precision highp float; varying vec3 vP;
void main(){ vec3 d=normalize(vP); float y=d.y;
  vec3 c=mix(vec3(.98,.80,.62),vec3(.44,.68,.72),smoothstep(-.02,.32,y));
  c=mix(c,vec3(.09,.29,.38),smoothstep(.25,.95,y)); c=mix(c,vec3(.93,.76,.62),smoothstep(.02,-.2,y));
  float s=dot(d,normalize(vec3(.3,.22,-.93)));
  c+=vec3(1.,.72,.42)*(smoothstep(.9985,.999,s)*.8+pow(max(s,0.),40.)*.35);
  float nube=sin(d.x*9.+sin(d.z*7.)*1.6+y*40.)*.5+.5;
  c=mix(c,vec3(1.,.90,.78),nube*.28*smoothstep(.04,.12,y)*smoothstep(.42,.2,y));
  gl_FragColor=vec4(c,1.); }`;
const VDISCO = `varying vec2 vQ; varying vec3 vS; uniform mat4 uSrc; void main(){ vQ=position.xy/vec2(${ANCHO},${ALTO}); vS=(uSrc*vec4(position,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const FDISCO = `precision highp float; varying vec2 vQ; uniform float uTime; uniform vec3 uTinte;
void main(){ float r=length(vQ),a=atan(vQ.y,vQ.x);
  float w=.5+.5*sin(a*3.+r*9.-uTime*2.4+sin(r*14.+uTime)*.8);
  gl_FragColor=vec4(mix(uTinte*.16+vec3(.02,.05,.08),uTinte,w*.35+pow(r,5.)*.6),1.); }`;
const VPLANO = `void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  #ifdef LEJOS
  gl_Position.z=gl_Position.w*.999999;
  #endif
}`;
const FPLANO = `void main(){ gl_FragColor=vec4(0.); }`;

// Pasadas: 0 = mundo real; 1..4 = lo que se ve dentro de cada portal (2 niveles)
const PASADAS = [{ orden: 0, clip: { value: new T.Vector4(0, 0, 0, 1) }, grupo: new T.Group() }];
for (const p of [0, 1]) for (const n of [1, 2]) {
  const g = new T.Group(); g.matrixAutoUpdate = false;
  PASADAS.push({ p, n, orden: 10 + p * 20 + (n === 1 ? 2 : 5), ref: (p ? 5 : 1) + (n === 2 ? 2 : 0),
    clip: n === 1 ? { value: new T.Vector4() } : PASADAS[PASADAS.length - 1].clip, grupo: g });
}
const conStencil = (mat, pas) => {
  if (pas.ref) Object.assign(mat, { stencilWrite: true, stencilFunc: T.EqualStencilFunc, stencilRef: pas.ref });
  return mat;
};
const material = (tipo, pas, u) => {
  const uniforms = { ...G, uClip: pas.clip, uTinte: { value: V(1, 1, 1) }, uBrillo: { value: 1 }, ...u };
  const m = { cielo: () => new T.ShaderMaterial({ uniforms, vertexShader: VCIELO, fragmentShader: FCIELO, side: T.BackSide }),
    disco: () => new T.ShaderMaterial({ uniforms, vertexShader: VDISCO, fragmentShader: FDISCO }),
    estatico: () => new T.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, defines: { ESTATICO: 1 } }),
    cartel: () => new T.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, defines: { CARTEL: 1 } }),
    movil: () => new T.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG }) }[tipo]();
  return conStencil(m, pas);
};

// ═════ Objetos: cada uno existe en el mundo y en las copias de los portales ═════
let objetos = [];
const raiz = new T.Group();
class Objeto {
  constructor(geo, tipo, u = {}, ver = () => true) {
    this.src = new T.Object3D(); this.ver = ver;
    this.u = { uSrc: { value: this.src.matrixWorld }, ...u };
    this.mallas = PASADAS.map(pas => {
      const m = new T.Mesh(geo, material(tipo, pas, this.u));
      m.matrixAutoUpdate = false; m.renderOrder = pas.orden; if (tipo === 'cielo') m.frustumCulled = false;
      pas.grupo.add(m); return m;
    });
    objetos.push(this);
  }
  sync() {
    this.src.updateMatrixWorld();
    this.mallas.forEach((m, i) => { m.visible = !!this.ver(PASADAS[i]); if (m.visible) m.matrix.copy(this.src.matrixWorld); });
  }
  quitar() {
    this.mallas.forEach(m => { m.removeFromParent(); m.material.dispose(); }); this.mallas[0].geometry.dispose();
    objetos = objetos.filter(o => o !== this);
  }
}

// Constructor de geometría con los atributos que usa el shader
class Molde {
  constructor() { this.d = { position: [], normal: [], aUv: [], aTam: [], aCol: [], aTipo: [] }; }
  caja(x0, y0, z0, x1, y1, z1, col, tipo) {
    const C = new T.Color(col).convertLinearToSRGB(), X = x1 - x0, Y = y1 - y0, Z = z1 - z0;
    const cara = (o, u, v, n, w, h) => {
      for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
        this.d.position.push(o[0] + u[0] * a * w + v[0] * b * h, o[1] + u[1] * a * w + v[1] * b * h, o[2] + u[2] * a * w + v[2] * b * h);
        this.d.normal.push(...n); this.d.aUv.push(a * w, b * h); this.d.aTam.push(w, h); this.d.aCol.push(C.r, C.g, C.b); this.d.aTipo.push(tipo);
      }
    };
    cara([x0, y0, z1], [1, 0, 0], [0, 1, 0], [0, 0, 1], X, Y); cara([x1, y0, z0], [-1, 0, 0], [0, 1, 0], [0, 0, -1], X, Y);
    cara([x1, y0, z1], [0, 0, -1], [0, 1, 0], [1, 0, 0], Z, Y); cara([x0, y0, z0], [0, 0, 1], [0, 1, 0], [-1, 0, 0], Z, Y);
    cara([x0, y1, z1], [1, 0, 0], [0, 0, -1], [0, 1, 0], X, Z); cara([x0, y0, z0], [1, 0, 0], [0, 0, 1], [0, -1, 0], X, Z);
    return this;
  }
  de(geo, col, tipo, mat) {
    const g = geo.index ? geo.toNonIndexed() : geo, C = new T.Color(col).convertLinearToSRGB(); if (mat) g.applyMatrix4(mat);
    this.d.position.push(...g.attributes.position.array); this.d.normal.push(...g.attributes.normal.array);
    for (let i = 0; i < g.attributes.position.count; i++) { this.d.aUv.push(1, 1.1); this.d.aTam.push(9, 9); this.d.aCol.push(C.r, C.g, C.b); this.d.aTipo.push(tipo); }
    return this;
  }
  fin() {
    const g = new T.BufferGeometry(), n = { aUv: 2, aTam: 2, aTipo: 1 };
    for (const k in this.d) g.setAttribute(k, new T.Float32BufferAttribute(this.d[k], n[k] || 3));
    return g;
  }
}
const mover = (x, y, z, rx = 0, rz = 0) => new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, 0, rz)).setPosition(x, y, z);

// ═════ Portales ═════
const portales = [0, 1].map(i => ({ i, on: false, W: new T.Matrix4(), inv: G.uPInv.value[i], pos: G.uPPos.value[i], n: V(), host: null, t: 0, hacia: new T.Matrix4() }));
const conectados = () => portales[0].on && portales[1].on;
const otro = p => portales[1 - p.i];
const abrir = [0, 0];

const geoElipse = () => { const g = new T.CircleGeometry(1, 48); g.scale(ANCHO, ALTO, 1); return g; };
const geoVaina = () => { // tubo + tapa trasera: evita que el plano cercano de la cámara corte el portal al cruzarlo
  const g = new T.CylinderGeometry(1, 1, 0.42, 48, 1, false); g.rotateX(Math.PI / 2); g.translate(0, 0, -0.21); g.scale(ANCHO, ALTO, 1);
  const lista = g.toNonIndexed(), pos = [], a = lista.attributes.position.array;
  for (let i = 0; i < a.length; i += 9) if (!(a[i + 2] > -0.01 && a[i + 5] > -0.01 && a[i + 8] > -0.01)) pos.push(...a.slice(i, i + 9));
  const r = new T.BufferGeometry(); r.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); return r;
};
const auxiliares = []; // máscaras de stencil y profundidad
const vaina = geoVaina();
const nada = { vertexShader: VPLANO, fragmentShader: FPLANO, colorWrite: false, side: T.DoubleSide, stencilWrite: true };
for (const p of [0, 1]) {
  const base = 10 + p * 20, v1 = p ? 5 : 1, v2 = v1 + 2;
  const pieza = (orden, nivel, op) => {
    const m = new T.Mesh(vaina, new T.ShaderMaterial({ ...nada, ...op }));
    m.matrixAutoUpdate = false; m.renderOrder = base + orden; m.frustumCulled = false; auxiliares.push({ m, p, nivel }); raiz.add(m);
  };
  pieza(0, 0, { depthWrite: false, stencilRef: v1, stencilFunc: T.AlwaysStencilFunc, stencilZPass: T.ReplaceStencilOp });
  pieza(1, 0, { defines: { LEJOS: 1 }, depthFunc: T.AlwaysDepth, stencilRef: v1, stencilFunc: T.EqualStencilFunc });
  pieza(3, 1, { depthWrite: false, stencilRef: v2, stencilFuncMask: 5, stencilFunc: T.EqualStencilFunc, stencilZPass: T.ReplaceStencilOp });
  pieza(4, 1, { defines: { LEJOS: 1 }, depthFunc: T.AlwaysDepth, stencilRef: v2, stencilFunc: T.EqualStencilFunc });
  pieza(6, 0, { depthFunc: T.AlwaysDepth, stencilRef: v1, stencilFuncMask: 5, stencilFunc: T.EqualStencilFunc });
}
PASADAS.forEach(p => raiz.add(p.grupo));

const actualizarMatrices = () => {
  for (const p of portales) p.hacia.copy(otro(p).W).multiply(MEDIA_VUELTA).multiply(p.inv); // punto en p → punto en el otro
};

// ═════ Estado ═════
const E = { nivel: 0, solidos: [], cubos: [], botones: [], metaOn: false, jugando: false, cambiando: 0, fundido: 1, fin: false, tiempo: 0 };
const J = { p: V(0, 0, 3), v: V(), h: 1.7, ojo: V(0, 1.6, 3), piso: false, yaw: 0, pitch: 0 };
const manos = [0, 1].map(i => ({ i, on: false, pos: V(), dir: V(0, 0, -1), q: new T.Quaternion(), trig: false, grip: false }));
let agarrado = null, rig, head, escena, enVR = false, vineta = true, vin = 0;
const cabeza = { pos: V(0, 1.6, 0), q: new T.Quaternion() }; // pose local dentro del rig

// ═════ Colisiones ═════
const enHueco = (p, c, r, jugador) => { // ¿este cuerpo está pasando por el portal p?
  if (!conectados()) return false;
  const l = c.clone().applyMatrix4(p.inv);
  if (Math.abs(p.n.y) > 0.5) return Math.abs(l.x) < ANCHO - 0.05 && Math.abs(l.y) < ALTO - 0.05 && Math.abs(l.z) < 3;
  if (jugador) return Math.abs(l.x) < ANCHO - 0.1 && J.p.y > p.pos.y - ALTO - 0.15 && l.y < ALTO + 0.25 && Math.abs(l.z) < 0.7;
  return Math.abs(l.x) < ANCHO - 0.15 && Math.abs(l.y) < ALTO - 0.1 && Math.abs(l.z) < 0.7;
};
// cuerpo = {p: centro de la base, r, h}
const mover1 = (b, eje, d, ignora) => {
  b.p[eje] += d; let choque = 0;
  for (const s of E.solidos) {
    if (ignora.includes(s)) continue;
    if (b.p.x + b.r <= s.x0 || b.p.x - b.r >= s.x1 || b.p.z + b.r <= s.z0 || b.p.z - b.r >= s.z1 || b.p.y + b.h <= s.y0 || b.p.y >= s.y1) continue;
    // sale por el lado desde el que venía
    if (eje === 'y') b.p.y = d > 0 ? s.y0 - b.h - 1e-4 : s.y1;
    else b.p[eje] = d > 0 ? s[eje + '0'] - b.r - 1e-4 : s[eje + '1'] + b.r + 1e-4;
    choque = Math.sign(d) || 1;
  }
  return choque;
};
const rayo = (o, d, max = 80) => {
  let mejor = null;
  for (const s of E.solidos) {
    let t0 = 0, t1 = max, ej = null, sg = 0, ok = true;
    for (const a of ['x', 'y', 'z']) {
      if (Math.abs(d[a]) < 1e-7) { if (o[a] < s[a + '0'] || o[a] > s[a + '1']) { ok = false; break; } continue; }
      let a0 = (s[a + '0'] - o[a]) / d[a], a1 = (s[a + '1'] - o[a]) / d[a], g = -1;
      if (a0 > a1) { [a0, a1] = [a1, a0]; g = 1; }
      if (a0 > t0) { t0 = a0; ej = a; sg = g; }
      t1 = Math.min(t1, a1); if (t0 > t1) { ok = false; break; }
    }
    if (ok && ej && (!mejor || t0 < mejor.t)) mejor = { t: t0, s, n: V().setComponent('xyz'.indexOf(ej), sg), pos: o.clone().addScaledVector(d, t0) };
  }
  return mejor;
};
const adentroDeAlgo = q => E.solidos.some(s => q.x > s.x0 && q.x < s.x1 && q.y > s.y0 && q.y < s.y1 && q.z > s.z0 && q.z < s.z1);

// Busca el lugar válido más cercano a donde apuntaste
const ubicar = (i, o, d) => {
  const g = rayo(o, d); if (!g || g.s.mat !== 'piedra') return null;
  const n = g.n, up = V(0, 1, 0);
  if (Math.abs(n.y) > 0.5) { // en piso o techo, el portal se orienta según hacia dónde mirás
    if (Math.abs(d.x) > Math.abs(d.z)) up.set(Math.sign(d.x), 0, 0); else up.set(0, 0, Math.sign(d.z) || -1);
  }
  const der = up.clone().cross(n), s = g.s;
  const rango = eje => { const k = Math.abs(eje.x) > 0.5 ? 'x' : Math.abs(eje.y) > 0.5 ? 'y' : 'z', sg = eje[k] > 0;
    return sg ? [s[k + '0'], s[k + '1']] : [-s[k + '1'], -s[k + '0']]; };
  const [a0, a1] = rango(der), [b0, b1] = rango(up), W = ANCHO + 0.03, H = ALTO + 0.02;
  if (a1 - a0 < 2 * W || b1 - b0 < 2 * H) return null;
  const a = g.pos.dot(der), b = g.pos.dot(up), pl = g.pos.dot(n), o2 = portales[1 - i];
  let mejor = null;
  for (let da = -1.6; da <= 1.61; da += 0.2) for (let db = -1.2; db <= 1.21; db += 0.2) {
    let x = clamp(a + da, a0 + W, a1 - W), y = clamp(b + db, b0 + H, b1 - H);
    if (Math.abs(n.y) < 0.5 && y - H - b0 < 0.6) y = b0 + H;  // cerca del piso: apoyarlo
    const c = V().addScaledVector(der, x).addScaledVector(up, y).addScaledVector(n, pl), costo = (x - a) ** 2 + (y - b) ** 2;
    if (mejor && costo >= mejor.costo) continue;
    if (o2.on && o2.host === s && o2.n.dot(n) > 0.9) { const l = c.clone().sub(o2.pos);
      if (Math.abs(l.dot(der)) < 2 * W && Math.abs(l.dot(up)) < 2 * H) continue; }
    let libre = true;
    for (let k = 0; k < 8 && libre; k++) libre = !adentroDeAlgo(c.clone().addScaledVector(der, Math.cos(k * Math.PI / 4) * ANCHO).addScaledVector(up, Math.sin(k * Math.PI / 4) * ALTO * 0.98).addScaledVector(n, 0.04));
    if (libre) mejor = { c, costo };
  }
  return mejor && { c: mejor.c, n, up, der, s };
};
const disparar = (i, o, d) => {
  if (!E.jugando || E.cambiando) return false;
  const u = ubicar(i, o, d);
  if (!u) { S.falla(); return false; }
  const p = portales[i]; p.on = true; p.host = u.s; p.n.copy(u.n); p.pos.copy(u.c);
  p.W.makeBasis(u.der, u.up, u.n).setPosition(u.c); p.inv.copy(p.W).invert(); p.t = 0; abrir[i] = 0;
  actualizarMatrices(); S.portal(i); return true;
};

// ═════ Cruce ═════
const cruza = (antes, ahora, tolerancia = 0) => {
  if (!conectados()) return null;
  for (const p of portales) {
    const a = antes.clone().applyMatrix4(p.inv), b = ahora.clone().applyMatrix4(p.inv);
    if (a.z >= 0 && b.z < 0 && Math.abs(b.x) < ANCHO + tolerancia && Math.abs(b.y) < ALTO + tolerancia) return p;
  }
  return null;
};
const girarVel = (v, p, min) => {
  v.applyMatrix3(new T.Matrix3().setFromMatrix4(p.hacia));
  const n = otro(p).n, s = v.dot(n); if (s < min) v.addScaledVector(n, min - s);
  v.clampLength(0, VMAX);
};
const cruzarJugador = p => {
  const q = otro(p), frente = V(0, 0, -1).applyQuaternion(quatMundo()), parado = Math.abs(p.n.y) < 0.5 && Math.abs(q.n.y) < 0.5;
  const f2 = frente.clone().applyMatrix3(new T.Matrix3().setFromMatrix4(p.hacia));
  const ojo = J.ojo.clone().applyMatrix4(p.hacia), alto = J.ojo.y - J.p.y;
  girarVel(J.v, p, q.n.y > 0.5 ? 6.6 : parado ? 0 : 1);
  let dy;
  if (parado) { const a = V(0, 0, -1), b = a.clone().applyMatrix3(new T.Matrix3().setFromMatrix4(p.hacia)); dy = Math.atan2(-b.x, -b.z); }
  else {
    E.fundido = 0.75; // no hay continuidad visual posible sin inclinar al jugador: parpadeo corto
    const obj = Math.hypot(f2.x, f2.z) > 0.35 ? f2 : Math.abs(q.n.y) < 0.5 ? q.n : frente;
    dy = Math.atan2(-obj.x, -obj.z) - Math.atan2(-frente.x, -frente.z);
  }
  J.yaw += dy;
  J.p.set(ojo.x, ojo.y - alto, ojo.z);
  if (Math.abs(q.n.y) < 0.5) J.p.y = Math.max(J.p.y, q.pos.y - ALTO + 0.01);
  J.p.addScaledVector(q.n, 0.004); J.ojo.set(J.p.x, J.p.y + alto, J.p.z); J.piso = false;
  if (agarrado) agarrado.via = agarrado.via === p ? null : q;
  acomodarRig(); S.cruce();
};
const quatMundo = () => new T.Quaternion().setFromAxisAngle(V(0, 1, 0), J.yaw).multiply(cabeza.q);
const acomodarRig = () => { // el rig se coloca para que la cabeza real quede sobre el cuerpo físico
  const l = cabeza.pos.clone().applyAxisAngle(V(0, 1, 0), J.yaw);
  rig.position.set(J.p.x - l.x, J.p.y, J.p.z - l.z); rig.rotation.set(0, J.yaw, 0); rig.updateMatrixWorld(true);
};

// ═════ Física ═════
const fisicaJugador = (dt, quiero, fisico) => {
  J.h = clamp(cabeza.pos.y + 0.1, 0.6, 2.2);
  const alto = clamp(cabeza.pos.y, 0.5, 2.1), hv = V(J.v.x, 0, J.v.z), rapido = hv.length();
  if (J.piso) { // en el piso se responde rápido, pero el envión de una caída se conserva un rato
    const acel = rapido > VEL + 0.5 ? 9 : 40, dif = quiero.clone().sub(hv); hv.add(dif.clampLength(0, acel * dt));
  } else if (quiero.lengthSq() > 0.01) {
    const antes = hv.length(); hv.addScaledVector(quiero, 2.6 * dt); hv.clampLength(0, Math.max(antes, VEL));
  }
  J.v.x = hv.x; J.v.z = hv.z; J.v.y -= GRAV * dt;
  if (J.v.y < -4 && Math.hypot(J.v.x, J.v.z) < VEL + 1 && conectados()) for (const p of portales) if (p.n.y > 0.5) { // embudo: ayuda a embocar cayendo
    const dx = p.pos.x - J.p.x, dz = p.pos.z - J.p.z;
    if (Math.hypot(dx, dz) < 1.9 && J.p.y > p.pos.y - 0.2) { const t = Math.max(0.12, (J.p.y - p.pos.y) / -J.v.y); J.v.x += (dx / t - J.v.x) * Math.min(1, dt * 14); J.v.z += (dz / t - J.v.z) * Math.min(1, dt * 14); }
  }
  J.v.clampLength(0, VMAX);
  const total = J.v.clone().multiplyScalar(dt).add(fisico), pasos = Math.max(1, Math.ceil(total.length() / 0.12));
  J.piso = false;
  let paso = total.divideScalar(pasos);
  for (let k = 0; k < pasos; k++) {
    const antes = J.ojo.clone(), medio = V(J.p.x, J.p.y + J.h / 2, J.p.z);
    const ig = portales.filter(p => enHueco(p, medio, RADIO, true)).map(p => p.host);
    const b = { p: J.p, r: RADIO, h: J.h };
    if (mover1(b, 'x', paso.x, ig)) J.v.x = 0;
    if (mover1(b, 'z', paso.z, ig)) J.v.z = 0;
    const cy = mover1(b, 'y', paso.y, ig); if (cy) { if (cy < 0) J.piso = true; J.v.y = 0; }
    for (const p of portales) if (ig.includes(p.host) && Math.abs(p.n.y) < 0.5) { // el marco del portal también es sólido
      const l = V(J.p.x, p.pos.y, J.p.z).applyMatrix4(p.inv);
      if (l.z < 0.2 && l.z > -0.7 && Math.abs(l.x) < ANCHO) { l.x = clamp(l.x, -ANCHO + 0.2, ANCHO - 0.2); l.applyMatrix4(p.W); J.p.x = l.x; J.p.z = l.z; }
    }
    J.ojo.set(J.p.x, J.p.y + alto, J.p.z);
    // en paredes alcanza con el plano: la altura de los ojos puede superar apenas el óvalo
    const p = cruza(antes, J.ojo, 0.35);
    if (p && ig.includes(p.host)) { cruzarJugador(p); paso = J.v.clone().multiplyScalar(dt / pasos); }
  }
  if (J.p.y < -15) reaparecer();
};
const fisicaCubo = (c, dt) => {
  if (agarrado && agarrado.c === c) {
    const m = agarrado.mano, base = m ? m.pos : J.ojo, dir = m ? m.dir : V(0, 0, -1).applyQuaternion(quatMundo());
    const obj = base.clone().addScaledVector(dir, m ? 0.55 : 1.25); if (!m) obj.y -= 0.2;
    if (agarrado.via) obj.applyMatrix4(agarrado.via.hacia);
    const d = obj.sub(c.p); if (d.length() > 2.6) soltar(); else c.v.copy(d.multiplyScalar(14)).clampLength(0, 14);
  } else { c.v.y -= GRAV * dt; const f = c.piso ? Math.exp(-7 * dt) : 1; c.v.x *= f; c.v.z *= f; }
  c.v.clampLength(0, VMAX);
  const pasos = Math.max(1, Math.ceil(c.v.length() * dt / 0.12)); c.piso = false;
  for (let k = 0; k < pasos; k++) {
    const antes = c.p.clone(), ig = portales.filter(p => enHueco(p, c.p, CUBO, false)).map(p => p.host);
    const b = { p: V(c.p.x, c.p.y - CUBO, c.p.z), r: CUBO, h: CUBO * 2 }, h = dt / pasos;
    if (mover1(b, 'x', c.v.x * h, ig)) c.v.x *= -0.2;
    if (mover1(b, 'z', c.v.z * h, ig)) c.v.z *= -0.2;
    const cy = mover1(b, 'y', c.v.y * h, ig); if (cy) { if (cy < 0) c.piso = true; c.v.y = Math.abs(c.v.y) > 2 ? -c.v.y * 0.2 : 0; }
    c.p.set(b.p.x, b.p.y + CUBO, b.p.z);
    const p = cruza(antes, c.p);
    if (p && ig.includes(p.host)) {
      c.p.applyMatrix4(p.hacia).addScaledVector(otro(p).n, 0.004); girarVel(c.v, p, otro(p).n.y > 0.5 ? 3.5 : 0.4);
      c.o.src.quaternion.premultiply(new T.Quaternion().setFromRotationMatrix(new T.Matrix4().extractRotation(p.hacia)));
      if (agarrado && agarrado.c === c) agarrado.via = agarrado.via ? null : p;
    }
  }
  // se endereza solo, conservando su giro
  const fz = V(0, 0, 1).applyQuaternion(c.o.src.quaternion), recto = new T.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.atan2(fz.x, fz.z));
  c.o.src.quaternion.slerp(recto, 1 - Math.exp(-8 * dt));
  if (c.p.y < -15) { c.p.copy(c.ini); c.v.set(0, 0, 0); if (agarrado && agarrado.c === c) soltar(); }
  c.o.src.position.copy(c.p);
  // la otra mitad del cubo asoma por el portal de salida
  c.fant = null;
  if (conectados()) for (const p of portales) { const l = c.p.clone().applyMatrix4(p.inv); if (Math.abs(l.z) < 0.5 && Math.abs(l.x) < ANCHO && Math.abs(l.y) < ALTO) c.fant = p; }
  if (c.fant) { c.o.src.updateMatrixWorld(); new T.Matrix4().multiplyMatrices(c.fant.hacia, c.o.src.matrixWorld).decompose(c.f.src.position, c.f.src.quaternion, c.f.src.scale); }
};
const agarrar = (o, d, mano = null) => {
  if (agarrado) return soltar();
  let mejor = null;
  for (const c of E.cubos) {
    const r = c.p.clone().sub(o), t = clamp(r.dot(d), 0, 2.8), lejos = r.addScaledVector(d, -t).length();
    if (lejos < 0.45 && (!mejor || t < mejor.t)) { const g = rayo(o, d, t); if (!g || g.t > t - 0.45) mejor = { c, t }; }
  }
  if (mejor) { agarrado = { c: mejor.c, mano, via: null }; S.agarra(); }
};
const soltar = () => { if (agarrado) { agarrado.c.v.clampLength(0, 7); agarrado = null; S.agarra(); } };

// ═════ Carga de niveles ═════
const reaparecer = () => {
  const n = NIVELES[E.nivel]; soltar(); J.p.set(...n.inicio); J.v.set(0, 0, 0); J.pitch = 0;
  // mirar hacia -z sin importar para dónde esté girada la persona dentro del visor
  const f = V(0, 0, -1).applyQuaternion(cabeza.q); J.yaw = enVR ? -Math.atan2(-f.x, -f.z) : 0;
  J.ojo.set(J.p.x, J.p.y + cabeza.pos.y, J.p.z); E.fundido = 1; if (rig) acomodarRig();
};
const PIEDRA = '#e9dcc6', METAL = '#1d4a54', TERRA = '#c8553d';
let deNivel = [], lienzo, textura;
const pintarCartel = () => {
  const n = NIVELES[E.nivel], x = lienzo.getContext('2d'), F = 'Unbounded, sans-serif', B = 'Figtree, sans-serif';
  x.fillStyle = '#0e2c35'; x.fillRect(0, 0, 1024, 640); x.fillStyle = '#e9dcc6'; x.fillRect(0, 0, 1024, 14);
  x.font = `700 58px ${F}`; x.fillText(n.nombre, 56, 120);
  x.font = `500 42px ${B}`; x.fillStyle = '#cfe0dc'; n.pista.forEach((l, i) => x.fillText(l, 56, 205 + i * 56));
  const teclas = enVR ? ['Gatillo derecho', 'Gatillo izquierdo', 'Apretar costado: agarrar   A: saltar   B: reiniciar sala']
    : matchMedia('(pointer:coarse)').matches ? ['Botón fucsia', 'Botón amarillo', 'Izquierda: caminar   Derecha: mirar']
    : ['Clic izquierdo', 'Clic derecho', 'E: agarrar   Espacio: saltar   R: reiniciar sala'];
  x.font = `600 36px ${B}`;
  [['#ff2f7d', 0], ['#ffd21f', 1]].forEach(([c, i]) => { x.fillStyle = c; x.beginPath(); x.ellipse(76, 432 + i * 62, 15, 23, 0, 0, 7); x.fill(); x.fillStyle = '#fff'; x.fillText(teclas[i], 116, 445 + i * 62); });
  x.fillStyle = '#9fbcb9'; x.font = `500 34px ${B}`; x.fillText(teclas[2], 56, 585); textura.needsUpdate = true;
};
const cargar = i => {
  E.nivel = i; const n = NIVELES[i];
  deNivel.forEach(o => o.quitar()); deNivel = []; agarrado = null;
  for (const p of portales) { p.on = false; p.host = null; abrir[p.i] = 0; }
  E.solidos = n.cajas.filter(c => c[6] !== 'luz').map(c => ({ x0: c[0], y0: c[1], z0: c[2], x1: c[3], y1: c[4], z1: c[5], mat: c[6] }));
  const m = new Molde();
  for (const c of n.cajas) m.caja(...c.slice(0, 6), { piedra: PIEDRA, metal: METAL, luz: '#ffe2ad' }[c[6]], { piedra: 0, metal: 1, luz: 2 }[c[6]]);
  for (let k = 0; k < 26; k++) { // torres lejanas entre la bruma
    const a = k * 2.399 + i, r = 45 + (k * 37 % 60), w = 3 + k * 7 % 6, x = Math.cos(a) * r, z = Math.sin(a) * r;
    m.caja(x - w, -40, z - w, x + w, 4 + k * 13 % 26, z + w, k % 3 ? '#8fa9a6' : '#d8b79b', 1);
  }
  const nuevo = (...a) => { const o = new Objeto(...a); deNivel.push(o); return o; };
  nuevo(m.fin(), 'estatico');
  E.botones = n.botones.map(b => {
    const u = { uTinte: { value: V(1, 0.45, 0.25) }, uBrillo: { value: 0.75 } };
    const base = nuevo(new Molde().de(new T.CylinderGeometry(0.62, 0.72, 0.07, 32), '#d9c7ab', 1, mover(0, 0.035, 0)).fin(), 'movil');
    const tapa = nuevo(new Molde().de(new T.CylinderGeometry(0.48, 0.5, 0.09, 32), '#fff', 3, mover(0, 0.09, 0)).fin(), 'movil', u);
    base.src.position.set(...b); tapa.src.position.set(...b); return { p: V(...b), on: false, tapa, u };
  });
  E.cubos = n.cubos.map(c => {
    const s = CUBO, geo = () => { const g = new Molde().caja(-s + .02, -s + .02, -s + .02, s - .02, s - .02, s - .02, TERRA, 1);
      for (const a of [-1, 1]) for (const b of [-1, 1]) for (const d of [-1, 1]) { const x = a * (s - .07), y = b * (s - .07), z = d * (s - .07); g.caja(x - .07, y - .07, z - .07, x + .07, y + .07, z + .07, '#f3e7d2', 1); }
      for (const r of [[0, 0], [Math.PI / 2, 0], [0, Math.PI / 2]]) g.de(new T.CylinderGeometry(.11, .11, s * 2 - .01, 24), '#9ff5da', 2, mover(0, 0, 0, ...r));
      return g.fin(); };
    const p = V(c[0], c[1] + CUBO, c[2]), cubo = { p, ini: p.clone(), v: V(), piso: false, fant: null };
    cubo.o = nuevo(geo(), 'movil'); cubo.f = nuevo(geo(), 'movil', {}, () => cubo.fant); return cubo;
  });
  const u = { uTinte: { value: V(0.55, 1, 0.86) }, uBrillo: { value: 1 } }; E.metaU = u;
  const pie = nuevo(new Molde().de(new T.CylinderGeometry(0.85, 0.95, 0.05, 40), '#d9c7ab', 1, mover(0, 0.025, 0)).de(new T.TorusGeometry(0.72, 0.035, 8, 48), '#fff', 3, mover(0, 0.06, 0, Math.PI / 2)).fin(), 'movil', u);
  pie.src.position.set(...n.meta);
  E.aros = [0, 1, 2].map(() => nuevo(new Molde().de(new T.TorusGeometry(0.5, 0.028, 8, 48), '#fff', 3, mover(0, 0, 0, Math.PI / 2)).fin(), 'movil', u));
  E.nucleo = nuevo(new Molde().de(new T.OctahedronGeometry(0.2), '#fff', 3).fin(), 'movil', u);
  G.uMeta.value.set(n.meta[0], n.meta[1] + 1.2, n.meta[2]);
  const pl = new T.PlaneGeometry(2.4, 1.5), cg = new Molde().de(pl, '#fff', 0).fin(); // cartel con las pistas
  cg.setAttribute('aUv', new T.Float32BufferAttribute(pl.toNonIndexed().attributes.uv.array, 2));
  const cartel = nuevo(cg, 'cartel', { uMapa: { value: textura } }), dorso = nuevo(new Molde().caja(-1.23, -.78, -.07, 1.23, .78, -.01, '#d9c7ab', 1).fin(), 'movil');
  for (const o of [cartel, dorso]) { o.src.position.set(...n.cartel.slice(0, 3)); o.src.rotation.y = n.cartel[3]; }
  pintarCartel(); E.metaOn = false; reaparecer();
  try { localStorage.setItem('umbral.nivel', i); } catch (e) { /* sin guardado */ }
  dispatchEvent(new CustomEvent('umbral-nivel', { detail: i }));
};
const reglas = dt => {
  const n = NIVELES[E.nivel]; let todos = true;
  for (const b of E.botones) {
    const pisa = (p, y) => Math.hypot(p.x - b.p.x, p.z - b.p.z) < 0.62 && Math.abs(y - b.p.y) < 0.25;
    const on = pisa(J.p, J.p.y) || E.cubos.some(c => !(agarrado && agarrado.c === c) && pisa(c.p, c.p.y - CUBO));
    if (on !== b.on) { b.on = on; S.boton(on); }
    b.tapa.src.position.y = b.p.y - (on ? 0.05 : 0);
    b.u.uTinte.value.set(...(on ? [0.55, 1, 0.86] : [1, 0.45, 0.25])); b.u.uBrillo.value = on ? 1 : 0.8; todos = todos && on;
  }
  E.metaOn = todos;
  G.uMetaLuz.value += ((todos ? 1 : 0.05) - G.uMetaLuz.value) * Math.min(1, dt * 5);
  E.metaU.uBrillo.value = 0.3 + 0.7 * G.uMetaLuz.value;
  E.aros.forEach((a, k) => { const f = (E.tiempo * 0.35 * (todos ? 1 : 0) + k / 3) % 1, s = 0.35 + Math.sin(f * Math.PI) * 0.75; a.src.position.set(n.meta[0], n.meta[1] + 0.2 + f * 2, n.meta[2]); a.src.scale.setScalar(s); });
  E.nucleo.src.position.set(n.meta[0], n.meta[1] + 1.2 + Math.sin(E.tiempo * 1.7) * 0.07, n.meta[2]); E.nucleo.src.rotation.y = E.tiempo;
  if (todos && !E.cambiando && Math.hypot(J.p.x - n.meta[0], J.p.z - n.meta[2]) < 0.9 && Math.abs(J.p.y - n.meta[1]) < 0.6) { E.cambiando = 0.001; S.meta(); }
  if (E.cambiando) {
    E.cambiando += dt; E.fundido = Math.min(1, E.cambiando / 0.7);
    if (E.cambiando > 0.9) { E.cambiando = 0; const fin = E.nivel === NIVELES.length - 1; cargar(fin ? 0 : E.nivel + 1); if (fin) dispatchEvent(new Event('umbral-fin')); }
  } else E.fundido = Math.max(0, E.fundido - dt * 2.2);
};

// ═════ Entrada: teclado, mouse y táctil ═════
const tecla = {}, tactil = { x: 0, y: 0 }; let saltar = false;
const mirar = (dx, dy, k = 0.0024) => { J.yaw -= dx * k; J.pitch = clamp(J.pitch - dy * k, -1.5, 1.5); };
const apunte = () => [J.ojo.clone(), V(0, 0, -1).applyQuaternion(quatMundo())];
const entrada = lona => {
  addEventListener('keydown', e => {
    if (!E.jugando) return; if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); if (e.repeat) return;
    tecla[e.code] = 1;
    if (e.code === 'Space') saltar = true; if (e.code === 'KeyE' || e.code === 'KeyF') agarrar(...apunte()); if (e.code === 'KeyR') cargar(E.nivel);
  });
  addEventListener('keyup', e => { tecla[e.code] = 0; }); addEventListener('blur', () => { for (const k in tecla) tecla[k] = 0; });
  lona.addEventListener('contextmenu', e => e.preventDefault());
  const dedos = {};
  lona.addEventListener('pointerdown', e => {
    if (!E.jugando || enVR) return; activarSonido();
    if (e.pointerType === 'mouse') {
      if (document.pointerLockElement === lona) { disparar(e.button === 2 ? 1 : 0, ...apunte()); return; }
      try { const r = lona.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (x) { /* queda arrastrar para mirar */ }
    }
    try { lona.setPointerCapture(e.pointerId); } catch (x) { /* no importa */ }
    dedos[e.pointerId] = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, izq: e.pointerType !== 'mouse' && e.clientX < innerWidth * 0.42, n: 0, b: e.button, m: e.pointerType === 'mouse' };
  });
  addEventListener('pointermove', e => {
    if (!E.jugando || enVR) return;
    if (document.pointerLockElement === lona) { mirar(e.movementX, e.movementY); return; }
    const d = dedos[e.pointerId]; if (!d) return;
    if (d.izq) { tactil.x = clamp((e.clientX - d.x0) / 50, -1, 1); tactil.y = clamp((e.clientY - d.y0) / 50, -1, 1); }
    else { mirar(e.clientX - d.x, e.clientY - d.y, 0.005); d.n += Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y); }
    d.x = e.clientX; d.y = e.clientY;
  });
  const fin = e => { const d = dedos[e.pointerId]; if (!d) return; delete dedos[e.pointerId]; if (d.izq) tactil.x = tactil.y = 0;
    // si el navegador no permite capturar el mouse, un clic sin arrastrar dispara
    else if (d.m && d.n < 5 && d.visto && document.pointerLockElement !== lona) disparar(d.b === 2 ? 1 : 0, ...apunte()); };
  addEventListener('pointerup', e => { const d = dedos[e.pointerId]; if (d) d.visto = sinCaptura; fin(e); }); addEventListener('pointercancel', fin);
  let sinCaptura = false; document.addEventListener('pointerlockerror', () => { sinCaptura = true; });
};

// ═════ Entrada: controles del visor ═════
let giro = false; const previo = [{}, {}];
const entradaVR = marco => {
  const r = { x: 0, y: 0 }, ses = marco.session, ref = escena.renderer.xr.getReferenceSpace();
  manos.forEach(m => { m.on = false; });
  for (const f of ses.inputSources) {
    const i = f.handedness === 'right' ? 0 : f.handedness === 'left' ? 1 : -1; if (i < 0) continue;
    const m = manos[i], pose = marco.getPose(f.targetRaySpace, ref); if (!pose) continue;
    m.on = true; const t = pose.transform;
    m.q.set(t.orientation.x, t.orientation.y, t.orientation.z, t.orientation.w).premultiply(new T.Quaternion().setFromAxisAngle(V(0, 1, 0), J.yaw));
    m.pos.set(t.position.x, t.position.y, t.position.z).applyMatrix4(rig.matrixWorld); m.dir.set(0, 0, -1).applyQuaternion(m.q);
    const g = f.gamepad; if (!g) continue;
    const b = k => !!(g.buttons[k] && g.buttons[k].pressed), a = previo[i], baja = k => b(k) && !a[k], ejes = g.axes.length > 2 ? [g.axes[2], g.axes[3]] : [g.axes[0] || 0, g.axes[1] || 0];
    if (baja(0) && disparar(i, m.pos, m.dir)) vibrar(g, 0.6, 60);
    if (baja(1) && !agarrado) { agarrar(m.pos, m.dir, m); if (agarrado) vibrar(g, 0.3, 30); }
    if (a[1] && !b(1) && agarrado && agarrado.mano === m) soltar();
    if (baja(4)) saltar = true; if (baja(5)) { cargar(E.nivel); }
    if (i === 1) { if (Math.hypot(...ejes) > 0.15) { r.x = ejes[0]; r.y = ejes[1]; } if (baja(3)) vineta = !vineta; }
    else if (Math.abs(ejes[0]) > 0.7) { if (!giro) { giro = true; J.yaw -= Math.sign(ejes[0]) * Math.PI / 6; acomodarRig(); } } else if (Math.abs(ejes[0]) < 0.4) giro = false;
    for (const k of [0, 1, 3, 4, 5]) a[k] = b(k);
  }
  return r;
};
const vibrar = (g, f, ms) => { try { const h = g.hapticActuators && g.hapticActuators[0]; if (h) h.pulse(f, ms); } catch (e) { /* sin vibración */ } };

// ═════ Componente principal ═════
const visibles = (p, frente) => { // no dibujar copias del mundo que no se van a ver
  const l = J.ojo.clone().applyMatrix4(p.inv); if (l.z < -0.25) return false;
  const d = p.pos.clone().sub(J.ojo), r = d.length(); return r < 2.5 || d.dot(frente) / r > 0.15;
};
AFRAME.registerComponent('umbral', {
  init() {
    escena = this.el; rig = document.querySelector('#rig').object3D; head = document.querySelector('#head').object3D;
    escena.object3D.add(raiz);
    lienzo = document.createElement('canvas'); lienzo.width = 1024; lienzo.height = 640; textura = new T.CanvasTexture(lienzo); textura.colorSpace = T.NoColorSpace; textura.anisotropy = 8;
    new Objeto(new T.SphereGeometry(400, 32, 24), 'cielo');
    portales.forEach(p => {
      const tinte = { uTinte: { value: G.uPCol.value[p.i] }, uBrillo: { value: 1 } };
      const aro = new T.TorusGeometry(1, 0.045, 10, 64); aro.scale(ANCHO + 0.015, ALTO + 0.015, 0.6);
      const sombra = new T.RingGeometry(1, 1.11, 64); sombra.scale(ANCHO, ALTO, 1); sombra.translate(0, 0, 0.006);
      p.aro = new Objeto(new Molde().de(aro, '#fff', 3).de(sombra, '#0b1c22', 2).fin(), 'movil', tinte, () => p.on);
      const disco = geoElipse(); disco.translate(0, 0, 0.008);
      p.disco = new Objeto(disco, 'disco', tinte, pas => p.on && (conectados() ? pas.p === p.i && pas.n === 2 : true));
    });
    // Dispositivos en las manos y cuerpo del jugador (este último sólo se ve a través de los portales)
    manos.forEach(m => {
      const u = { uTinte: { value: G.uPCol.value[m.i] }, uBrillo: { value: 1 } };
      m.o = new Objeto(new Molde().caja(-.022, -.03, -.09, .022, .022, .09, '#efe3cd', 1).de(new T.TorusGeometry(.042, .008, 8, 28), '#fff', 3, mover(0, 0, -.13)).de(new T.TorusGeometry(.03, .006, 8, 24), '#fff', 3, mover(0, 0, -.17)).caja(-.05, -.006, -.135, -.035, .006, -.06, '#1d4a54', 1).caja(.035, -.006, -.135, .05, .006, -.06, '#1d4a54', 1).fin(), 'movil', u, () => E.jugando && m.on);
      m.punto = new Objeto(new Molde().de(new T.SphereGeometry(1, 12, 8), '#fff', 3).fin(), 'movil', u, pas => !pas.ref && enVR && m.on && m.ve);
    });
    const soloEspejo = pas => pas.ref && E.jugando;
    this.torso = new Objeto(new Molde().de(new T.CapsuleGeometry(.17, .42, 6, 16), TERRA, 1, mover(0, .95, 0)).de(new T.CylinderGeometry(.05, .07, .62, 12), '#1d4a54', 1, mover(-.09, .33, 0)).de(new T.CylinderGeometry(.05, .07, .62, 12), '#1d4a54', 1, mover(.09, .33, 0)).de(new T.CylinderGeometry(.07, .07, .03, 24), '#9ff5da', 2, mover(0, 1.08, -.165, Math.PI / 2)).fin(), 'movil', {}, soloEspejo);
    this.testa = new Objeto(new Molde().de(new T.SphereGeometry(.15, 24, 16), '#efe3cd', 1).caja(-.1, -.03, -.155, .1, .045, -.08, '#0b1c22', 2).fin(), 'movil', {}, soloEspejo);
    // Velo: fundidos y viñeta de confort
    this.velo = new T.Mesh(new T.SphereGeometry(0.35, 32, 24), new T.ShaderMaterial({ side: T.BackSide, transparent: true, depthTest: false, depthWrite: false, uniforms: { uF: { value: 1 }, uV: { value: 0 } },
      vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'precision highp float; varying vec3 vP; uniform float uF,uV; void main(){ float c=-normalize(vP).z; gl_FragColor=vec4(.05,.16,.2,max(uF,uV*smoothstep(.86,.68,c))); }' }));
    this.velo.matrixAutoUpdate = false; this.velo.frustumCulled = false; this.velo.renderOrder = 999; raiz.add(this.velo);
    escena.addEventListener('enter-vr', () => { enVR = escena.is('vr-mode') && !!escena.renderer.xr.isPresenting; if (!enVR) return; head.position.set(0, 0, 0); head.rotation.set(0, 0, 0); this.primero = true; E.jugando = true; pintarCartel(); });
    escena.addEventListener('exit-vr', () => { enVR = false; const c = escena.camera; c.position.set(0, 0, 0); c.quaternion.identity(); J.pitch = 0; cabeza.pos.set(0, 1.6, 0); manos.forEach(m => { m.on = false; }); soltar(); pintarCartel(); dispatchEvent(new Event('umbral-sale-vr')); });
    let n = 0; try { n = clamp(+localStorage.getItem('umbral.nivel') || 0, 0, NIVELES.length - 1); } catch (e) { /* empieza en 1 */ }
    cargar(n); entrada(document.querySelector('#toque'));
    if (document.fonts) Promise.all([document.fonts.load('700 58px Unbounded'), document.fonts.load('500 42px Figtree')]).then(pintarCartel, () => {});
  },
  tick(ms, delta) {
    const dt = Math.min(delta / 1000, 0.04); if (!dt) return; E.tiempo += dt; G.uTime.value = E.tiempo;
    const quiero = V(), fisico = V(), marco = escena.frame; let eje = { x: 0, y: 0 };
    if (enVR && marco) {
      const pose = marco.getViewerPose(escena.renderer.xr.getReferenceSpace());
      if (pose) {
        const t = pose.transform, antes = cabeza.pos.clone();
        cabeza.pos.set(t.position.x, t.position.y, t.position.z); cabeza.q.set(t.orientation.x, t.orientation.y, t.orientation.z, t.orientation.w);
        if (this.primero) { this.primero = false; reaparecer(); }
        else fisico.copy(cabeza.pos).sub(antes).setY(0).applyAxisAngle(V(0, 1, 0), J.yaw); // caminar de verdad también mueve el cuerpo
        if (fisico.length() > 0.5) fisico.set(0, 0, 0); // recentrado del visor
      }
      eje = entradaVR(marco);
    } else if (E.jugando) {
      eje.x = (tecla.KeyD || tecla.ArrowRight || 0) - (tecla.KeyA || tecla.ArrowLeft || 0) + tactil.x;
      eje.y = (tecla.KeyS || tecla.ArrowDown || 0) - (tecla.KeyW || tecla.ArrowUp || 0) + tactil.y;
    }
    if (!enVR) { // en el menú, la cámara respira sola
      cabeza.pos.set(0, 1.6, 0); cabeza.q.setFromEuler(new T.Euler(E.jugando ? J.pitch : 0.03 * Math.sin(E.tiempo * 0.4), E.jugando ? 0 : 0.16 * Math.sin(E.tiempo * 0.25), 0, 'YXZ'));
    }
    const qm = quatMundo(), frente = V(0, 0, -1).applyQuaternion(qm);
    if (eje.x || eje.y) {
      const f = frente.clone().setY(0); if (f.lengthSq() < 0.01) f.set(0, frente.y > 0 ? -1 : 1, 0).applyQuaternion(qm).setY(0); f.normalize();
      quiero.addScaledVector(f, -eje.y).addScaledVector(V(-f.z, 0, f.x), eje.x).clampLength(0, 1).multiplyScalar(VEL);
    }
    if (saltar && J.piso) J.v.y = SALTO; saltar = false;
    const estabaPiso = J.piso;
    if (!E.cambiando) fisicaJugador(dt, quiero, fisico);
    acomodarRig();
    if (!enVR) { head.position.copy(cabeza.pos); head.quaternion.copy(cabeza.q); }
    E.cubos.forEach(c => fisicaCubo(c, dt)); reglas(dt);

    // manos en pantalla plana: un solo dispositivo abajo a la derecha
    const qf = quatMundo();
    if (!enVR) { const m = manos[0], z = innerWidth / innerHeight; m.on = E.jugando; m.q.copy(qf); m.pos.copy(V(0.15 + 0.07 * Math.min(1, z), -0.2, -0.5).applyQuaternion(qf)).add(J.ojo); manos[1].on = false; }
    for (const m of manos) {
      m.o.src.position.copy(m.pos); m.o.src.quaternion.copy(m.q);
      if (enVR && m.on) { const g = rayo(m.pos, m.dir); m.ve = !!g; if (g) { m.punto.src.position.copy(g.pos); m.punto.src.scale.setScalar((g.s.mat === 'piedra' ? 0.006 : 0.0025) * g.t + 0.006); } }
    }
    this.torso.src.position.copy(J.p); this.torso.src.scale.set(1, J.h / 1.7, 1); this.torso.src.rotation.y = Math.atan2(-frente.x, -frente.z);
    this.testa.src.position.copy(J.ojo); this.testa.src.quaternion.copy(qf);

    // portales
    const con = conectados(); G.uHueco.value = con ? 1 : 0;
    for (const p of portales) {
      if (p.on) { p.t += dt; const k = Math.min(1, p.t / 0.28); abrir[p.i] = 1 - (1 - k) ** 3; } G.uPEsc.value[p.i] = p.on ? abrir[p.i] : 0;
      p.escala = new T.Matrix4().makeScale(Math.max(abrir[p.i], .01), Math.max(abrir[p.i], .01), 1);
      for (const o of [p.aro, p.disco]) { p.W.decompose(o.src.position, o.src.quaternion, o.src.scale); o.src.scale.set(Math.max(abrir[p.i], .01), Math.max(abrir[p.i], .01), 1); }
    }
    objetos.forEach(o => o.sync());
    const f3 = V(0, 0, -1).applyQuaternion(qf), ver = portales.map(p => con && visibles(p, f3));
    for (const pas of PASADAS) if (pas.ref) {
      pas.grupo.visible = ver[pas.p]; if (!ver[pas.p]) continue;
      const p = portales[pas.p], q = otro(p);
      pas.grupo.matrix.copy(q.hacia); if (pas.n === 2) pas.grupo.matrix.multiply(q.hacia); // trae el lado de salida hasta el portal de entrada
      pas.clip.value.set(q.n.x, q.n.y, q.n.z, -q.n.dot(q.pos) - 0.002); pas.grupo.matrixWorldNeedsUpdate = true;
    }
    for (const a of auxiliares) { a.m.visible = ver[a.p]; if (!a.m.visible) continue; const p = portales[a.p]; a.m.matrix.multiplyMatrices(p.W, p.escala); if (a.nivel) a.m.matrix.premultiply(otro(p).hacia); a.m.matrixWorldNeedsUpdate = true; }
    vin += ((enVR && vineta && (quiero.lengthSq() > 0.1 || !estabaPiso) ? 0.92 : 0) - vin) * Math.min(1, dt * 7);
    this.velo.matrix.compose(J.ojo, qf, V(1, 1, 1)); this.velo.matrixWorldNeedsUpdate = true;
    const uv = this.velo.material.uniforms; uv.uF.value = E.jugando ? E.fundido : 0; uv.uV.value = vin; this.velo.visible = uv.uF.value > 0.001 || vin > 0.01;
  }
});

window.UMBRAL = { E, J, portales, manos, tecla, cargar, disparar, agarrar, soltar, apunte, activarSonido, reaparecer,
  jugar(si) { E.jugando = si; if (si) activarSonido(); for (const k in tecla) tecla[k] = 0; }, saltar() { saltar = true; },
  get agarrado() { return agarrado; }, conectados };
}
