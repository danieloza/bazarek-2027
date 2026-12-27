import { channel, crews, fold } from './model'
import { sample } from './stage'

// Streamer wchodzi przez link wysłany na swój adres, a nie przez platformę.
export const EMAIL = 'E-mail'
// Tylko w trybie pokazowym: zmyślone adresy w domenie .test, która nigdy nie istnieje w sieci.
// W prawdziwym konkursie lista adresów leży na serwerze organizatora i nie trafia do przeglądarki.
export const demoAddress = (team: string) => fold(team).replaceAll(' ', '') + '@streamer.test'
const demoBox = new Map(sample ? crews.map((team) => [demoAddress(team), team]) : [])
export const streamerFor = (address: string) => demoBox.get(address.trim().toLowerCase()) ?? ''
export { reserved } from './reserved'
