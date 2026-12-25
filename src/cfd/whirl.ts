import { program, settle, shape, STUDIO } from './gl'
import { clamp, eio, lerp, seg, smooth } from './math'
import { MARBLE } from './vortex'

// Wyjście ze strony CFD: płynny rynek zalewa cały ekran, a potem jego oko otwiera się na stronę główną.
const FLOOD = 0.88
const OPEN = 1.15
// Tyle sekund wir najdłużej czeka na stronę główną.
const PATIENCE = 1.6
// Więcej pikseli nic nie daje, bo obraz jest w ciągłym ruchu.
const PIXELS = 2.4e6

type Look = {
  // Środek wiru i wielkości w pikselach ekranu: zasięg płynu, promień oka, cień w lejku i skala wzoru.
  x: number
  y: number
  fill: number
  hole: number
  dark: number
  unit: number
  wind: number
  turn: number
}
type Way = {
  // Miejsce, z którego rozlewa się płyn.
  from: readonly [number, number]
  // Zmienia widok, kiedy płyn zakrywa już cały ekran.
  go: () => void
  // Czy nowy widok ma już swój obraz.
  ready: () => boolean
}
export type Whirl = NonNullable<ReturnType<typeof whirl>>

// Bez WebGL 2 zwraca null.
export function whirl() {
  const canvas = document.createElement('canvas')
  canvas.className = 'whirl'
  canvas.setAttribute('aria-hidden', 'true')
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false })
  if (!gl) return null
  let away = false
  const stop = () => {
    if (away) return
    canvas.remove()
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
  const screen = shape(gl, new Float32Array([-1, -1, 3, -1, -1, 3]), [2])
  const liquid = program(
    gl,
    `layout(location=0) in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`,
    `${STUDIO}${MARBLE}uniform vec2 uMid;uniform vec4 uSize;uniform float uReach;out vec4 O;
    void main(){
      vec2 q=gl_FragCoord.xy-uMid,p=vec2(q.x,-q.y)/uSize.w;
      float r=length(q),n;
      vec3 s=spiral(p),c=paint(p,n);
      // Brzeg ma trzy ramiona, które idą za smugami wzoru.
      float wave=.74+.42*(.5+.5*s.x*(4.*s.x*s.x-3.))+.3*(noise(vec3(s.xy*2.2,s.z*1.4)+5.)-.5);
      float d=min(uSize.x*wave-r,r-uSize.y*wave);
      vec2 g=vec2(dFdx(d),dFdy(d)),m=vec2(dFdx(n),dFdy(n))*uSize.w*.045*smoothstep(.05,.5,r/uSize.w);
      // Odległość od brzegu w pikselach: gładka krawędź, wypukły rant i cień obok płynu.
      float steep=max(length(g),1e-5),px=d/steep,rim=.05*uReach,edge=exp(-max(px,0.)/rim);
      float deep=r/max(uSize.z,1.),pit=exp(-deep*deep);
      vec2 tilt=-g/steep*edge*1.7-m-q/max(r,1.)*pit*deep;
      vec3 N=normalize(vec3(tilt.x,1.,-tilt.y)),V=normalize(vec3(-q.x,uReach*2.8,q.y));
      float shade=.42*exp(min(px,0.)/(rim*1.3));
      O=mix(vec4(vec3(.05,.035,.1)*shade,shade),film(liquid(c*mix(1.,.1,pit),N,V),1.),smoothstep(-.8,.8,px));
    }`,
  )
  function draw(look: Look) {
    const dpr = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(PIXELS / (innerWidth * innerHeight)))
    const [w, h] = [Math.round(innerWidth * dpr), Math.round(innerHeight * dpr)]
    if (canvas.width !== w) canvas.width = w
    if (canvas.height !== h) canvas.height = h
    gl!.viewport(0, 0, w, h)
    liquid.use()
    liquid.set('uMid', look.x * dpr, h - look.y * dpr)
    liquid.set('uSize', look.fill * dpr, look.hole * dpr, look.dark * dpr, look.unit * dpr)
    liquid.set('uReach', Math.hypot(w, h) / 2)
    liquid.set('uWind', look.wind)
    liquid.set('uTurn', look.turn)
    gl!.bindVertexArray(screen.vao)
    gl!.drawArrays(gl!.TRIANGLES, 0, 3)
  }
  let warmed = false

  return {
    stop,
    // Karta graficzna kończy przygotowania dopiero przy pierwszym rysowaniu.
    warm() {
      try {
        settle(gl)
        draw({ x: 0, y: 0, fill: 100, hole: 0, dark: 50, unit: 100, wind: 1, turn: 0 })
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
        warmed = true
      } catch (e) {
        console.warn('CFD:', e)
        stop()
      }
    },
    // Zwraca false, gdy nie ma czym rysować. Wtedy widok zmienia się inaczej.
    leave({ from, go, ready }: Way) {
      if (away) return true
      if (!warmed || gl.isContextLost()) return false
      away = true
      document.body.append(canvas)
      const hold = (e: Event) => e.preventDefault()
      canvas.addEventListener('wheel', hold, { passive: false })
      canvas.addEventListener('touchmove', hold, { passive: false })
      // Zmiana widoku zajmuje stronę na ułamek sekundy. Obrót i zbliżenie całego obrazu prowadzi wtedy sama
      // przeglądarka, więc wir się nie zatrzymuje. Skala rośnie z obrotem tak, żeby nie odsłonić rogów.
      const twist = 0.2,
        cover = 1 + twist * Math.max(innerWidth / innerHeight, innerHeight / innerWidth)
      canvas.animate(
        { transform: ['rotate(0rad) scale(1)', `rotate(${-twist}rad) scale(${cover})`] },
        { duration: 2400, fill: 'forwards' },
      )
      let t = 0,
        last = 0,
        turn = 0,
        changed = 0,
        steady = 0,
        open = 0
      const frame = (now: number) => {
        const gap = last ? (now - last) / 1000 : 0,
          dt = Math.min(0.05, gap)
        last = now
        const W = innerWidth,
          H = innerHeight,
          reach = Math.hypot(W, H) / 2
        t += dt
        if (open) open += dt
        const k = clamp(t / FLOOD),
          out = clamp(open / OPEN),
          mid = smooth(k),
          x = lerp(from[0], W / 2, mid),
          y = lerp(from[1], H / 2, mid)
        // Najdalszy róg. Ramiona płynu sięgają różnie, więc zasięg ma zapas.
        const far = Math.hypot(Math.max(x, W - x), Math.max(y, H - y)) / 0.56
        turn += dt * (lerp(3.4, 0.9, mid) + 3.2 * smooth(seg(out, 0, 0.7)))
        draw({
          x,
          y,
          fill: far * eio(lerp(0.12, 1, k)),
          hole: far * out ** 2.4,
          dark: reach * lerp(0.02, 0.3, smooth(seg(k, 0.3, 1))) * (1 + 2 * out),
          unit: (reach / 3) * lerp(0.4, 1, mid) * (1 + 1.4 * out ** 1.6),
          wind: lerp(1.1, 2.2, mid),
          turn,
        })
        canvas.style.opacity = String(1 - smooth(seg(out, 0.82, 1)))
        if (k === 1 && !changed) {
          changed = now
          go()
        } else if (changed && !open) {
          // Oko otwiera się dopiero, gdy strona główna ma obraz i pierwsze klatki po zmianie idą już równo.
          steady = gap < 0.04 && ready() ? steady + 1 : 0
          if (steady > 1 || now - changed > PATIENCE * 1000) open = 1e-3
        }
        if (out < 1) requestAnimationFrame(frame)
        else {
          away = false
          stop()
        }
      }
      requestAnimationFrame(frame)
      return true
    },
  }
}
