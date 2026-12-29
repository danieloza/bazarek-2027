import { fold } from '../names'
import type { ChatActName } from './wire'
import { tr, words } from '../lang'

// Komendy jak na Twitchu. rank: kto ich używa (1 moderator, 2 właściciel czatu), nick: czy pierwszy jest nick.
type Command = { name: string; args?: string; text: string; rank?: number; nick?: boolean }
export const commands: Command[] = words([
  { name: 'w', args: 'nick tekst', text: 'Prywatna wiadomość', nick: true },
  { name: 'me', args: 'tekst', text: 'Wpis w kolorze nicka' },
  { name: 'timeout', args: 'nick 10m', text: 'Wycisza: 30s, 10m, 1h, 7d', rank: 1, nick: true },
  { name: 'untimeout', args: 'nick', text: 'Cofa wyciszenie', rank: 1, nick: true },
  { name: 'ban', args: 'nick', text: 'Ban do odwołania', rank: 1, nick: true },
  { name: 'unban', args: 'nick', text: 'Cofa bana', rank: 1, nick: true },
  { name: 'slow', args: '30', text: 'Tryb wolny, w sekundach', rank: 1 },
  { name: 'slowoff', text: 'Wyłącza tryb wolny', rank: 1 },
  { name: 'clear', text: 'Czyści czat', rank: 1 },
  { name: 'mod', args: 'nick', text: 'Mianuje moderatora', rank: 2, nick: true },
  { name: 'unmod', args: 'nick', text: 'Odwołuje moderatora', rank: 2, nick: true },
])
const allowed = (rank: number) => commands.filter((one) => (one.rank ?? 0) <= rank)
const acts: Record<string, ChatActName> = {
  ...{ ban: 'ban', unban: 'odban', timeout: 'cisza', untimeout: 'glos', mod: 'mod', unmod: 'odmod' },
  ...{ clear: 'czysc', slow: 'wolno', slowoff: 'wolno' },
}
const units = { '': 1, s: 1, m: 60, h: 3600, d: 86_400 }

export type Order =
  | { do: 'say'; text: string }
  | { do: 'whisper'; nick: string; text: string }
  | { do: 'act'; act: ChatActName; nick?: string; ile?: number }
  | { do: 'wrong'; text: string }

// Nick może mieć spacje, więc najpierw szukamy znanego gracza, a bez niego bierzemy pierwsze słowo.
function nickIn(rest: string, nicks: string[]): [nick: string, left: string] {
  const text = rest.replace(/^@/, ''),
    low = fold(text)
  const known = nicks
    .filter((nick) => low === fold(nick) || low.startsWith(fold(nick) + ' '))
    .sort((a, b) => b.length - a.length)[0]
  const nick = known ? text.slice(0, known.length) : text.split(' ')[0]
  return [nick, text.slice(nick.length).trim()]
}
export function read(text: string, rank: number, nicks: string[]): Order {
  const [, name, rest] = /^\s*\/([a-z]*)\s*(.*)$/is.exec(text) ?? []
  if (name === undefined) return { do: 'say', text }
  const command = allowed(rank).find((one) => one.name === name.toLowerCase())
  if (!command) return { do: 'wrong', text: tr('Nie ma takiej komendy. Wpisz samo /, a zobaczysz listę.') }
  const usage = { do: 'wrong' as const, text: tr`Wpisz tak: /${command.name} ${command.args ?? ''}`.trim() }
  if (command.name === 'me') return rest ? { do: 'say', text: '/me ' + rest } : usage
  const act = acts[command.name]
  if (command.name === 'slow') {
    const ile = Number(rest || 30)
    return Number.isInteger(ile) && ile > 0 ? { do: 'act', act, ile } : usage
  }
  if (!command.nick) return { do: 'act', act }
  if (command.name === 'timeout') {
    // Bez czasu jest 10 minut, tak jak na Twitchu.
    const [, who, n = '600', unit = ''] = /^(.+?)(?:\s+(\d{1,7})([smhd]?))?$/i.exec(rest) ?? []
    if (!who) return usage
    return {
      ...{ do: 'act', act, nick: who.replace(/^@/, '').trim() },
      ile: Number(n) * units[unit.toLowerCase() as keyof typeof units],
    }
  }
  const [nick, left] = nickIn(rest, nicks)
  if (!nick) return usage
  if (command.name !== 'w') return { do: 'act', act, nick: rest.replace(/^@/, '').trim() }
  return left ? { do: 'whisper', nick, text: left } : usage
}

export type Hint = { key: string; text: string; note: string; fill: string }
// Podpowiedzi nad polem: komendy po ukośniku i nicki, także po małpie w zwykłym wpisie.
export function hints(text: string, rank: number, nicks: string[]): Hint[] {
  const start = /^\/([a-z]*)$/i.exec(text)
  if (start)
    return allowed(rank)
      .filter(({ name }) => name.startsWith(start[1].toLowerCase()))
      .map(({ name, args, text }) => ({
        ...{ key: name, text: '/' + name + (args ? ' ' + args : ''), note: text },
        fill: '/' + name + (args ? ' ' : ''),
      }))
  const command = /^(\/([a-z]+) @?)(.*)$/i.exec(text),
    tag = /^(.*(?:^|\s)@)([^\s@]+)$/s.exec(text)
  const [head, part] =
    command && allowed(rank).some((one) => one.nick && one.name === command[2].toLowerCase())
      ? [command[1], command[3]]
      : tag
        ? [tag[1], tag[2]]
        : []
  if (head === undefined || part === undefined) return []
  const low = fold(part)
  return nicks
    .filter((nick) => fold(nick).startsWith(low) && fold(nick) !== low)
    .slice(0, 6)
    .map((nick) => ({ key: nick, text: nick, note: '', fill: head + nick + ' ' }))
}
