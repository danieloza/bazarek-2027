export const crews = [
  'Mokry Suchar',
  'Lewus',
  'Spragno',
  'Karol Kowalczyk',
  'Nitro',
  'Mystek',
  'Ortis',
  'Patiro',
  'Delord',
  'Kubon',
  'Xntentacion',
  'Franio',
]
// Kanał Karola Kowalczyka. To ta sama osoba, więc nazwa też jest zastrzeżona.
export const channel = 'Droga do Wall Street'
export const fold = (s: string) =>
  s
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
