import { useState } from 'react'
import { mail } from './mail'
import { Item } from './Pop'
import { reasons, type Block, type ChatRefusal, type Reason, type Ruling } from './wire'
import { tr, words } from '../lang'

const names: Record<Reason, string> = words({
  nekanie: 'Nękanie albo groźby',
  nienawisc: 'Mowa nienawiści',
  oszustwo: 'Oszustwo albo wyłudzanie',
  spam: 'Reklama albo spam',
  seks: 'Treści seksualne',
  dane: 'Cudze dane, np. adres albo telefon',
  inne: 'Coś innego',
})
// Okienko po kliknięciu flagi. Wybrany powód od razu wysyła zgłoszenie.
export const Reasons = ({ pick }: { pick: (reason: Reason) => void }) => (
  <>
    <p className="chat-ask">
      <b>{tr('Co jest nie tak?')}</b>
      <small>
        {tr('Agent AI przeczyta tylko tę wiadomość. Jeśli łamie zasady, jej autor dostanie bana.')}
      </small>
    </p>
    {reasons.map((one) => (
      <Item key={one} text={names[one]} run={() => pick(one)} />
    ))}
  </>
)
// Co się dzieje ze zgłoszeniem.
export const rulings: Record<Ruling, string> = words({
  czeka: 'Zgłoszone. Sprawdza to agent AI.',
  ban: 'Zgłoszone. Ta osoba ma bana.',
  czysto: 'Sprawdzone, bez bana.',
  czlowiek: 'Zgłoszone. Zdecyduje organizator.',
})
export type Filed = { stan?: Ruling; powod?: ChatRefusal | 'cisza-serwera' }
export const filed = ({ stan, powod }: Filed) =>
  stan
    ? rulings[stan]
    : powod === 'pelny'
      ? tr('To już za dużo zgłoszeń na dzisiaj. Jutro wyślesz następne.')
      : powod === 'nie-ma'
        ? tr('Tej wiadomości już nie ma.')
        : tr('Serwer nie odpowiada. Spróbuj jeszcze raz.')

// Ban widziany przez gracza, którego dotyczy: kto zdecydował, za co i jak poprosić, żeby sprawdził to człowiek.
export function Banned({ block: { rule, text, asked } }: { block: Block }) {
  const [stuck, setStuck] = useState(false)
  return (
    <div className="chat-verdict">
      <b>{tr('Masz bana na czacie i w prywatnych wiadomościach.')}</b>
      {rule ? (
        <>
          <span>{tr`Zdecydował agent AI po zgłoszeniu innego gracza. Powód: ${names[rule]}.`}</span>
          <q>{text}</q>
          {asked ? (
            <span role="status">{tr('Prośba wysłana. Organizator sprawdzi tę decyzję.')}</span>
          ) : (
            <button type="button" onClick={async () => setStuck(!(await mail.appeal()))}>
              {tr('Niech sprawdzi to człowiek')}
            </button>
          )}
          {stuck && <span role="alert">{tr('Serwer nie odpowiada. Spróbuj jeszcze raz.')}</span>}
        </>
      ) : (
        <span>{tr('Cofnąć go może moderator.')}</span>
      )}
      <small>{tr('W grze nic się nie zmienia.')}</small>
    </div>
  )
}
