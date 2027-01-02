// Serwer gry CFD na Cloudflare: wdrożenie, klucze i nadzór nad rankingiem. Działa z komputera właściciela.
//   npm run serwer wdroz                    buduje stronę i wysyła ją razem z serwerem
//   npm run serwer klucze                   losuje sekret sesji i hasło nadzoru (raz)
//   npm run serwer klucze discord           pyta o klucze platformy i wysyła je prosto na serwer
//   npm run serwer przeglad [2026-12]       czołówka, wiek kont i pary, które grają przeciwnie
//   npm run serwer ukryj 12 | pokaz 12      zdejmuje gracza z rankingu i czatu albo go przywraca
//   npm run serwer wspolny 12 | osobny 12   pozwala na drugie konto na urządzeniu gracza (np. dla brata) albo cofa zgodę
//   npm run serwer czat                     ostatnie wpisy z numerami graczy, zgłoszenia, zablokowani i moderatorzy
//   npm run serwer schowaj 345 | przywroc 345       jeden wpis
//   npm run serwer cisza 12 [dni] | glos 12         odbiera graczowi głos na czacie (zwykle na dobę) albo go oddaje
//   npm run serwer ban 12 | odban 12                ban na czacie i w prywatnych wiadomościach, do odwołania
//   npm run serwer umorz 7                          zgłoszenie nr 7 kończy się bez bana
//   npm run serwer moderator 12 | gracz 12          mianuje moderatora czatu albo go odwołuje
//   npm run serwer wlasciciel 12                    właściciel czatu: moderuje też moderatorów i sam ich mianuje
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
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
function run(command, { input, env } = {}) {
  const done = spawnSync(command, {
    ...{ cwd: path.join(root, 'worker'), shell: true, encoding: 'utf8', input },
    env: { ...process.env, WRANGLER_HIDE_BANNER: 'true', ...env },
    stdio: [input === undefined ? 'inherit' : 'pipe', 'inherit', 'inherit'],
  })
  if (done.status) stop('Polecenie nie powiodło się: ' + command)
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

const [what, which, long] = process.argv.slice(2)
const orders = {
  ukryj: 'Gracz # zniknął z rankingu i z czatu.',
  pokaz: 'Gracz # wrócił do rankingu.',
  wspolny: 'Na urządzeniu gracza # może powstać drugie konto.',
  osobny: 'Na urządzeniu gracza # znowu jest miejsce na jedno konto.',
  schowaj: 'Wpis # zniknął z czatu.',
  przywroc: 'Wpis # wrócił na czat.',
  cisza: 'Gracz # nie może pisać na czacie.',
  glos: 'Gracz # znowu może pisać.',
  ban: 'Gracz # ma bana na czacie.',
  odban: 'Gracz # nie ma już bana.',
  umorz: 'Zgłoszenie # kończy się bez bana.',
  wlasciciel: 'Gracz # jest właścicielem czatu.',
  moderator: 'Gracz # jest moderatorem czatu.',
  gracz: 'Gracz # nie jest już moderatorem.',
}
if (what === 'wdroz') {
  run('npm run build:serwer')
  // Przy pierwszym razie Cloudflare pyta w terminalu o nazwę subdomeny. Adres strony zapisuje do pliku.
  const report = path.join(os.tmpdir(), `wdrozenie-${process.pid}.ndjson`)
  run(tool + ' deploy', { env: { WRANGLER_OUTPUT_FILE_PATH: report } })
  const lines = fs.existsSync(report) ? fs.readFileSync(report, 'utf8').trim().split('\n') : []
  fs.rmSync(report, { force: true })
  const host = lines
    .map((line) => JSON.parse(line))
    .flatMap(({ type, targets }) => (type === 'deploy' && targets) || [])
    .map((target) => target.replace(/^https:\/\//, ''))
    .find((target) => /^[\w.-]+\.workers\.dev$/.test(target))
  if (!host) stop('Nie widzę adresu strony. Sprawdź komunikaty wyżej i uruchom wdrożenie jeszcze raz.')
  const adres = 'https://' + host
  keep({ adres })
  console.log(`\nStrona: ${adres}\nAdresy powrotu do wpisania na platformach:`)
  for (const door of ['discord', 'twitch', 'kick', 'youtube', 'x'])
    console.log(`  ${adres}/api/powrot/${door}`)
} else if (what === 'klucze' && !which) {
  // Nowy sekret sesji wylogowałby wszystkich, a skróty usuniętych kont przestałyby działać.
  if (kept.haslo) stop('Te klucze już są. Żeby zrobić nowe, usuń „haslo” z worker/.nadzor.json.')
  const haslo = randomBytes(32).toString('base64url')
  send({ SESJA: randomBytes(48).toString('base64url'), NADZOR: haslo })
  keep({ haslo })
  console.log('Gotowe: sekret sesji i hasło nadzoru są na serwerze.')
} else if (what === 'klucze') {
  if (!/^(discord|twitch|kick|youtube|x)$/.test(which)) stop('Platformy: discord, twitch, kick, youtube, x.')
  const [id, secret] = await questions(
    `${which}, Client ID: `,
    `${which}, Client Secret (nie widać go podczas wpisywania): `,
  )
  if (!id || !secret) stop('Potrzebne są oba klucze. Nic nie wysłałem.')
  const name = which.toUpperCase()
  send({ [name + '_ID']: id, [name + '_SECRET']: secret })
  console.log(`Gotowe. Przycisk ${which} pojawi się w oknie logowania.`)
} else if (what === 'przeglad') {
  const { runda, gracze, pary, czolowka, ukryci, podobne } = await ask(
    which ? 'przeglad/' + which : 'przeglad',
  )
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
  if (podobne.length) {
    console.log(
      'Konta, które mogą należeć do jednej osoby (łącze i niepotwierdzony adres to tylko poszlaki):',
    )
    console.table(
      podobne.map(({ a, b, nickA, nickB, po }) => ({
        ...{ gracz: a, nick: nickA, drugi: b, 'nick drugiego': nickB },
        // „mail.Twitch” to adres z podłączonej platformy.
        wspólne: po.startsWith('siec')
          ? 'łącze'
          : po.startsWith('mail-')
            ? 'adres e-mail, niepotwierdzony'
            : 'adres e-mail',
      })),
    )
  }
  if (ukryci.length) console.table(ukryci)
} else if (what === 'czat') {
  const { wpisy, moderatorzy, zablokowani, bany, zgloszenia } = await ask('czat')
  const time = (t) => new Date(t).toLocaleString('pl-PL')
  console.table(
    wpisy.map(({ id, gracz, nick, platform, tekst, chwila, zgloszenia, schowany }) => ({
      ...{ wpis: id, kiedy: time(chwila), gracz, nick, platforma: platform, tekst: tekst.slice(0, 80) },
      ...{ zgłoszenia: zgloszenia, schowany: schowany ? 'tak' : '' },
    })),
  )
  console.log('Moderatorzy: ' + (moderatorzy.join(', ') || 'brak'))
  for (const { id, nick, until, by, ai } of zablokowani)
    console.log(
      `${nick} (${id}): ${until ? 'wyciszenie do ' + time(until) : 'ban'}, ${by ? 'moderator ' + by : ai ? 'agent AI' : 'organizator'}`,
    )
  const asked = bany.filter((one) => one.odwolanie)
  if (asked.length) {
    console.log(
      '\nProszą, żeby bana od agenta AI sprawdził człowiek. Cofa go: npm run serwer odban <numer gracza>',
    )
    for (const { gracz, zasada, tekst, odwolanie } of asked)
      console.log(`  gracz ${gracz}, ${time(odwolanie)}, zasada: ${zasada}\n    „${tekst}”`)
  }
  const states = { czeka: 'czeka na agenta AI', ban: 'ban', czysto: 'bez bana', czlowiek: 'DECYDUJESZ TY' }
  if (zgloszenia.length) {
    console.log('\nZgłoszenia. Bez bana: umorz <numer zgłoszenia>. Ban: ban <numer gracza>')
    for (const { id, co, chwila, stan, zasada, od, tekst, glosy } of zgloszenia)
      console.log(
        `  ${id}. ${states[stan]}${zasada ? ' (' + zasada + ')' : ''}, ${co === 'list' ? 'prywatna' : 'czat'}, ${time(chwila)}, ` +
          `autor ${od.nick} (${od.id}), zgłasza ${glosy.map(({ gracz, powod }) => `${gracz}: ${powod}`).join(', ')}\n    „${tekst}”`,
      )
  }
} else if (Object.hasOwn(orders, what ?? '') && /^\d+$/.test(which ?? '') && /^\d*$/.test(long ?? '')) {
  await ask(`${what}/${which}${what === 'cisza' && long ? '?dni=' + long : ''}`, 'POST')
  console.log(orders[what].replace('#', which))
} else
  stop(
    'Użycie: wdroz | klucze [platforma] | przeglad [RRRR-MM] | czat | ukryj, pokaz, wspolny, osobny, cisza, glos, ban, odban, moderator, gracz, wlasciciel <numer gracza> | schowaj, przywroc <numer wpisu> | umorz <numer zgłoszenia>',
  )
