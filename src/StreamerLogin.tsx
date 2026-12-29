import { useState } from 'react'
import { ArrowRight, Check, Mail, MailOpen, UserRound } from 'lucide-react'
import { Mark } from './Mark'
import { TeamFace } from './Teams'
import { VISITOR } from './demo'
import { season } from './stage'
import { demoAddress, EMAIL, streamerFor } from './streamers'
import { tr } from './lang'

export const AccountMark = ({ provider }: { provider: string }) =>
  provider === EMAIL ? (
    <Mail size={18} aria-hidden="true" />
  ) : provider === VISITOR ? (
    <UserRound size={18} aria-hidden="true" />
  ) : (
    <Mark name={provider} />
  )

export function StreamerLogin({
  streamer,
  login,
  owner,
}: {
  streamer: string
  login: (provider: string, streamer: string) => void
  // Właściciel składu zapisanego w tej przeglądarce. Tylko on może się tu zalogować.
  owner?: string
}) {
  const [open, setOpen] = useState(!!owner)
  const [address, setAddress] = useState('')
  const [sent, setSent] = useState('')
  const [box, setBox] = useState(false)
  if (streamer)
    return (
      <p className="streamer-on">
        <TeamFace team={streamer} />
        <span>
          <b>{streamer}</b>
          {tr(', wejście przez e-mail')}
        </span>
        <Check size={18} />
      </p>
    )
  const found = streamerFor(sent)
  return (
    <div className="streamer-login">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Mail size={18} /> {tr('Jesteś streamerem? Wejdź przez e-mail')}
      </button>
      {open && !sent && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            setSent(address.trim())
            setBox(false)
          }}
        >
          <p>{tr('Nicki streamerów są zastrzeżone. Wpisz adres, który masz podany u organizatora.')}</p>
          <div>
            <input
              type="email"
              required
              autoComplete="email"
              aria-label={tr('Adres e-mail streamera')}
              placeholder={tr('Adres e-mail')}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
            <button type="submit">
              {tr('Wyślij link')} <ArrowRight size={16} />
            </button>
          </div>
          <small>{tr`W demo nic nie wysyłamy. Spróbuj np. ${demoAddress(owner || tr('Patiro'))}`}</small>
        </form>
      )}
      {open && sent && (
        <div className="streamer-sent">
          {/* Ten sam komunikat dla każdego adresu, żeby nikt nie sprawdził, kto jest na liście. */}
          <p role="status">
            {tr('Jeśli')} <b>{sent}</b> {tr('jest na liście streamerów, czeka tam link do logowania.')}
          </p>
          {!box ? (
            <button type="button" onClick={() => setBox(true)}>
              <MailOpen size={17} /> {tr('Demo: otwórz skrzynkę')}
            </button>
          ) : found && (!owner || owner === found) ? (
            <button type="button" className="letter" onClick={() => login(EMAIL, found)}>
              <TeamFace team={found} />
              <span>
                {tr('Wejdź jako')} <b>{found}</b>
              </span>
              <ArrowRight size={17} />
            </button>
          ) : (
            <p>
              {found
                ? tr`Skład w tej przeglądarce należy do konta ${owner}.`
                : tr('Skrzynka jest pusta. Tego adresu nie ma na liście.')}
            </p>
          )}
          <button type="button" className="again" onClick={() => setSent('')}>
            {tr('Zmień adres')}
          </button>
        </div>
      )}
    </div>
  )
}
