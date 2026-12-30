import { charts, zones } from './charts3d'
import { words } from '../../lang'
import { BULL } from '../../demo'

// Każde hasło czyta się w języku strony, a obraz z hasłami rysuje się od nowa po jego zmianie (Hero.tsx).
export const WORDS = words(['BAZAREK', 'BAJKA', 'ZABAWA', 'GRA'])
// Miejsca na osi intro: odstęp między hasłami, ostatnie hasło i koniec po dwóch panelach.
// Zmiana liczby haseł wymaga też nowej wysokości .track w hero.css: 400svh (na telefonie 320svh) × END + 100svh.
export const STEP = 0.14
export const LAST = STEP * (WORDS.length - 1)
export const END = LAST + 0.44
export const settle = (x) => x * x * x * (x * (6 * x - 15) + 10)
// Które hasło jest na środku, np. 1.5 to połowa drogi z drugiego do trzeciego.
export function centered(s) {
  const k = Math.min(1, Math.max(0, s / LAST)) * (WORDS.length - 1),
    i = Math.min(WORDS.length - 2, Math.floor(k))
  return i + settle(k - i)
}
export function paint(cv, gl, calm) {
  const SKY = './sky.webp',
    STILL = BULL
  if (gl.getParameter(gl.MAX_TEXTURE_SIZE) < 4096) return
  let imageAspect = 1,
    closed = false,
    stale = true,
    taken = [],
    ready = false,
    mx = 0,
    my = 0
  const GAP = 5,
    RADIUS = 9,
    CAM = 11,
    FOCAL = 8.14
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
  const smooth = (a, b, x) => {
      x = clamp((x - a) / (b - a))
      return x * x * (3 - 2 * x)
    },
    ease = settle

  function program(vs, fs, names) {
    const sh = (t, s) => {
      const o = gl.createShader(t)
      gl.shaderSource(o, '#version 300 es\nprecision highp float;\n' + s)
      gl.compileShader(o)
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o))
      return o
    }
    const p = gl.createProgram()
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs))
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs))
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p))
    const u = {}
    names.forEach((n) => (u[n] = gl.getUniformLocation(p, n)))
    return { p, u }
  }
  const QUAD = 'out vec2 v;void main(){vec2 c=vec2((gl_VertexID<<1)&2,gl_VertexID&2);v=c;gl_Position=vec4(c*2.-1.,0,1);}'
  const skyP = program(
    QUAD,
    `in vec2 v;uniform sampler2D T;uniform vec3 C;out vec4 O;
  void main(){vec2 uv=vec2(.5)+(v-.5)*C.xy;uv.y=1.-uv.y;uv.x+=C.z;O=textureLod(T,uv,1.6);}`,
    ['T', 'C'],
  )
  const wordP = program(
    `layout(location=0) in vec2 a;uniform vec4 W;uniform vec4 B;uniform float A;uniform vec3 L;out vec2 v;
  void main(){
    float t=(a.x-.5)*W.x+W.y;
    float th=clamp(t/${RADIUS.toFixed(1)},-1.45,1.45);
    float x=${RADIUS.toFixed(1)}*sin(th),z=${RADIUS.toFixed(1)}*(1.-cos(th))*.82;
    float y=(a.y-.5)*L.x*W.z+L.y-L.z-3.6*pow(smoothstep(1.45,8.,t),1.25)-.009*t*t;
    v=vec2(mix(B.x,B.z,a.x),mix(B.w,B.y,a.y));
    gl_Position=vec4(x*${FOCAL.toFixed(2)}/A,y*${FOCAL.toFixed(2)},0.,${CAM.toFixed(1)}-z);
  }`,
    `in vec2 v;uniform sampler2D T;out vec4 O;void main(){float a=texture(T,v).a;O=vec4(vec3(.043,.043,.063)*a,a);}`,
    ['W', 'B', 'A', 'L', 'T'],
  )
  const dotP = program(
    `layout(location=0) in vec3 a;uniform float S,H,P;
  void main(){float y=fract(a.y+S*.012*(.4+a.z))*2.3-1.15;float x=fract(a.x+H*.004)*2.4-1.2+.03*sin(S*.2+a.z*9.);
    gl_Position=vec4(x,y,0,1);gl_PointSize=(5.+a.z*24.)*P;}`,
    `out vec4 O;void main(){O=vec4(smoothstep(.5,.1,length(gl_PointCoord-.5))*.62);}`,
    ['S', 'H', 'P'],
  )
  const bullP = program(
    `uniform mat3 M;out vec2 v;void main(){vec2 c=vec2((gl_VertexID<<1)&2,gl_VertexID&2);if(gl_VertexID==3)c=vec2(2,2);c*=.5;v=vec2(c.x,1.-c.y);gl_Position=vec4((M*vec3(c-.5,1.)).xy,0,1);}`,
    `in vec2 v;uniform sampler2D T;uniform float time;out vec4 O;void main(){
    vec4 c=texture(T,v);
    float metal = smoothstep(.44, .98, dot(c.rgb,vec3(.23,.59,.18)));
    float gleam = pow(max(0.,cos((v.x+.43*v.y)*5.-time)),14.);
    c.rgb+=vec3(.20,.17,.23)*gleam*metal;
    O=vec4(c.rgb*c.a,c.a);}`,
    ['M', 'T', 'time'],
  )

  // word atlas: one row per word, cut to its measured width
  const ROW = 512,
    EM = 440,
    atlas = document.createElement('canvas')
  atlas.width = 4096
  atlas.height = ROW * WORDS.length
  let layout = []
  function drawAtlas() {
    const x = atlas.getContext('2d')
    x.clearRect(0, 0, atlas.width, atlas.height)
    x.font = `${EM}px Anton`
    x.textBaseline = 'alphabetic'
    x.fillStyle = '#000'
    x.textAlign = 'left'
    x.letterSpacing = '5px'
    let c = 0
    layout = []
    WORDS.forEach((w, i) => {
      const m = x.measureText(w).width + 16
      x.fillText(w, 8, i * ROW + EM * 0.98 + 6)
      const uW = (m / EM) * 0.86
      layout.push({
        len: uW,
        c: c + uW / 2,
        u: m / atlas.width,
        top: i / WORDS.length,
        bot: (i + 1) / WORDS.length,
      })
      c += uW + GAP
    })
  }
  const tex = (unit, filter) => {
    const t = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    return t
  }
  const tSky = tex(0, gl.LINEAR_MIPMAP_LINEAR),
    tWords = tex(1, gl.LINEAR_MIPMAP_LINEAR),
    tBull = tex(2, gl.LINEAR)
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array([0, 255, 0, 255]),
  )
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic')
  function load(url) {
    return new Promise((r) => {
      const i = new Image()
      i.onload = () => r(i)
      i.onerror = () => r(null)
      i.src = url
    })
  }

  const cols = 56,
    ribbon = new Float32Array((cols + 1) * 4)
  for (let i = 0; i <= cols; i++) {
    ribbon.set([i / cols, 0, i / cols, 1], i * 4)
  }
  const vaoW = gl.createVertexArray()
  gl.bindVertexArray(vaoW)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, ribbon, gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  const dots = []
  let sd = 7
  const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 30; i++) dots.push(rnd(), rnd(), rnd())
  const vaoD = gl.createVertexArray()
  gl.bindVertexArray(vaoD)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(dots), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0)
  const vaoE = gl.createVertexArray()
  const drawCharts = charts(gl, program)

  let W = 1,
    H = 1,
    dpr = 1,
    asp = 1
  function size() {
    dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(3000000 / (cv.clientWidth * cv.clientHeight)))
    W = Math.round(cv.clientWidth * dpr)
    H = Math.round(cv.clientHeight * dpr)
    cv.width = W
    cv.height = H
    asp = W / H
    gl.viewport(0, 0, W, H)
    stale = true
  }

  function draw(s, sec) {
    const n = WORDS.length,
      span = LAST,
      k = clamp(s / span) * (n - 1),
      i = Math.min(n - 2, Math.floor(k)),
      f = k - i
    const c0 = layout[i].c,
      c1 = layout[i + 1].c,
      head = c0 + (c1 - c0) * ease(f)
    const sink = ease(smooth(span + 0.015, span + 0.105, s)) * 6
    const grow = ease(smooth(span + 0.08, span + 0.22, s)),
      side = smooth(span + 0.095, span + 0.175, s) - 2 * smooth(span + 0.293, span + 0.365, s)
    // sky
    gl.disable(gl.BLEND)
    gl.useProgram(skyP.p)
    gl.bindVertexArray(vaoE)
    gl.uniform1i(skyP.u.T, 0)
    const ca = asp / (16 / 9),
      fx = ca > 1 ? 1 : ca,
      fy = ca > 1 ? 1 / ca : 1
    gl.uniform3f(skyP.u.C, fx * 0.92, fy * 0.92, s * 0.025 + 0.015 * Math.sin(sec * 0.08))
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    // points
    gl.useProgram(dotP.p)
    gl.bindVertexArray(vaoD)
    gl.uniform1f(dotP.u.S, sec)
    gl.uniform1f(dotP.u.H, head * 0.1 + s * 4)
    gl.uniform1f(dotP.u.P, dpr * Math.min(1.3, cv.clientHeight / 980))
    gl.drawArrays(gl.POINTS, 0, 30)
    if (stale) taken = zones(cv.parentElement)
    stale = false
    drawCharts(sec, (head - layout[0].c) * 0.1 + s * 4, cv.clientWidth, cv.clientHeight, taken, mx, my)
    // words
    gl.useProgram(wordP.p)
    gl.bindVertexArray(vaoW)
    gl.uniform1i(wordP.u.T, 1)
    gl.uniform1f(wordP.u.A, asp)
    const hs = Math.min(asp * 0.72, 1.52)
    gl.uniform3f(wordP.u.L, asp < 1 ? hs * 1.22 : hs, asp < 0.68 ? 0.41 : asp < 1 ? 0.32 : 0.27, sink)
    layout.forEach((w) => {
      const t = w.c - head
      if (Math.abs(t) > 24) return
      gl.uniform4f(wordP.u.W, 3.18 * hs, t * hs, Math.min(1.13, 3.18 / w.len), 0)
      gl.uniform4f(wordP.u.B, 0, w.top, w.u, w.bot)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, (cols + 1) * 2)
    })
    // Chromed bull, foreground pass
    gl.useProgram(bullP.p)
    gl.bindVertexArray(vaoE)
    gl.uniform1i(bullP.u.T, 2)
    gl.uniform1f(bullP.u.time, sec * 1.1 + s * 14)
    const phone = asp < 1
    const h =
        Math.min(phone ? 0.315 : 0.55, asp * (asp < 0.68 ? 0.63 : phone ? 0.48 : 0.31)) * (1 + grow * 0.3),
      w = (h * imageAspect) / asp
    const roll = 0.06 * Math.sin(s * 16) + 0.022 * Math.sin(sec * 0.7) + mx * 0.034,
      co = Math.cos(roll),
      si = Math.sin(roll)
    const ox = mx * 0.026 + (phone ? 0 : side * 0.42) - 0.03,
      oy =
        (phone ? -0.035 : -0.015) + 0.022 * Math.sin(sec * 1.05) + my * 0.024 + grow * (phone ? 0.37 : 0.04)
    gl.uniformMatrix3fv(bullP.u.M, false, [
      w * 2 * co,
      w * 2 * si * asp,
      0,
      (-h * 2 * si) / asp,
      h * 2 * co,
      0,
      ox,
      oy,
      1,
    ])
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }
  Promise.all([load(SKY), load(STILL), document.fonts.load(`${EM}px Anton`, WORDS.join(''))]).then(
    ([sky, still]) => {
      if (closed || !sky || !still) return
      imageAspect = still.naturalWidth / still.naturalHeight
      drawAtlas()
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, tSky)
      if (sky) {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sky)
        gl.generateMipmap(gl.TEXTURE_2D)
      }
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, tWords)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas)
      gl.generateMipmap(gl.TEXTURE_2D)
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8)
      if (still) {
        gl.activeTexture(gl.TEXTURE2)
        gl.bindTexture(gl.TEXTURE_2D, tBull)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, still)
      }

      size()
      ready = true
    },
  )
  return {
    resize: size,
    // Napisy intro zmieniły się albo przesunęły, więc wykresy mają je zmierzyć od nowa.
    settle() {
      stale = true
    },
    frame(s, t, x, y) {
      if (!ready || gl.isContextLost()) return
      mx = x
      my = y
      draw(s, t)
      cv.style.opacity = '1'
    },
    stop() {
      closed = true
      // Zwalniamy kartę graficzną tylko wtedy, gdy płótno naprawdę znika ze strony.
      if (!cv.isConnected) gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
