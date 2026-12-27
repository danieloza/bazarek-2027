// Serwer gry CFD na Cloudflare: wdrożenie, klucze i nadzór nad rankingiem. Działa z komputera właściciela.
//   npm run serwer wdroz                    buduje stronę i wysyła ją razem z serwerem
//   npm run serwer klucze                   losuje sekret sesji i hasło nadzoru (raz)
//   npm run serwer klucze discord           pyta o klucze platformy i wysyła je prosto na serwer
//   npm run serwer przeglad [2026-12]       czołówka, wiek kont i pary, które grają przeciwnie
//   npm run serwer ukryj 12 | pokaz 12      zdejmuje gracza z rankingu albo go przywraca
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import { Writable } from 'node:stream'
import { fileURLToPath } from 'node:url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
// Adres serwera i hasło nadzoru. Plik jest poza repozytorium.
const vault = path.join(root, 'worker', '.nadzor.json')
const tool = process.env.WRANGLER || 'npx --yes wrangler@4.177.0'
const kept = fs.existsSync(vault) ? JSON.parse(fs.readFileSync(vault, 'utf8')) : {}
function keep(part) {
  if (fs.existsSync(vault)) fs.chmodSync(vault, 0o600)
  fs.writeFileSync(vault, JSON.stringify(Object.assign(kept, part), null, 2), { mode: 0o600 })
}
const stop = (text) => {
  console.error(text)
  process.exit(1)
}
function run(command, { input, quiet = false } = {}) {
  const done = spawnSync(command, {
    ...{ cwd: path.join(root, 'worker'), shell: true, encoding: 'utf8', input },
    stdio: [input === undefined ? 'inherit' : 'pipe', quiet ? 'pipe' : 'inherit', 'inherit'],
  })
  if (done.status) stop('Polecenie nie powiodło się: ' + command)
  return done.stdout ?? ''
}
// Klucze idą do Cloudflare przez wejście programu, więc nie zostają ani w historii poleceń, ani na dysku.
const send = (secrets) => run(tool + ' secret bulk', { input: JSON.stringify(secrets) })
// Pytania w terminalu. Tajnego klucza nie widać podczas wpisywania, także gdy ktoś wklei oba naraz.
function questions(...texts) {
  let hidden = false
  const output = new Writable({
    write(chunk, _, done) {
      if (!hidden) process.stdout.write(chunk)
      done()
    },
  })
  const line = readline.createInterface({ input: process.stdin, output, terminal: process.stdin.isTTY }),
    answers = []
  const next = () => {
    process.stdout.write(texts[answers.length])
    hidden = /Secret/.test(texts[answers.length])
  }
  return new Promise((done) => {
    line.on('line', (text) => {
      answers.push(text.trim())
      if (hidden) process.stdout.write('\n')
      if (answers.length < texts.length) next()
      else line.close()
    })
    line.on('close', () => done(answers))
    next()
  })
}
async function ask(route, method = 'GET') {
  if (!kept.adres || !kept.haslo) stop('Najpierw `npm run serwer wdroz` i `npm run serwer klucze`.')
  const answer = await fetch(new URL('/api/nadzor/' + route, kept.adres), {
    method,
    headers: { Authorization: 'Bearer ' + kept.haslo, Origin: new URL(kept.adres).origin },
  })
  if (!answer.ok) stop(`Serwer odpowiedział ${answer.status}. Sprawdź adres i hasło w worker/.nadzor.json.`)
  return answer.json()
}

const [what, which] = process.argv.slice(2)
if (what === 'wdroz') {
  run('npm run build:serwer', {})
  const text = run(tool + ' deploy', { quiet: true })
  console.log(text)
  const adres = /https:\/\/[\w.-]+\.workers\.dev/.exec(text)?.[0]
  if (adres) {
    keep({ adres })
    console.log('Adresy powrotu do wpisania na platformach:')
    for (const door of ['discord', 'twitch', 'kick', 'youtube']) console.log(`  ${adres}/api/powrot/${door}`)
  }
} else if (what === 'klucze' && !which) {
  // Nowy sekret sesji wylogowałby wszystkich, a skróty usuniętych kont przestałyby działać.
  if (kept.haslo) stop('Te klucze już są. Żeby zrobić nowe, usuń „haslo” z worker/.nadzor.json.')
  const haslo = randomBytes(32).toString('base64url')
  send({ SESJA: randomBytes(48).toString('base64url'), NADZOR: haslo })
  keep({ haslo })
  console.log('Gotowe: sekret sesji i hasło nadzoru są na serwerze.')
} else if (what === 'klucze') {
  if (!/^(discord|twitch|kick|youtube)$/.test(which)) stop('Platformy: discord, twitch, kick, youtube.')
  const [id, secret] = await questions(
    `${which}, Client ID: `,
    `${which}, Client Secret (nie widać go podczas wpisywania): `,
  )
  if (!id || !secret) stop('Potrzebne są oba klucze. Nic nie wysłałem.')
  const name = which.toUpperCase()
  send({ [name + '_ID']: id, [name + '_SECRET']: secret })
  console.log(`Gotowe. Przycisk ${which} pojawi się w oknie logowania.`)
} else if (what === 'przeglad') {
  const { runda, gracze, pary, czolowka, ukryci } = await ask(which ? 'przeglad/' + which : 'przeglad')
  console.log(`Runda ${runda}, kont: ${gracze}`)
  console.table(
    czolowka.map(({ id, nick, platform, result, trades, tries, wiekKonta }) => ({
      ...{ id, nick, platforma: platform, wynik: result.toFixed(2) + '%', ruchy: trades, podejścia: tries },
      'wiek konta (dni)': wiekKonta ?? 'nieznany',
    })),
  )
  console.log(
    pary.length ? 'Pary, które grały przeciwnie w tej samej chwili:' : 'Żadna para nie grała przeciwnie.',
  )
  if (pary.length) console.table(pary.map(({ a, b, count }) => ({ gracz: a, przeciw: b, razy: count })))
  if (ukryci.length) console.table(ukryci)
} else if ((what === 'ukryj' || what === 'pokaz') && /^\d+$/.test(which ?? '')) {
  await ask(`${what}/${which}`, 'POST')
  console.log(what === 'ukryj' ? `Gracz ${which} zniknął z rankingu.` : `Gracz ${which} wrócił do rankingu.`)
} else stop('Użycie: wdroz | klucze [platforma] | przeglad [RRRR-MM] | ukryj <id> | pokaz <id>')
