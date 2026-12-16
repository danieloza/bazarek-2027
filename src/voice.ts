// „Bajka, zabawa, gra" do lotu loga. Skąd jest nagranie, opisuje research/glos/README.md.
let clip: HTMLAudioElement | undefined
let fading = 0

function rewind(this: HTMLAudioElement) {
  if (this.currentTime) this.currentTime = 0
}

export function prepareVoice() {
  if (clip) return clip
  clip = new Audio('./bajka-zabawa-gra.mp3')
  clip.preload = 'auto'
  // Safari zatrzymuje nagranie przewijane w chwili startu, więc wraca na początek już po odtworzeniu.
  clip.addEventListener('ended', rewind)
  clip.addEventListener('pause', rewind)
  return clip
}

// Raz na kliknięcie, bez pętli. Przeglądarka może odmówić dźwięku, lot jest wtedy niemy.
export function playVoice() {
  const voice = prepareVoice()
  cancelAnimationFrame(fading)
  voice.volume = 1
  if (!voice.paused) voice.currentTime = 0
  voice.play().catch(() => {})
}

export function hushVoice() {
  if (!clip || clip.paused) return
  const voice = clip
  cancelAnimationFrame(fading)
  const fade = () => {
    voice.volume = Math.max(0, voice.volume - 0.09)
    if (voice.volume) fading = requestAnimationFrame(fade)
    else voice.pause()
  }
  fade()
}
