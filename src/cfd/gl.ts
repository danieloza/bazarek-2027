import type { Mat4 } from './math'

// Programy składają się równolegle, dopóki nikt nie pyta o wynik. Pytanie pada więc raz, o wszystkie naraz.
const checks = new WeakMap<WebGL2RenderingContext, (() => void)[]>()
export function settle(gl: WebGL2RenderingContext) {
  for (const check of checks.get(gl) ?? []) check()
  checks.delete(gl)
}

export type Program = ReturnType<typeof program>
// Po dodaniu ostatniego programu trzeba wywołać settle. Dopiero ono zgłasza błędy.
export function program(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  const p = gl.createProgram()!
  const shaders = (
    [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const
  ).map(([type, source]) => {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, '#version 300 es\nprecision highp float;\nprecision highp int;\n' + source)
    gl.compileShader(shader)
    gl.attachShader(p, shader)
    return shader
  })
  gl.linkProgram(p)
  const check = () => {
    if (gl.getProgramParameter(p, gl.LINK_STATUS)) return
    const reasons = [...shaders.map((shader) => gl.getShaderInfoLog(shader)), gl.getProgramInfoLog(p)]
    throw Error(reasons.find(Boolean) || 'Nie udało się przygotować sceny.')
  }
  checks.set(gl, [...(checks.get(gl) ?? []), check])
  const found = new Map<string, WebGLUniformLocation | null>()
  const at = (name: string) => {
    if (!found.has(name)) found.set(name, gl.getUniformLocation(p, name))
    return found.get(name) ?? null
  }
  return {
    use: () => gl.useProgram(p),
    set(name: string, ...v: number[]) {
      if (v.length === 1) gl.uniform1f(at(name), v[0])
      else if (v.length === 2) gl.uniform2f(at(name), v[0], v[1])
      else if (v.length === 3) gl.uniform3f(at(name), v[0], v[1], v[2])
      else gl.uniform4f(at(name), v[0], v[1], v[2], v[3])
    },
    mat: (name: string, m: Mat4) => gl.uniformMatrix4fv(at(name), false, m),
    unit: (name: string, i: number) => gl.uniform1i(at(name), i),
  }
}

// Bryła z listy liczb. sizes to kolejne cechy wierzchołka: położenie, kierunek, kolor itd.
export function shape(gl: WebGL2RenderingContext, data: Float32Array, sizes: number[], usage?: number) {
  const vao = gl.createVertexArray()!,
    buffer = gl.createBuffer()!,
    stride = sizes.reduce((a, b) => a + b)
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, data, usage ?? gl.STATIC_DRAW)
  let start = 0
  sizes.forEach((size, i) => {
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i, size, gl.FLOAT, false, stride * 4, start * 4)
    start += size
  })
  return { vao, buffer, count: data.length / stride }
}

// Siatka od 0 do 1 w obu kierunkach. W powierzchnię, rurę albo koronę układa ją dopiero karta graficzna.
export function grid(gl: WebGL2RenderingContext, columns: number, rows: number) {
  const points = new Float32Array((columns + 1) * (rows + 1) * 2)
  const order = new Uint32Array(columns * rows * 6)
  let i = 0
  for (let y = 0; y <= rows; y++)
    for (let x = 0; x <= columns; x++) {
      points[i++] = x / columns
      points[i++] = y / rows
    }
  i = 0
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < columns; x++) {
      const a = y * (columns + 1) + x,
        b = a + columns + 1
      order.set([a, a + 1, b, a + 1, b + 1, b], i)
      i += 6
    }
  const { vao } = shape(gl, points, [2])
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW)
  return {
    draw() {
      gl.bindVertexArray(vao)
      gl.drawElements(gl.TRIANGLES, order.length, gl.UNSIGNED_INT, 0)
    },
  }
}

export function texture(gl: WebGL2RenderingContext, unit: number, image: HTMLCanvasElement, repeat = false) {
  gl.activeTexture(gl.TEXTURE0 + unit)
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap)
  const sharp = gl.getExtension('EXT_texture_filter_anisotropic')
  if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8)
}

export function sheet(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return { canvas, g: canvas.getContext('2d')! }
}

// Światło studia wspólne dla obu scen: jasny sufit z dwiema lampami, które odbijają się w płynie i metalu.
// uDive to nurkowanie z oryginału: obraz ciemnieje o 38% i nabiera koloru.
export const STUDIO = `
const vec3 LIME=vec3(.64,1.,.125),PINK=vec3(1.,.36,.68),LILAC=vec3(.65,.58,1.),INK=vec3(.010,.009,.018);
uniform vec3 uEye;uniform float uDive;
float panel(vec2 q,vec2 c,vec2 s){vec2 d=abs(q-c)-s;return (1.-smoothstep(-.12,.12,d.x))*(1.-smoothstep(-.12,.12,d.y));}
vec3 env(vec3 d){
  vec3 c=mix(vec3(.08,.06,.17),vec3(.66,.61,.98),smoothstep(-.4,.6,d.y));
  if(d.y>.03){vec2 q=d.xz/d.y;c+=1.8*panel(q,vec2(-.9,-.4),vec2(.6,.95))+1.2*panel(q,vec2(1.35,.2),vec2(.2,1.5));}
  return c;}
vec3 liquid(vec3 c,vec3 N,vec3 V){
  float F=min(.05+.95*pow(1.-max(dot(N,V),0.),5.),.5);
  vec3 R=reflect(-V,N),L=normalize(vec3(-.45,.8,.35));
  return c*(.40+.74*max(dot(N,L),0.))+env(R)*F+vec3(pow(max(dot(R,L),0.),90.)*.5);}
vec4 film(vec3 c,float a){
  c=mix(vec3(dot(c,vec3(.27,.62,.11))),c,1.+.25*uDive)*pow(1.-.38*uDive,2.2);
  return vec4(pow(clamp(c,0.,1.),vec3(.4545))*a,a);}
`

// Zwykła bryła z kolorem w wierzchołkach i opcjonalnym obrazkiem. uMood: światło, obecność (0 to tło), krycie.
export const solid = (gl: WebGL2RenderingContext) =>
  program(
    gl,
    `layout(location=0) in vec3 a;layout(location=1) in vec3 b;layout(location=2) in vec3 c;layout(location=3) in vec2 d;
    uniform mat4 uPV,uM;out vec3 P,N,C;out vec2 T;
    void main(){vec4 p=uM*vec4(a,1.);P=p.xyz;N=mat3(uM)*b;C=c;T=d;gl_Position=uPV*p;}`,
    `${STUDIO}
    in vec3 P,N,C;in vec2 T;uniform sampler2D uArt;uniform vec3 uMood,uBack;out vec4 O;
    void main(){
      vec3 n=normalize(N),V=normalize(uEye-P),R=reflect(-V,n),c=C;
      if(T.x>=0.){vec4 t=texture(uArt,T);c=mix(c,pow(t.rgb/max(t.a,.01),vec3(2.2)),t.a);}
      vec3 L=normalize(vec3(-.42,.62,.68));
      float F=.04+.5*pow(1.-max(dot(n,V),0.),4.);
      vec3 o=c*(.24+.82*max(dot(n,L),0.)+.18*max(n.y,0.))+env(R)*F*.7+vec3(pow(max(dot(R,L),0.),40.)*.22);
      O=film(mix(uBack,o*uMood.x,uMood.y),uMood.z);}`,
  )
