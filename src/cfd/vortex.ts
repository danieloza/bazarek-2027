import { grid, program, shape, sheet, solid, STUDIO, texture } from './gl'
import {
  add,
  clamp,
  cross,
  dice,
  dot,
  eio,
  eout,
  lerp,
  look,
  mix,
  model,
  perspective,
  project,
  scale,
  seg,
  smooth,
  sub,
  times,
  track,
  unit,
  type Vec3,
} from './math'
import { INK, LAYOUT, LIME, mesh, PINK, type Color } from './mesh'
import { train, type Quiet } from './train'
import { later, tr } from '../lang'

// Pierwsza część animacji. Zamiast kawy kurs leje się do wielkiej monety, a w środku kręci się płynny rynek.
// Czas ft to sekundy filmu z pliku wzorcowego: 0,12–0,6 strumień spada, 1,1–2,0 najazd kamery,
// 2,5–2,8 korona, 2,9–3,25 wylatuje kula, potem niski lot nad wirem do 5,16.

// Kolumny: ft, odległość, wysokość, pochylenie, kąt widzenia, przesunięcie kadru w bok.
const CAMERA = [
  [0, 20.1, 8.9, 22.6, 30, -0.4],
  [1.1, 20.1, 8.9, 22.6, 30, -0.4],
  [1.6, 9.6, 4.9, 26, 30, -0.3],
  [2.05, 4.7, 2.95, 31, 31, -0.08],
  [2.35, 3.6, 2.5, 33, 32, 0],
  [2.6, 3.8, 2.25, 27.5, 33, 0],
  [2.95, 4.5, 1.6, 13, 35, 0],
  [3.25, 6.2, 2.3, 14.5, 38, 0],
  [3.9, 7.6, 3.1, 16.5, 40, 0],
  [5.16, 7.2, 3, 16.5, 40, 0],
]
// Kolumny: ft, promień, wysokość, wychylenie, grubość.
const CROWN = [
  [2.4, 0.12, 0, 0.02, 0.4],
  [2.55, 0.42, 0.4, 0.12, 0.8],
  [2.75, 0.78, 0.62, 0.3, 1.2],
  [2.95, 1.05, 0.5, 0.46, 1.7],
  [3.1, 1.25, 0.2, 0.5, 1.4],
  [3.22, 1.4, -0.15, 0.5, 0.6],
]
const WIND = [
  [0, 0.3],
  [0.84, 0.55],
  [1.1, 0.75],
  [2.1, 1.35],
  [2.95, 1.9],
  [3.25, 2.15],
  [5.16, 2.9],
]

const LIFT = `uniform vec4 uWave;uniform float uBend;
float lift(float r){float d=r-uWave.w;
  return -uWave.x*exp(-r*r/(uWave.y*uWave.y))+uWave.z*cos(d*4.6)*exp(-d*d*1.3)-uBend*r*r;}
`
// Smugi: kąt rośnie z logarytmem odległości, więc spirala wygląda tak samo blisko środka i przy horyzoncie.
export const MARBLE = `uniform float uWind,uTurn;
float hash(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float noise(vec3 x){vec3 i=floor(x),f=x-i;f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec3 spiral(vec2 p){float L=log(length(p)+.05),a=atan(p.y,p.x)+uWind*L+uTurn;return vec3(cos(a),sin(a),L);}
float flow(vec3 s){vec3 q=vec3(s.xy*2.1,s.z*.8)+40.;
  q+=.5*vec3(noise(q*1.2+7.),noise(q*1.2+31.),noise(q+57.));
  return noise(q*1.5)*.6+noise(q*3.1+11.)*.28+noise(q*6.5+23.)*.12;}
vec3 paint(vec2 p,out float n){
  vec3 s=spiral(p);n=flow(s);
  float w=clamp(fwidth(n)*.9,.012,.25);
  vec3 dark=mix(INK,vec3(.040,.026,.105),smoothstep(.3,.46,n)),bright=mix(LIME*.60,LIME,smoothstep(.5,.64,n));
  vec3 c=mix(dark,bright,smoothstep(.5-w,.5+w,n));
  float m=smoothstep(.44,.62,noise(vec3(s.xy*1.4,s.z*.5)+91.));
  c=mix(c,PINK,m*(1.-smoothstep(0.,.024+w,abs(n-.482))));
  return mix(c,LILAC,.65*(1.-smoothstep(0.,.006+w*.6,abs(n-.385))));}
`

function edgeSheet() {
  const { canvas, g } = sheet(4096, 128),
    text = tr('FAKE MONEY   10 000 $   ').repeat(2)
  g.font = '400 96px Anton'
  g.textBaseline = 'middle'
  g.fillStyle = '#000'
  // Napis musi domknąć się dookoła rantu bez szpary.
  g.setTransform(canvas.width / g.measureText(text).width, 0, 0, 1, 0, 0)
  g.fillText(text, 0, 70)
  return canvas
}
function rainSheet() {
  const { canvas, g } = sheet(256, 2048)
  const next = dice(2027)
  g.font = '700 74px "Space Mono"'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = '#fff'
  for (let x = 0; x < 3; x++)
    for (let y = 0; y < 24; y++) {
      if (next() < 0.16) continue
      g.globalAlpha = 0.45 + next() * 0.55
      g.fillText('0123456789+-%$,'[Math.floor(next() * 15)], 43 + x * 85, 43 + y * 85.33)
    }
  return canvas
}

// Wstęgi wylatujące z wiru. a: kierunek na ekranie, rf i rn: odległość końców od środka, dn: o ile bliżej jest
// koniec zewnętrzny, w: szerokość. Liczby z pliku wzorcowego.
const BANDS = [
  { text: later('DŹWIGNIA ×100'), paint: ['#101015', '#d0ff63'], a: 17.7, rf: 113, rn: 226, dn: -400, w: 42 },
  { text: later('LONG ALBO SHORT'), paint: ['#d0ff63', '#101015'], a: 4, rf: 239, rn: 370, dn: -350, w: 36 },
  { text: 'MARGIN CALL', paint: ['#ffa1d6', '#101015'], a: -170.4, rf: 198, rn: 351, dn: -380, w: 40 },
  { text: 'FAKE MONEY', paint: ['#101015', '#ffffff'], a: -27, rf: 171, rn: 346, dn: -360, w: 40 },
  { text: '', paint: ['#101015', ''], a: 154, rf: 199, rn: 370, dn: -250, w: 9 },
  { text: '', paint: ['#101015', ''], a: -10, rf: 60, rn: 120, dn: -250, w: 8 },
  { text: '', paint: ['#101015', ''], a: 75, rf: 70, rn: 150, dn: -250, w: 7 },
]
const ROW = 224
function bandSheet() {
  const { canvas, g } = sheet(2048, ROW * BANDS.length)
  const rows = BANDS.map((band, i) => {
    const H = Math.max(24, Math.round((2048 * band.w) / Math.hypot(band.rn - band.rf, band.dn)))
    g.save()
    g.translate(0, i * ROW)
    g.fillStyle = band.paint[0]
    g.fillRect(0, 0, 2048, H)
    if (band.text) {
      g.fillStyle = band.paint[1]
      g.font = `400 ${Math.round(H * 0.7)}px Anton`
      g.letterSpacing = Math.round(H * 0.03) + 'px'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.translate(1024, H * 0.545)
      const text = tr(band.text)
      g.scale(Math.min(1, 1840 / g.measureText(text).width), 1)
      g.fillText(text, 0, 0)
    }
    g.restore()
    return [i * ROW + 1.5, i * ROW + H - 1.5].map((v) => v / canvas.height)
  })
  return { canvas, rows }
}

function candleMesh(color: Color) {
  const m = mesh()
  m.box([0, 0, 0], [0.08, 1.7, 0.08], INK, { cut: 0 })
  m.box([0, 0, 0], [0.42, 1, 0.42], color)
  return m.data()
}
function ballMesh(columns: number, rows: number) {
  const out: number[] = []
  const at = (x: number, y: number) => {
    const t = (x / columns) * 2 * Math.PI,
      p = (y / rows) * Math.PI
    return [Math.cos(t) * Math.sin(p), Math.cos(p), Math.sin(t) * Math.sin(p)]
  }
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < columns; x++)
      out.push(
        ...at(x, y),
        ...at(x + 1, y),
        ...at(x, y + 1),
        ...at(x + 1, y),
        ...at(x + 1, y + 1),
        ...at(x, y + 1),
      )
  return new Float32Array(out)
}
// Moneta z toczonego profilu. side: 1 na rancie, gdzie są ząbki i napis.
function coinMesh(profile: [r: number, y: number][]) {
  const out: number[] = [],
    turns = 180
  for (let i = 1; i < profile.length; i++) {
    const [r0, y0] = profile[i - 1],
      [r1, y1] = profile[i],
      side = r0 === r1 && r0 > 3.3 ? 1 : 0,
      size = Math.hypot(r1 - r0, y1 - y0),
      n = [(y1 - y0) / size, (r0 - r1) / size]
    const at = (k: number, end: number) => {
      const t = (k / turns) * 2 * Math.PI,
        r = end ? r1 : r0
      return [
        ...[Math.cos(t) * r, end ? y1 : y0, Math.sin(t) * r],
        ...[Math.cos(t) * n[0], n[1], Math.sin(t) * n[0]],
        ...[k / turns, end, side],
      ]
    }
    for (let k = 0; k < turns; k++)
      out.push(...at(k, 0), ...at(k + 1, 0), ...at(k + 1, 1), ...at(k, 0), ...at(k + 1, 1), ...at(k, 1))
  }
  return new Float32Array(out)
}

// Kąty, w których korona ma szczyty. Musi zgadzać się z funkcją lobe w kodzie karty graficznej.
const LOBES = 11
const lobeAt = (k: number) => {
  let t = 0
  for (let i = 0; i < 6; i++) t = (2 * Math.PI * k - 0.9 * Math.sin(3 * t)) / LOBES
  return t
}

export function vortex(gl: WebGL2RenderingContext) {
  texture(gl, 0, edgeSheet(), true)
  texture(gl, 1, rainSheet(), true)
  const { canvas, rows } = bandSheet()
  texture(gl, 2, canvas)

  const surface = program(
    gl,
    `${LIFT}layout(location=0) in vec2 a;uniform mat4 uPV;uniform float uSize;out vec3 P;
    void main(){float r=uSize*(exp(4.2*a.y)-1.)/(exp(4.2)-1.),t=a.x*6.2831853;
      P=vec3(r*cos(t),lift(r),r*sin(t));gl_Position=uPV*vec4(P,1.);}`,
    `${STUDIO}${MARBLE}${LIFT}in vec3 P;uniform vec2 uFog;out vec4 O;
    void main(){
      float r=length(P.xz),e=.006+r*.006,n;
      vec3 c=paint(P.xz,n);
      vec2 g=vec2(flow(spiral(P.xz+vec2(e,0.))),flow(spiral(P.xz+vec2(0.,e))))-n;
      g*=(.012+.13*r)/e;
      g+=(lift(r+.02)-lift(max(r-.02,0.)))/.04*P.xz/max(r,.001);
      vec3 N=normalize(vec3(-g.x,1.,-g.y)),V=normalize(uEye-P);
      c*=mix(.22,1.,smoothstep(-1.1,-.05,P.y+uBend*r*r));
      O=film(liquid(c,N,V),1.-smoothstep(uFog.x,uFog.y,distance(uEye,P)));}`,
  )
  const crown = program(
    gl,
    `layout(location=0) in vec2 a;uniform mat4 uPV;uniform vec4 uCrown;out vec3 P,N;
    float lobe(float t){return pow(.5+.5*cos(t*${LOBES}.+sin(t*3.)*.9),2.2);}
    vec3 wall(float t,float s){
      float H=uCrown.y*(.60+.40*lobe(t)),th=.055*uCrown.w*(.7+.6*lobe(t)),R=uCrown.x,f=uCrown.z*(.8+.4*lobe(t)),r,y;
      if(s<.46){float k=s/.46;r=R+f*k*k+.62*pow(1.-k,2.4)+th;y=H*pow(k,1.6);}
      else if(s<.54){float k=(s-.46)/.08*3.14159;r=R+f+th*cos(k);y=H+th*sin(k);}
      else{float k=1.-(s-.54)/.46;r=max(.02,R+f*k*k-th-.25*(1.-k)*(1.-k));y=mix(-.6,H,pow(k,.8));}
      return vec3(r*cos(t),y,r*sin(t));}
    void main(){float t=a.x*6.2831853,s=a.y;P=wall(t,s);
      N=cross(wall(t,min(s+.004,1.))-wall(t,max(s-.004,0.)),wall(t+.01,s)-wall(t-.01,s));gl_Position=uPV*vec4(P,1.);}`,
    `${STUDIO}${MARBLE}in vec3 P,N;out vec4 O;
    void main(){float n;vec3 c=paint(P.xz*(1.+.5*P.y)+P.y*.2,n),V=normalize(uEye-P),m=normalize(N);
      if(dot(m,V)<0.)m=-m;O=film(liquid(c,m,V),1.);}`,
  )
  const stream = program(
    gl,
    `layout(location=0) in vec2 a;uniform mat4 uPV;uniform vec4 uFall;uniform float uTime;out vec3 P,N;out vec2 T;
    vec3 tube(float t,float y){
      float r=uFall.z*mix(.78,1.3,smoothstep(0.,9.,y));
      r*=1.+.20*cos(2.*t+y*1.9+uTime*3.1)+.07*sin(y*3.3+uTime*7.);
      r+=1.1*uFall.z*exp(-y*y*9.)*uFall.w;
      r*=sqrt(clamp((y-uFall.x)/.4+uFall.w,0.,1.));
      return vec3(r*cos(t),y,r*sin(t));}
    void main(){float t=a.x*6.2831853,y=mix(uFall.x,uFall.y,a.y);P=tube(t,y);
      N=cross(tube(t,y+.02)-P,tube(t+.02,y)-P);T=vec2(a.x,y);gl_Position=uPV*vec4(P,1.);}`,
    `${STUDIO}in vec3 P,N;in vec2 T;uniform sampler2D uRain;uniform float uTime;out vec4 O;
    void main(){float s=texture(uRain,vec2(-T.x*2.,-T.y*.13-uTime*.9)).a;
      O=film(liquid(mix(INK*1.6,LIME,s),normalize(N),normalize(uEye-P))+LIME*s*.4,1.);}`,
  )
  const coin = program(
    gl,
    `layout(location=0) in vec3 a;layout(location=1) in vec3 b;layout(location=2) in vec3 c;
    uniform mat4 uPV,uM;out vec3 P,N,T;
    void main(){vec4 p=uM*vec4(a,1.);P=p.xyz;N=mat3(uM)*b;T=c;gl_Position=uPV*p;}`,
    `${STUDIO}in vec3 P,N,T;uniform sampler2D uEdge;out vec4 O;
    void main(){
      vec3 n=normalize(N),V=normalize(uEye-P);float text=0.,shade=1.;
      if(T.z>.5){
        float band=smoothstep(.2,.24,T.y)*(1.-smoothstep(.76,.80,T.y)),w=fwidth(T.x*150.);
        n=normalize(n+normalize(vec3(-n.z,0.,n.x))*cos(T.x*942.4778)*.5*(1.-band)*(1.-smoothstep(.25,.6,w)));
        text=band*texture(uEdge,vec2(-T.x*2.,1.-(T.y-.2)/.6)).a;
        shade=smoothstep(-.1,.16,T.y)*(1.-.35*smoothstep(.86,1.,T.y));}
      float F=pow(1.-max(dot(n,V),0.),4.);
      vec3 c=env(reflect(-V,n))*vec3(.78,.74,.95)*(.6+.4*F)+vec3(.05,.045,.08);
      O=film(mix(c*shade,INK,text*.92),1.);}`,
  )
  const ball = program(
    gl,
    `layout(location=0) in vec3 a;layout(location=1) in vec4 b;layout(location=2) in float c;
    uniform mat4 uPV;out vec3 P,N;flat out float K;flat out vec4 B;
    void main(){N=a;P=b.xyz+a*b.w;K=c;B=b;gl_Position=uPV*vec4(P,1.);}`,
    `${STUDIO}${MARBLE}in vec3 P,N;flat in float K;flat in vec4 B;uniform vec3 uRight,uUp;out vec4 O;
    vec3 world(vec3 o,vec3 d){
      if(d.y<-.03){vec2 p=o.xz-d.xz*(o.y/d.y);float n;if(dot(p,p)<1600.)return paint(p,n)*.95;}
      return env(d);}
    const float W[8]=float[8](-.55,-.2,-.42,.05,-.12,.3,.18,.62);
    vec4 chart(vec2 q){
      if(abs(q.x)>=1.||abs(q.y)>=1.)return vec4(0.);
      float x=(q.x+1.)*3.5,i=min(floor(x),6.),f=abs(x-i-.5);int k=int(i);
      float o=W[k],c=W[k+1],lo=min(o,c),hi=max(o,c);
      float body=(1.-smoothstep(.27,.31,f))*step(lo-.02,q.y)*step(q.y,hi+.02);
      float wick=(1.-smoothstep(.03,.07,f))*step(lo-.16,q.y)*step(q.y,hi+.16);
      return vec4(c>o?LIME*1.1:PINK*1.1,max(body,wick));}
    void main(){
      vec3 n=normalize(N),V=normalize(uEye-P),R=reflect(-V,n),L=normalize(vec3(-.45,.8,.35)),c;
      float F=.05+.9*pow(1.-max(dot(n,V),0.),4.);
      if(K<.5){
        vec3 d=refract(-V,n,1./1.42),Q=P+d*(2.*B.w*dot(-n,d)),C=B.xyz,z=normalize(uEye-C);
        vec3 out2=refract(d,-normalize(Q-C),1.42);
        c=world(Q,out2)*vec3(.86,.95,1.)*.92;
        vec3 H=P+d*(dot(C-P,z)/dot(d,z))-C;
        vec4 g=chart(vec2(dot(H,uRight),dot(H,uUp))/(B.w*.62));
        c=mix(c,g.rgb,g.a*.95);
      }else{
        vec3 base=K<1.5?LIME:K<2.5?INK*2.:PINK;
        c=base*(.26+.85*pow(dot(n,-L)*.5+.5,1.4)+.25*max(dot(n,L),0.));}
      O=film(mix(c,env(R),F)+vec3(pow(max(dot(R,L),0.),70.)*.9),1.);}`,
  )
  const ribbon = program(
    gl,
    `layout(location=0) in vec3 a;layout(location=1) in vec2 b;uniform mat4 uP;out vec2 T;
    void main(){T=b;gl_Position=uP*vec4(a,1.);}`,
    `in vec2 T;uniform sampler2D uBands;uniform float uShow;out vec4 O;
    void main(){float e=smoothstep(0.,.03,T.x)*(1.-smoothstep(.97,1.,T.x));O=texture(uBands,T)*e*uShow;}`,
  )
  const object = solid(gl)
  const chart = train(gl, object)

  const sea = grid(gl, 240, 120),
    tube = grid(gl, 40, 160),
    collar = grid(gl, 176, 40)
  const LAYOUT_COIN = [3, 3, 3]
  // Górna moneta jest misą na płyn, dolne są zwykłe.
  const bowl = shape(
    gl,
    coinMesh([
      [3.3, -0.92],
      [3.36, -0.86],
      [3.36, 0.1],
      [3.3, 0.17],
      [3.06, 0.17],
      [3, 0.11],
      [3, -0.3],
    ]),
    LAYOUT_COIN,
  )
  const plain = shape(
    gl,
    coinMesh([
      [3.3, -0.92],
      [3.36, -0.86],
      [3.36, 0.1],
      [3.3, 0.17],
      [3.02, 0.17],
      [2.96, 0.11],
      [0.01, 0.11],
    ]),
    LAYOUT_COIN,
  )
  const candles = [LIME, PINK].map((color) => shape(gl, candleMesh(color), LAYOUT))
  const MANY = 72
  const cloud = new Float32Array(MANY * 5)
  const balls = [ballMesh(96, 64), ballMesh(28, 18)].map((data) => {
    const part = shape(gl, data, [3])
    const each = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, each)
    gl.bufferData(gl.ARRAY_BUFFER, cloud.byteLength, gl.DYNAMIC_DRAW)
    for (const [i, size, start] of [
      [1, 4, 0],
      [2, 1, 16],
    ]) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, 20, start)
      gl.vertexAttribDivisor(i, 1)
    }
    return { ...part, each }
  })
  const strips = shape(gl, new Float32Array(BANDS.length * 6 * 5), [3, 2], gl.DYNAMIC_DRAW)

  // Krople i świece, które wir wyrzuca w powietrze.
  const next = dice(41)
  const drops = Array.from({ length: 46 }, (_, i) => ({
    turn: next() * 6.283,
    far: 2.2 + next() ** 1.4 * 13,
    high: 0.25 + next() * 2.5,
    size: 0.05 + next() ** 3 * 0.26,
    kind: i % 7 === 3 ? 3 : i % 3 === 1 ? 2 : 1,
    late: next() * 0.7,
  }))
  const debris = Array.from({ length: 13 }, (_, i) => ({
    turn: (i / 13) * 6.283 + next() * 0.4,
    far: 3.4 + next() * 8,
    high: 0.7 + next() * 1.9,
    size: 0.34 + next() * 0.32,
    kind: i % 3 === 1 ? 1 : 0,
    late: next() * 0.6,
    spin: 0.5 + next(),
  }))
  const crest = Array.from({ length: LOBES }, (_, k) => lobeAt(k))

  type Shot = {
    ft: number
    // Nurkowanie pod powierzchnię, od 0 do 1.
    dive: number
    // Sekundy od wejścia na stronę: ruch, który trwa także wtedy, gdy nikt nie przewija.
    idle: number
    // Sekundy, odkąd widać pierwszy ekran.
    shown: number
    aspect: number
    // Układ jak na telefonie: hasło nad monetami, a nie obok nich.
    small: boolean
    // Wygładzone położenie kursora i to, czy w ogóle jest nad stroną, od 0 do 1.
    mx: number
    my: number
    hand: number
  }
  function camera({ ft, dive, aspect, small, mx, my }: Shot) {
    const [far, high, pitch, fov, side] = track(CAMERA, ft)
    // W wąskim oknie moneta musi zmieścić się na szerokość, a na telefonie stoi niżej, pod hasłem.
    const tall = small ? 1 : 0,
      calm = 1 - smooth(seg(ft, 1.1, 2.1))
    const back = lerp(1, clamp((small ? 0.8 : 1.45) / aspect, 1, 1.95), calm)
    const eye: Vec3 = [mx * 0.35 * (1 - calm * 0.4), high * back + my * 0.12, far * back]
    const angle = (pitch * Math.PI) / 180
    const target = add(eye, [-mx * 0.03, -Math.sin(angle), -Math.cos(angle)])
    const view = look(eye, target)
    const PV = times(
      perspective(fov, aspect, 0.08, 140, {
        // Na telefonie wieża czeka z prawej, żeby strumień nie przecinał hasła. Potem wraca na środek.
        shift: side * (1 - tall) + 0.62 * tall * (1 - smooth(seg(ft, 1.05, 2))),
        rise: -0.2 * tall * calm,
        zoom: 1 + 0.22 * dive,
      }),
      view,
    )
    const right: Vec3 = [view[0], view[4], view[8]],
      up: Vec3 = [view[1], view[5], view[9]],
      ahead: Vec3 = [-view[2], -view[6], -view[10]]
    const t = Math.tan((fov * Math.PI) / 360)
    // Punkt w przestrzeni, który na ekranie wypada w (x, y), w podanej odległości.
    const anchor = (x: number, y: number, depth: number) =>
      add(eye, scale(add(ahead, add(scale(right, x * t * aspect), scale(up, y * t))), depth))
    // Odległość punktu od obiektywu. 1 to środek monety na pierwszym ekranie.
    const depth = (p: Vec3) => dot(sub(p, eye), ahead) / (22 * back)
    return { eye, PV, right, up, anchor, depth, tall, wide: t * aspect }
  }

  // Głębokość lejka pośrodku płynu.
  const sink = (ft: number) =>
    0.24 * seg(ft, 0.56, 0.8) + 0.3 * smooth(seg(ft, 2.35, 2.6)) + 0.5 * smooth(seg(ft, 2.9, 3.5))

  function drawStream(shot: Shot, cam: ReturnType<typeof camera>) {
    const { ft, idle, dive } = shot
    if (ft <= 0.12 || ft >= 2.44) return
    const down = seg(ft, 0.12, 0.6),
      gone = seg(ft, 2.12, 2.44)
    stream.use()
    stream.mat('uPV', cam.PV)
    stream.set('uEye', ...cam.eye)
    stream.set('uDive', dive)
    stream.set('uTime', idle)
    stream.set('uFall', 11.5 * (1 - down * down) - 0.12, 17 * (1 - gone * gone), 0.27, down < 1 ? 0 : 1)
    stream.unit('uRain', 1)
    tube.draw()
  }

  return {
    // Dopasowuje tor wykresu do kształtu ekranu i do napisów, których nie może zasłonić.
    lay: (aspect: number, small: boolean, quiet: Quiet[]) =>
      chart.lay(
        camera({ ft: 0.84, dive: 0, idle: 0, shown: 0, aspect, small, mx: 0, my: 0, hand: 0 }),
        quiet,
      ),
    // Środek wiru na obrazie, w zakresie od -1 do 1.
    eye: (shot: Shot) => project(camera(shot).PV, [0, -sink(shot.ft), 0]),
    // Sam strumień na przezroczystym tle. Trafia na warstwę nad nagłówkiem strony.
    pour(shot: Shot) {
      drawStream(shot, camera(shot))
    },
    draw(shot: Shot) {
      const { ft, dive, idle, aspect } = shot
      const cam = camera(shot)
      const wave = [
        sink(ft),
        lerp(lerp(0.4, 0.62, seg(ft, 2.3, 2.7)), 1.25, smooth(seg(ft, 2.9, 3.5))),
        0.045 * (seg(ft, 0.56, 0.62) - seg(ft, 0.8, 1.2)) + 0.11 * (seg(ft, 2.45, 2.6) - seg(ft, 2.95, 3.5)),
        ft < 2 ? Math.max(0, ft - 0.56) * 3.2 : 0.7 + Math.max(0, ft - 2.45) * 3.2,
      ]
      const wind = track(WIND, ft)[0],
        turn = ft * 0.45 + idle * 0.07
      // Rant monety ucieka poza kadr, a płyn sięga horyzontu.
      const grow = lerp(1, 2.3, smooth(seg(ft, 2.02, 2.34))) + 12.8 * smooth(seg(ft, 2.34, 2.62))
      const common = (p: typeof surface) => {
        p.use()
        p.mat('uPV', cam.PV)
        p.set('uEye', ...cam.eye)
        p.set('uDive', dive)
        p.set('uWind', wind)
        p.set('uTurn', turn)
      }
      gl.enable(gl.DEPTH_TEST)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

      if (grow < 2.6) {
        common(coin)
        coin.unit('uEdge', 0)
        for (let i = 5; i >= 0; i--) {
          const part = i ? plain : bowl
          const m = model(
            i ? [Math.sin(i * 2.4) * 0.34, -1.09 * i, Math.cos(i * 1.7) * 0.22] : [0, 0, 0],
            i * 1.13 - 0.35,
          )
          for (const k of [0, 1, 2, 8, 9, 10]) m[k] *= grow
          coin.mat('uM', m)
          gl.bindVertexArray(part.vao)
          gl.drawArrays(gl.TRIANGLES, 0, part.count)
        }
      }
      common(surface)
      surface.set('uWave', ...wave)
      surface.set('uBend', 0.004 * smooth(seg(ft, 2.3, 3)))
      surface.set('uSize', 3.02 * grow)
      if (ft < 2.3) surface.set('uFog', 900, 1000)
      else surface.set('uFog', 17, 33)
      sea.draw()

      if (ft > 2.4 && ft < 3.21) {
        common(crown)
        crown.set('uCrown', ...track(CROWN, ft))
        collar.draw()
      }

      let count = 0
      const put = (p: Vec3, size: number, kind: number) => {
        if (size > 0.002 && count < MANY) cloud.set([...p, size, kind], count++ * 5)
      }
      const sendBalls = (part: (typeof balls)[number]) => {
        if (!count) return
        gl.bindVertexArray(part.vao)
        gl.bindBuffer(gl.ARRAY_BUFFER, part.each)
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, cloud.subarray(0, count * 5))
        gl.drawArraysInstanced(gl.TRIANGLES, 0, part.count, count)
        count = 0
      }
      if (ft > 2.45) {
        common(ball)
        ball.set('uRight', ...cam.right)
        ball.set('uUp', ...cam.up)
        // Krople na szczytach korony.
        if (ft < 3.2) {
          const [R, H, flare, thick] = track(CROWN, ft)
          for (const [i, t] of crest.entries()) {
            const r = R + flare * 1.2 + 0.03,
              own = 1 + 0.35 * Math.sin(i * 5.1)
            put(
              [Math.cos(t) * r, H + 0.05 * thick, Math.sin(t) * r],
              0.082 * thick * own * smooth(seg(ft, 2.45, 2.6)),
              i % 4 === 2 ? 2 : 1,
            )
          }
          // Kilka odrywa się i leci dalej.
          const k = seg(ft, 2.7, 3.2)
          for (let i = 0; i < 6; i++) {
            const t = i * 1.05 + 0.3,
              r = 1 + k * 2.4
            put(
              [Math.cos(t) * r, 0.6 + k * 1.7 - k * k * 0.9, Math.sin(t) * r],
              0.12 * smooth(seg(k, 0, 0.2)),
              i % 2 ? 1 : 3,
            )
          }
        }
        for (const d of drops) {
          const rise = eout(seg(ft, 2.95 + d.late, 3.75 + d.late))
          if (!rise) continue
          const t = d.turn - ((ft - 3) * 0.9 + idle * 0.1) / (0.6 + d.far * 0.35)
          const bob = Math.sin(idle * 0.7 + d.turn * 5) * 0.05
          put(
            [Math.cos(t) * d.far, (d.high + bob) * rise - 0.004 * d.far * d.far, Math.sin(t) * d.far],
            d.size * smooth(rise),
            d.kind,
          )
        }
        sendBalls(balls[1])
        // Szklana kula z wykresem w środku: wyskakuje z korony i siada w lewym górnym rogu.
        if (ft > 2.58) {
          const phone = aspect < 0.9
          const depth = 7
          const rest = cam.anchor(
            phone ? -0.42 : -0.66,
            (phone ? 0.62 : 0.69) + 0.012 * Math.sin(idle * 0.8),
            depth,
          )
          const out = eio(seg(ft, 2.9, 3.85))
          const jump: Vec3 = [0, lerp(-0.2, 0.95, eout(seg(ft, 2.58, 2.98))), 0]
          const size = lerp(
            lerp(0.12, 0.46, eout(seg(ft, 2.58, 2.98))),
            depth * cam.wide * (phone ? 0.3 : 0.172),
            out,
          )
          // Leci łukiem, najpierw w górę i bliżej kamery.
          const arc = add(mix(jump, rest, out), scale(cam.up, Math.sin(Math.PI * out) * 0.45))
          put(arc, size, 0)
          sendBalls(balls[0])
        }
      }

      if (ft > 2.95) {
        common(object)
        object.unit('uArt', 0)
        object.set('uMood', 1, 1, 1)
        const candle = (p: Vec3, size: number, kind: number, a: number, b: number, c: number) => {
          object.mat('uM', model(p, a, b, c, size))
          gl.bindVertexArray(candles[kind].vao)
          gl.drawArrays(gl.TRIANGLES, 0, candles[kind].count)
        }
        for (const d of debris) {
          const rise = eout(seg(ft, 2.98 + d.late, 3.8 + d.late))
          if (!rise) continue
          const t = d.turn - ((ft - 3) * 0.9 + idle * 0.1) / (0.6 + d.far * 0.35)
          const spin = d.turn * 3 + (ft * 0.8 + idle * 0.16) * d.spin
          candle(
            [Math.cos(t) * d.far, d.high * rise - 0.004 * d.far * d.far, Math.sin(t) * d.far],
            d.size * smooth(rise),
            d.kind,
            spin,
            0.5 * Math.sin(spin * 0.7),
            0.45 * Math.cos(spin * 0.9 + d.turn),
          )
        }
        // Jedna świeca tuż przed obiektywem, jak ziarno kawy w oryginale.
        const near = eout(seg(ft, 3.2, 4.1))
        if (near)
          candle(
            cam.anchor(lerp(1.5, aspect < 0.9 ? 0.78 : 0.84, near), lerp(-1.3, -0.6, near), 2.7),
            0.52,
            1,
            0.7 + idle * 0.12,
            0.35,
            -0.55 + 0.1 * Math.sin(idle * 0.5),
          )
      }
      // Najazd kamery wciąga cały wykres w wir, zanim obiektyw znajdzie się nad płynem.
      const pull = seg(ft, 0.85, 1.42) ** 1.35
      if (pull < 1) {
        common(object)
        object.unit('uArt', 0)
        object.set('uBack', 0.72, 0.69, 0.91)
        chart.draw(cam, shot, pull)
      }
      drawStream(shot, cam)
    },

    // Wstęgi rosną z wiru i mijają obiektyw. Czas t to sekundy ze ścieżki wzorca, od 6,3 do 7,3.
    ribbons(t: number, aspect: number) {
      if (t <= 6.3 || t >= 7.3) return
      const show = smooth(seg(t, 6.3, 6.42)) * (1 - smooth(seg(t, 6.94, 7.25)))
      const Z =
        t < 6.62
          ? lerp(2600, 1150, eout(seg(t, 6.32, 6.62)))
          : t < 6.94
            ? lerp(1150, 700, seg(t, 6.62, 6.94))
            : lerp(700, 380, seg(t, 6.94, 7.3))
      const tall = aspect < 0.9
      const P = perspective(tall ? 50 : 34, aspect, 1, 20000, { rise: -0.2 })
      const out: number[] = []
      BANDS.forEach((band, i) => {
        const a = (band.a * Math.PI) / 180 + (t - 6.6) * 0.35,
          x = Math.cos(a) * (tall ? 0.62 : 1),
          y = Math.sin(a)
        const inner: Vec3 = [x * band.rf, y * band.rf, -Z],
          outer: Vec3 = [x * band.rn, y * band.rn, -(Z + band.dn)]
        const side = scale(
          unit(cross(unit(sub(outer, inner)), unit(scale(add(inner, outer), -0.5)))),
          band.w / 2,
        )
        // Napis zawsze czyta się od lewej i nie stoi na głowie.
        const flip = project(P, outer)[0] < project(P, inner)[0],
          over = project(P, add(inner, side))[1] < project(P, sub(inner, side))[1]
        const [top, bottom] = over ? [rows[i][1], rows[i][0]] : rows[i]
        const [near, far] = flip ? [1, 0] : [0, 1]
        const corners = [
          [...add(inner, side), near, top],
          [...sub(inner, side), near, bottom],
          [...add(outer, side), far, top],
          [...sub(outer, side), far, bottom],
        ]
        for (const k of [0, 1, 2, 1, 3, 2]) out.push(...corners[k])
      })
      ribbon.use()
      ribbon.mat('uP', P)
      ribbon.set('uShow', show)
      ribbon.unit('uBands', 2)
      gl.disable(gl.DEPTH_TEST)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.bindVertexArray(strips.vao)
      gl.bindBuffer(gl.ARRAY_BUFFER, strips.buffer)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(out))
      gl.drawArrays(gl.TRIANGLES, 0, out.length / 5)
    },
  }
}
