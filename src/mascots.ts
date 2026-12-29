// Ekipy w trybie gościa. Gość widzi wymyślone wyniki całego sezonu, więc prawdziwi streamerzy tam nie grają:
// zastępuje ich dwanaście zmyślonych ekip, a zamiast zdjęć mają maskotki narysowane w kodzie.
// Każda to nazwa, kształt kasku i znak na szybce w kwadracie 100 × 100.
const helmets = {
  round: 'M400 96c140 0 226 92 226 226 0 146-92 232-226 232S174 468 174 322C174 188 260 96 400 96Z',
  hex: 'M400 86 596 178q30 16 30 50v176q0 34-30 50L400 556 204 454q-30-16-30-50V228q0-34 30-50Z',
  square: 'M250 108h300q78 0 78 78v278q0 84-84 84H256q-84 0-84-84V186q0-78 78-78Z',
  crest:
    'M400 60c34 34 82 46 128 60 70 22 100 88 98 178-2 150-100 256-226 256S176 448 174 298c-2-90 28-156 98-178 46-14 94-26 128-60Z',
}
const squads: [name: string, helmet: keyof typeof helmets, sign: string][] = [
  ['Nova', 'round', 'M50 4 61 39 96 50 61 61 50 96 39 61 4 50 39 39Z'],
  ['Falcon', 'crest', 'M2 22 50 46 98 22 82 58 50 92 18 58Z'],
  ['Vertex', 'hex', 'M50 4 90 27v46L50 96 10 73V27Zm0 24L31 39v22l19 11 19-11V39Z'],
  ['Pulse', 'square', 'M12 46h16v46H12Zm24-22h16v68H36Zm24 14h16v54H60Zm24-30h12v84H84Z'],
  ['Onyx', 'hex', 'M24 10h52l22 28-48 54L2 38Zm6 12-13 16h66L70 22Z'],
  ['Comet', 'round', 'M66 8a28 28 0 1 1-18 50L6 94l34-44A28 28 0 0 1 66 8Z'],
  ['Delta', 'crest', 'M50 6 98 92H2Zm0 34L29 78h42Z'],
  ['Pixel', 'square', 'M8 8h36v36H8Zm48 0h36v36H56ZM8 56h36v36H8Zm60 12h24v24H68Z'],
  [
    'Orbit',
    'round',
    'M50 30a20 20 0 1 1 0 40 20 20 0 0 1 0-40ZM50 2a48 48 0 1 1-48 48h10a38 38 0 1 0 38-38Z',
  ],
  ['Quartz', 'hex', 'M50 2 78 50 50 98 22 50Zm0 26L37 50l13 22 13-22Z'],
  [
    'Sonar',
    'square',
    'M6 84A78 78 0 0 1 84 6v14a64 64 0 0 0-64 64Zm28 0a50 50 0 0 1 50-50v14a36 36 0 0 0-36 36Zm30-10a10 10 0 1 1 20 0 10 10 0 0 1-20 0Z',
  ],
  ['Vega', 'crest', 'M50 4 63 38 98 40 70 62 80 96 50 76 20 96 30 62 2 40 37 38Z'],
]
export const guestCrews = squads.map(([name]) => name)

const picture = ([, helmet, sign]: (typeof squads)[number], tone: string) =>
  'data:image/svg+xml,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800"><defs>` +
      `<linearGradient id="a" x1=".1" y1="0" x2=".85" y2="1"><stop stop-color="#fff"/><stop offset=".32" stop-color="#cfc6e6"/><stop offset=".52" stop-color="#7d7596"/><stop offset=".7" stop-color="#e9b7da"/><stop offset="1" stop-color="#4b4560"/></linearGradient>` +
      `<linearGradient id="b" x1="0" y1="0" x2=".6" y2="1"><stop stop-color="#2d2938"/><stop offset="1" stop-color="#0e0d14"/></linearGradient></defs>` +
      // Barki i kołnierz.
      `<path d="M38 800c10-128 84-190 214-222l62-20h172l62 20c130 32 204 94 214 222Z" fill="url(#b)"/>` +
      `<path d="M252 578 400 706l148-128 40 12-188 170-188-170Z" fill="${tone}"/>` +
      `<path d="M304 520h192v62q-96 66-192 0Z" fill="#4b4560"/>` +
      // Kask, szybka i znak ekipy.
      `<path d="${helmets[helmet]}" fill="url(#a)"/><rect x="146" y="272" width="46" height="112" rx="20" fill="#24202e"/><rect x="608" y="272" width="46" height="112" rx="20" fill="#24202e"/>` +
      `<rect x="214" y="196" width="372" height="262" rx="112" fill="#0e0d14"/><rect x="214" y="196" width="372" height="262" rx="112" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="6"/>` +
      `<path d="M262 300q8-66 82-74" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="14" stroke-linecap="round"/>` +
      `<path transform="translate(322 249) scale(1.56)" fill="${tone}" fill-rule="evenodd" d="${sign}"/></svg>`,
  )
// Kolor maskotki to kolor karty jej ekipy, więc szybka świeci tym samym.
export const mascot = (team: string, tone: string) => {
  const src = picture(
    squads.find(([name]) => name === team)!,
    tone,
  )
  return { src, mini: src, face: [0.5, 0.41, 1.45] as [number, number, number] }
}
