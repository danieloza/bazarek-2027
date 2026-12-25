import { settle } from './gl'
import { ring } from './ring'
import { vortex } from './vortex'
import { whirl } from './whirl'

let done = false

// Składa programy scen na boku, kiedy po ekranie rozlewa się jeszcze koło. Przeglądarka je zapamiętuje, więc
// przy pierwszej wizycie ciemny początek strony trwa ćwierć sekundy zamiast całej.
export function prime() {
  if (done) return
  done = true
  const gl = document.createElement('canvas').getContext('webgl2')
  if (!gl) return
  const way = whirl()
  vortex(gl)
  ring(gl)
  setTimeout(() => {
    try {
      settle(gl)
      way?.warm()
    } catch {
      // O kłopocie powie sama strona, gdy będzie składać swoją scenę.
    }
    way?.stop()
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }, 450)
}
