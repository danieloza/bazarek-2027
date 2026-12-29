// Dzika karta w 3D: bryła z zaokrągleniami, folia holograficzna i znak wycięty w karcie.
// W głębi wycięcia spada ten sam kod co w tle sekcji. Bez bibliotek, czysty WebGL2.

import { engrave, type IconName } from './wild-ace-icons'
import { tr } from '../../lang'

export type Face = { big: string; label: string; icon?: IconName }

const W = 1 // szerokość karty w jednostkach sceny
const H = W / 0.705
const THICK = 0.034 // połowa grubości
const TEX_W = 640
const TEX_H = Math.round(TEX_W / 0.705)
export const CANVAS = { x: 2.7, y: 1.62 } // ile razy płótno jest większe od karty

const common = `#version 300 es
precision highp float;
// Kolory dotychczasowej karty, domknięte w pętlę, żeby folia mogła płynąć bez końca.
vec3 foil(float t){
  const vec3 c[6]=vec3[6](vec3(.984,.655,.871),vec3(.898,.808,1.),vec3(.675,.918,.969),vec3(.855,1.,.525),vec3(1.,.863,.529),vec3(1.,.604,.745));
  t=fract(t)*6.; int i=int(t); float f=smoothstep(0.,1.,fract(t));
  return mix(c[i%6],c[(i+1)%6],f);
}
float rnd(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
`
const cardVS = `#version 300 es
layout(location=0) in vec3 pos; layout(location=1) in vec3 nor; layout(location=2) in float part;
uniform mat4 view; uniform mat3 rot; uniform vec3 move; uniform float size;
out vec3 wp; out vec3 n; out vec2 p; flat out float side;
void main(){ vec3 w=rot*(pos*size)+move; wp=w; n=rot*nor; p=pos.xy; side=part; gl_Position=view*vec4(w,1.); }`
const cardFS =
  common +
  `
in vec3 wp; in vec3 n; in vec2 p; flat in float side;
uniform mat3 rot; uniform vec3 eye; uniform float time; uniform float flash; uniform vec2 card;
uniform sampler2D front; uniform sampler2D back; uniform sampler2D code;
out vec4 color;
vec2 uv(vec2 q){ return vec2(q.x/card.x+.5,.5-q.y/card.y); }
vec2 gx,gy; // pochodne liczone raz, bo w gałęziach i pętlach są nieokreślone
float hole(vec2 q){ return textureGrad(front,uv(q),vec2(gx.x,-gx.y)/vec2(card.x,card.y),vec2(gy.x,-gy.y)/vec2(card.x,card.y)).r; }
vec3 rain(vec2 q){
  vec3 sum=vec3(0.);
  for(int i=0;i<3;i++){
    float f=float(i); float s=.052-f*.011; vec2 g=q/s+f*17.3; vec2 cell=floor(g); vec2 in_=fract(g);
    float r=rnd(vec2(cell.x,f+3.)); float speed=mix(3.5,9.,r);
    float fall=fract((cell.y+time*speed)/mix(14.,26.,rnd(vec2(cell.x,f+9.)))+r);
    float glyph=floor(rnd(vec2(cell.x*1.7,cell.y*2.3+floor(time*2.5+r*9.)))*64.);
    vec2 at=(vec2(mod(glyph,8.),floor(glyph/8.))+vec2(in_.x,1.-in_.y))/8.;
    float ink=textureGrad(code,at,gx/s/8.,gy/s/8.).r;
    float tail=pow(1.-fall,3.4);
    sum+=ink*(vec3(.71,.99,.41)*tail+vec3(.9,1.,.8)*smoothstep(.07,.0,fall))*(1.-f*.27);
  }
  return sum;
}
void main(){
  gx=dFdx(p); gy=dFdy(p);
  vec3 N=normalize(n), V=normalize(eye-wp);
  vec3 v=transpose(rot)*V; // patrzenie w układzie karty
  vec3 L=normalize(vec3(-.45,.7,1.1));
  float lit=.62+.36*max(dot(N,L),0.);
  float rim=pow(1.-max(dot(N,V),0.),3.);
  vec3 c;
  if(side>1.5){
    float t=atan(p.y,p.x)/6.2832;
    c=mix(foil(t*2.+v.x*.8+time*.03),vec3(1.),.42)*(.56+.6*max(dot(N,L),0.))+rim*.25;
    float gloss=pow(max(dot(reflect(-L,N),V),0.),26.);
    c+=gloss*.8;
  } else {
    float face=side<.5?1.:-1.;
    vec2 q=p*vec2(face,1.); // tył czytany od swojej strony
    vec2 look=vec2(v.x*face,v.y)/max(abs(v.z),.28);
    float t=dot(q,vec2(.5,-.235))*1.02+.36+dot(look,vec2(.34,-.2));
    // Drobne łuski: każda łapie światło pod innym kątem.
    vec2 g=mat2(.7071,.7071,-.7071,.7071)*q*38.; vec2 id=floor(g); float r=rnd(id);
    vec2 d=fract(g)-.5; float facet=smoothstep(.5,.4,max(abs(d.x),abs(d.y)));
    float a=r*6.2832; float flare=pow(.5+.5*cos(dot(look,vec2(cos(a),sin(a)))*9.+r*40.+time*.5),16.);
    float groove=.5+.5*sin((q.x*.8+q.y)*260.);
    float band=dot(q,normalize(vec2(1.,-.42)))+look.x*.95+.14;
    float sweep=exp(-band*band*26.)+.45*exp(-pow(band-.34,2.)*190.);
    if(side<.5){
      vec3 ink=texture(front,uv(q)).rgb;
      c=foil(t+(r-.5)*.12*facet); c*=c*.35+.72; c*=lit;
      c+=facet*flare*(foil(t+.35)*.16+.13)+(groove-.5)*.03;
      c+=sweep*.15;
      c=mix(c,vec3(.063,.063,.082),ink.g);
      // Wycięcie: ścianki z folii, dno w ciemności.
      if(ink.r>.004){
        const float DEEP=.1; float hit=1.; bool wall=false;
        for(int i=1;i<=14;i++){ float k=float(i)/14.; if(hole(q-look*DEEP*k)<.5){ hit=k; wall=true; break; } }
        vec3 w=foil(t+.5+hit*.12)*mix(.86,.14,hit)*(.7+.5*lit);
        vec2 deep=q-look*.2;
        vec3 floor_=vec3(.024,.026,.036)+rain(deep)*1.15;
        floor_*=mix(.5,1.,smoothstep(.0,.5,hole(q-look*DEEP*1.35)));
        c=mix(c,wall?w:floor_,smoothstep(.35,.65,ink.r));
      }
    } else {
      vec3 ink=texture(back,uv(q)).rgb;
      c=vec3(.075,.073,.1)+foil(t+.4)*.05*facet;
      c+=sweep*foil(t+.2)*.2;
      c=mix(c,foil(t*1.6+r*.1)*(.8+.5*flare)*lit,ink.r);
      c=mix(c,vec3(.816,1.,.388)*(.82+.3*sweep),ink.g);
      c+=facet*flare*.14;
    }
    c+=rim*foil(t+.3)*.7;
  }
  c+=flash*.5*foil(p.y*.4+time*.2);
  color=vec4(min(c,1.),1.);
}`
const glowVS = `#version 300 es
out vec2 q; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); q=p*2.-1.; gl_Position=vec4(q,0.,1.); }`
const glowFS =
  common +
  `
in vec2 q; uniform vec2 half_; uniform vec2 box; uniform float roll; uniform vec2 at; uniform float power; uniform vec2 ring; uniform float time;
out vec4 color;
void main(){
  vec2 p=q*half_-at; float c=cos(roll), s=sin(roll); vec2 l=vec2(c*p.x+s*p.y,-s*p.x+c*p.y);
  vec2 e=abs(l)-box; float d=length(max(e,0.))+min(max(e.x,e.y),0.);
  float a=exp(-max(d,0.)*6.)*.34+exp(-max(d,0.)*2.3)*.13;
  vec3 col=mix(vec3(.63,1.,.36),foil(atan(p.y,p.x)/6.2832+time*.05),.25+.35*clamp(power-1.,0.,1.));
  vec3 sum=col*a*power;
  float r=length(p*vec2(1.,.86));
  float wave=exp(-pow((r-ring.x)*13.,2.))*ring.y;
  sum+=foil(atan(p.y,p.x)/6.2832+ring.x)*wave*.75;
  // Przy krawędzi płótna światło musi zgasnąć do zera, inaczej widać prostokąt.
  vec2 f=smoothstep(vec2(1.),vec2(.62),abs(q)); color=vec4(sum*f.x*f.y,0.);
}`
const sparkVS = `#version 300 es
layout(location=0) in vec4 a; layout(location=1) in vec2 b; uniform mat4 view; uniform float px; out float tone; out float life;
void main(){ gl_Position=view*vec4(a.xyz,1.); gl_PointSize=a.w*px/gl_Position.w; tone=b.x; life=b.y; }`
const sparkFS =
  common +
  `
in float tone; in float life; out vec4 color;
void main(){ vec2 p=abs(gl_PointCoord*2.-1.); float star=max(0.,1.-pow(p.x,.5)-pow(p.y,.5)); float dot_=exp(-dot(p,p)*9.);
  vec3 c=mix(foil(tone),vec3(1.),star*.7)*(star*2.4+dot_*.5)*life; color=vec4(c,0.); }`

// Kolejne obwódki karty od przodu do tyłu, z fazą na krawędzi, która łapie światło.
function shape() {
  const bevel = 0.014
  const rings = [
    { inset: bevel, z: THICK, out: 0.25, up: 1 },
    { inset: bevel * 0.3, z: THICK - bevel * 0.3, out: 0.75, up: 0.75 },
    { inset: 0, z: THICK - bevel, out: 1, up: 0.1 },
    { inset: 0, z: -THICK + bevel, out: 1, up: -0.1 },
    { inset: bevel * 0.3, z: -THICK + bevel * 0.3, out: 0.75, up: -0.75 },
    { inset: bevel, z: -THICK, out: 0.25, up: -1 },
  ]
  const R = 0.088
  const points = (inset: number) => {
    const list: number[][] = []
    for (let corner = 0; corner < 4; corner++) {
      const cx = (corner === 0 || corner === 3 ? 1 : -1) * (W / 2 - R)
      const cy = (corner < 2 ? 1 : -1) * (H / 2 - R)
      for (let i = 0; i <= 14; i++) {
        const a = ((corner + i / 14) * Math.PI) / 2
        list.push([cx + Math.cos(a) * (R - inset), cy + Math.sin(a) * (R - inset), Math.cos(a), Math.sin(a)])
      }
    }
    return list
  }
  const data: number[] = []
  const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, part: number) =>
    data.push(x, y, z, nx, ny, nz, part)
  for (const [z, part] of [
    [THICK, 0],
    [-THICK, 1],
  ]) {
    const list = points(bevel)
    const nz = part ? -1 : 1
    for (let i = 0; i < list.length; i++) {
      const a = list[i]
      const b = list[(i + 1) % list.length]
      const [first, second] = part ? [b, a] : [a, b]
      put(0, 0, z, 0, 0, nz, part)
      put(first[0], first[1], z, 0, 0, nz, part)
      put(second[0], second[1], z, 0, 0, nz, part)
    }
  }
  for (let k = 0; k < rings.length - 1; k++) {
    const [r, s] = [rings[k], rings[k + 1]]
    const [a, b] = [points(r.inset), points(s.inset)]
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length
      const corner = (list: number[][], ring: typeof r, at: number) => {
        const [x, y, nx, ny] = list[at]
        const len = Math.hypot(ring.out, ring.up)
        put(x, y, ring.z, (nx * ring.out) / len, (ny * ring.out) / len, ring.up / len, 2)
      }
      corner(a, r, i)
      corner(b, s, i)
      corner(b, s, j)
      corner(a, r, i)
      corner(b, s, j)
      corner(a, r, j)
    }
  }
  return new Float32Array(data)
}

const sheet = (w: number, h: number) => {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const x = canvas.getContext('2d')!
  x.fillStyle = '#000'
  x.fillRect(0, 0, w, h)
  x.globalCompositeOperation = 'lighter'
  return x
}
const star = (x: CanvasRenderingContext2D, cx: number, cy: number, r: number) => {
  x.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const q = i % 2 ? r * 0.4 : r
    x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q)
  }
  x.fill()
}
const logo = (x: CanvasRenderingContext2D, cx: number, cy: number, s: number) => {
  x.save()
  x.translate(cx, cy)
  x.scale(s, s)
  x.translate(-21, -15)
  x.lineWidth = 5.6
  x.lineJoin = x.lineCap = 'round'
  x.stroke(new Path2D('M4 26 16 11l8 10L38 4m-13 1 13-1-.5 13'))
  x.restore()
}
const frame = (x: CanvasRenderingContext2D, inset: number, width: number) => {
  x.lineWidth = width
  x.beginPath()
  x.roundRect(inset, inset, TEX_W - inset * 2, TEX_H - inset * 2, 56 - inset * 0.75)
  x.stroke()
}

// Czerwony kanał to wycięcie, zielony to nadruk.
export function drawFront({ big, label, icon }: Face) {
  const x = sheet(TEX_W, TEX_H)
  x.fillStyle = x.strokeStyle = '#0f0'
  frame(x, 24, 3.2)
  star(x, 78, 84, 31)
  star(x, TEX_W - 78, TEX_H - 84, 31)
  x.font = '700 27px "Space Mono", monospace'
  x.textBaseline = 'middle'
  x.textAlign = 'left'
  x.fillText(label.toUpperCase(), 54, TEX_H - 82)
  x.fillStyle = '#f00'
  x.textAlign = 'center'
  x.textBaseline = 'alphabetic'
  const words = big.length > 9 && big.includes(' ') ? split(big) : [big]
  const measure = 200
  // Z ikoną napis schodzi na dół i maleje. W monecie symbol jest już w środku.
  const inside = icon === 'coin'
  // Im dłuższa nazwa, tym mniejsza ikona.
  const [side, high, area] = !icon
    ? [0, 0, { top: 0, height: TEX_H }]
    : inside
      ? [470, (TEX_H - 470) / 2, { top: 0, height: 0 }]
      : words.length > 2
        ? [290, 122, { top: 440, height: 340 }]
        : words.length > 1
          ? [340, 130, { top: 500, height: 262 }]
          : [400, 136, { top: 566, height: 176 }]
  if (icon) engrave(x, icon, inside ? big : '', (TEX_W - side) / 2, high, side)
  x.globalCompositeOperation = 'lighter'
  if (inside) return x.canvas
  x.font = `400 ${measure}px Anton, Impact, sans-serif`
  const widest = Math.max(...words.map((w) => x.measureText(w).width))
  const size = Math.min(
    big === '?' ? 560 : 400,
    (measure * (TEX_W - 118)) / widest,
    (icon ? area.height : 620) / (words.length * 1.06),
  )
  x.font = `400 ${size}px Anton, Impact, sans-serif`
  const box = x.measureText(words[0])
  const cap = box.actualBoundingBoxAscent
  const step = size * 1.04
  const top =
    area.top + area.height / 2 - (cap + step * (words.length - 1)) / 2 - (big === '?' || icon ? 0 : 8)
  words.forEach((word, i) => x.fillText(word, TEX_W / 2, top + cap + step * i))
  return x.canvas
}
function split(text: string) {
  const words = text.split(' ')
  const lines = ['']
  const target = Math.max(8, text.length / 3)
  for (const word of words) {
    const last = lines.length - 1
    if (lines[last] && (lines[last] + ' ' + word).length > target && lines.length < 4) lines.push(word)
    else lines[last] = (lines[last] + ' ' + word).trim()
  }
  return lines
}
// Czerwony kanał to folia, zielony to kwasowa zieleń.
function drawBack() {
  const x = sheet(TEX_W, TEX_H)
  x.strokeStyle = x.fillStyle = '#f00'
  frame(x, 24, 4)
  x.save()
  x.beginPath()
  x.roundRect(40, 40, TEX_W - 80, TEX_H - 80, 26)
  x.clip()
  x.translate(TEX_W / 2, TEX_H / 2)
  x.lineWidth = 1.7
  // Giloszowa rozeta jak na banknocie.
  for (let k = 0; k < 15; k++) {
    x.beginPath()
    for (let i = 0; i <= 360; i++) {
      const a = (i / 180) * Math.PI
      const r = 150 + k * 23 + Math.sin(a * 10 + k * 0.42) * (15 + k * 1.5)
      x.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    x.stroke()
  }
  x.restore()
  x.globalCompositeOperation = 'source-over'
  x.fillStyle = '#000'
  x.beginPath()
  x.arc(TEX_W / 2, TEX_H / 2, 134, 0, 7)
  x.fill()
  for (const y of [112, TEX_H - 112]) x.fillRect(150, y - 33, TEX_W - 300, 66)
  x.strokeStyle = x.fillStyle = '#f00'
  x.lineWidth = 5
  x.beginPath()
  x.arc(TEX_W / 2, TEX_H / 2, 134, 0, 7)
  x.stroke()
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  x.font = '400 52px Anton, Impact, sans-serif'
  x.fillText(tr('DZIKA KARTA'), TEX_W / 2, 114)
  x.save()
  x.translate(TEX_W / 2, TEX_H - 112)
  x.rotate(Math.PI)
  x.fillText(tr('DZIKA KARTA'), 0, 2)
  x.restore()
  x.strokeStyle = '#0f0'
  logo(x, TEX_W / 2 + 2, TEX_H / 2 + 4, 4.3)
  return x.canvas
}
function drawCode() {
  const x = sheet(512, 512)
  const signs = '0123456789ABCDEFGHKMNPRSTUWXYZ$%&#@+=?<>{}[]/*₿€¥£zł↑↓▲▼ΔΣπ∞≈±!:;|'
  x.fillStyle = '#f00'
  x.font = '700 50px "Space Mono", monospace'
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  for (let i = 0; i < 64; i++) x.fillText(signs[i % signs.length], (i % 8) * 64 + 32, (i >> 3) * 64 + 34)
  return x.canvas
}

type Spark = { p: number[]; v: number[]; age: number; life: number; size: number; tone: number }

export type Pose = {
  yaw: number
  pitch: number
  roll: number
  x: number
  y: number
  size: number
  spin: number // prędkość obrotu, rozświetla poświatę
  flash: number
  ring: [number, number]
}

export function createAce(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true })
  if (!gl) return null
  const build = (vs: string, fs: string) => {
    const program = gl.createProgram()!
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost())
        throw Error(gl.getShaderInfoLog(shader) || 'shader')
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    const cache = new Map<string, WebGLUniformLocation | null>()
    const at = (name: string) => {
      if (!cache.has(name)) cache.set(name, gl.getUniformLocation(program, name))
      return cache.get(name)!
    }
    return { program, at }
  }
  const card = build(cardVS, cardFS)
  const glow = build(glowVS, glowFS)
  const spark = build(sparkVS, sparkFS)

  const aniso = gl.getExtension('EXT_texture_filter_anisotropic')
  const texture = (unit: number) => {
    const t = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8)
    return (source: HTMLCanvasElement) => {
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source)
      gl.generateMipmap(gl.TEXTURE_2D)
    }
  }
  const setFront = texture(0)
  const setBack = texture(1)
  const setCode = texture(2)
  setBack(drawBack())
  setCode(drawCode())

  const mesh = shape()
  const body = gl.createVertexArray()
  gl.bindVertexArray(body)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW)
  ;[3, 3, 1].forEach((n, i) => {
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i, n, gl.FLOAT, false, 28, [0, 12, 24][i])
  })
  const MAX = 150
  const dust = gl.createVertexArray()
  const dustBuffer = gl.createBuffer()
  const dustData = new Float32Array(MAX * 6)
  gl.bindVertexArray(dust)
  gl.bindBuffer(gl.ARRAY_BUFFER, dustBuffer)
  gl.bufferData(gl.ARRAY_BUFFER, dustData.byteLength, gl.DYNAMIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0)
  gl.enableVertexAttribArray(1)
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 16)
  const none = gl.createVertexArray()

  // Kamera ustawiona tak, żeby karta w spoczynku miała dokładnie rozmiar przycisku pod spodem.
  const DIST = 4.2
  const halfX = (W * CANVAS.x) / 2
  const halfY = (H * CANVAS.y) / 2
  const near = 1
  const far = 12
  // prettier-ignore
  const view = new Float32Array([
    DIST / halfX, 0, 0, 0,
    0, DIST / halfY, 0, 0,
    0, 0, -(far + near) / (far - near), -1,
    0, 0, (DIST * (far + near) - 2 * far * near) / (far - near), DIST,
  ])
  const sparks: Spark[] = []
  const rotation = ({ yaw, pitch, roll }: Pose) => {
    const [cy, sy, cx, sx, cz, sz] = [yaw, pitch, roll].flatMap((a) => [Math.cos(a), Math.sin(a)])
    // Najpierw obrót wokół własnej osi, potem pochylenie i przechył. Kolumnami.
    // prettier-ignore
    const m = [
      cz * cy - sz * sx * sy, sz * cy + cz * sx * sy, -cx * sy,
      -sz * cx, cz * cx, sx,
      cz * sy + sz * sx * cy, sz * sy - cz * sx * cy, cx * cy,
    ]
    return new Float32Array(m)
  }

  return {
    gl,
    setFront,
    emit(pose: Pose, count: number, power: number) {
      const m = rotation(pose)
      for (let i = 0; i < count && sparks.length < MAX; i++) {
        const side = Math.random() < 0.5 ? -1 : 1
        const u = (side * W) / 2
        const h = (Math.random() - 0.5) * H
        const p = [0, 1, 2].map((k) => (m[k] * u + m[3 + k] * h) * pose.size)
        p[0] += pose.x
        p[1] += pose.y
        const away = side * power * (0.35 + Math.random() * 0.9)
        sparks.push({
          p,
          v: [
            m[0] * away + m[6] * away * 0.5 + (Math.random() - 0.5) * 0.5,
            m[1] * away + (Math.random() - 0.2) * 0.9,
            m[2] * away * 0.4,
          ],
          age: 0,
          life: 0.55 + Math.random() * 1,
          size: 0.035 + Math.random() ** 2 * 0.12,
          tone: Math.random(),
        })
      }
    },
    draw(pose: Pose, time: number, dt: number) {
      const box = canvas.getBoundingClientRect()
      const scale = Math.min(devicePixelRatio || 1, 2)
      const [w, h] = [Math.round(box.width * scale), Math.round(box.height * scale)]
      if (!w || !h) return
      if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h]
      gl.viewport(0, 0, w, h)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.disable(gl.CULL_FACE)

      gl.useProgram(glow.program)
      gl.bindVertexArray(none)
      gl.uniform2f(glow.at('half_'), halfX, halfY)
      const flat = Math.abs(Math.cos(pose.yaw)) * (W / 2) + Math.abs(Math.sin(pose.yaw)) * THICK
      gl.uniform2f(glow.at('box'), flat * pose.size * 0.94, (H / 2) * pose.size * 0.94)
      gl.uniform1f(glow.at('roll'), pose.roll)
      gl.uniform2f(glow.at('at'), pose.x, pose.y)
      gl.uniform1f(glow.at('power'), 1 + Math.min(1.5, Math.abs(pose.spin) * 0.085) + pose.flash)
      gl.uniform2f(glow.at('ring'), ...pose.ring)
      gl.uniform1f(glow.at('time'), time)
      gl.drawArrays(gl.TRIANGLES, 0, 3)

      gl.enable(gl.CULL_FACE)
      gl.useProgram(card.program)
      gl.bindVertexArray(body)
      gl.uniformMatrix4fv(card.at('view'), false, view)
      gl.uniformMatrix3fv(card.at('rot'), false, rotation(pose))
      gl.uniform3f(card.at('move'), pose.x, pose.y, 0)
      gl.uniform1f(card.at('size'), pose.size)
      gl.uniform3f(card.at('eye'), 0, 0, DIST)
      gl.uniform2f(card.at('card'), W, H)
      gl.uniform1f(card.at('time'), time)
      gl.uniform1f(card.at('flash'), pose.flash)
      gl.uniform1i(card.at('front'), 0)
      gl.uniform1i(card.at('back'), 1)
      gl.uniform1i(card.at('code'), 2)
      gl.drawArrays(gl.TRIANGLES, 0, mesh.length / 7)
      gl.disable(gl.CULL_FACE)

      let n = 0
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i]
        s.age += dt
        if (s.age > s.life) {
          sparks.splice(i, 1)
          continue
        }
        const drag = Math.exp(-dt * 1.9)
        s.v[1] -= dt * 0.75
        for (let k = 0; k < 3; k++) {
          s.v[k] *= drag
          s.p[k] += s.v[k] * dt
        }
        const left = 1 - s.age / s.life
        const twinkle = 0.65 + 0.35 * Math.sin(s.age * 21 + s.tone * 40)
        dustData.set([...s.p, s.size * (0.5 + left * 0.7), s.tone, left * twinkle], n++ * 6)
      }
      if (!n) return
      gl.useProgram(spark.program)
      gl.bindVertexArray(dust)
      gl.bindBuffer(gl.ARRAY_BUFFER, dustBuffer)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, dustData, 0, n * 6)
      gl.uniformMatrix4fv(spark.at('view'), false, view)
      gl.uniform1f(spark.at('px'), (h / (2 * halfY)) * DIST)
      gl.blendFunc(gl.ONE, gl.ONE)
      gl.drawArrays(gl.POINTS, 0, n)
    },
  }
}
