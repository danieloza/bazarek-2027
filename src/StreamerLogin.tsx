import { useState } from 'react'
import { ArrowRight, Check, Mail, MailOpen } from 'lucide-react'
import { Mark } from './Mark'
import { TeamFace } from './Teams'
import { sample } from './stage'
import { demoAddress, EMAIL, streamerFor } from './streamers'

export const AccountMark = ({ provider }: { provider: string }) =>
  provider === EMAIL ? <Mail size={18} aria-hidden="true" /> : <Mark name={provider} />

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
          <b>{streamer}</b>, wejście przez e-mail
        </span>
        <Check size={18} />
      </p>
    )
  const found = streamerFor(sent)
  return (
    <div className="streamer-login">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Mail size={18} /> Jesteś streamerem? Wejdź przez e-mail
      </button>
      {open && !sample && (
        <p>
          Nicki streamerów są zastrzeżone. Link do logowania wyślemy na adres, który masz podany u
          organizatora.
        </p>
      )}
      {open && sample && !sent && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            setSent(address.trim())
            setBox(false)
          }}
        >
          <p>Nicki streamerów są zastrzeżone. Wpisz adres, który masz podany u organizatora.</p>
          <div>
            <input
              type="email"
              required
              autoComplete="email"
              aria-label="Adres e-mail streamera"
              placeholder="Adres e-mail"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
            <button type="submit">
              Wyślij link <ArrowRight size={16} />
            </button>
          </div>
          <small>W demo nic nie wysyłamy. Spróbuj np. {demoAddress(owner || 'Patiro')}</small>
        </form>
      )}
      {open && sent && (
        <div className="streamer-sent">
          {/* Ten sam komunikat dla każdego adresu, żeby nikt nie sprawdził, kto jest na liście. */}
          <p role="status">
            Jeśli <b>{sent}</b> jest na liście streamerów, czeka tam link do logowania.
          </p>
          {!box ? (
            <button type="button" onClick={() => setBox(true)}>
              <MailOpen size={17} /> Demo: otwórz skrzynkę
            </button>
          ) : found && (!owner || owner === found) ? (
            <button type="button" className="letter" onClick={() => login(EMAIL, found)}>
              <TeamFace team={found} />
              <span>
                Wejdź jako <b>{found}</b>
              </span>
              <ArrowRight size={17} />
            </button>
          ) : (
            <p>
              {found
                ? `Skład w tej przeglądarce należy do konta ${owner}.`
                : 'Skrzynka jest pusta. Tego adresu nie ma na liście.'}
            </p>
          )}
          <button type="button" className="again" onClick={() => setSent('')}>
            Zmień adres
          </button>
        </div>
      )}
    </div>
  )
}
