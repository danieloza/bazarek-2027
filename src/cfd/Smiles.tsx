import { useState } from 'react'
import { sets, type EmoteSet } from './emotes'
import { Emote } from './Words'
import { tr } from '../lang'

const emoji = ['🚀', '📈', '📉', '💎', '🔥', '💀', '😭', '🤡', '🙏', '🐂', '🐻', '🧠', '👀', 'GG', 'F', 'XD']
const tabs = ['Emoji', 'Twitch', 'Kick', 'BTTV'] as const

// Emotki pod polem. Zestaw BetterTTV jest długi, więc przewija się w środku.
export function Smiles({ open, pick }: { open: boolean; pick: (word: string) => void }) {
  const [tab, setTab] = useState<EmoteSet | 'Emoji'>('Emoji')
  return (
    <div className="chat-smiles" inert={!open}>
      <div>
        <div className="emote-tabs" role="group" aria-label={tr('Zestawy emotek')}>
          {tabs.map((name) => (
            <button
              type="button"
              key={name}
              data-set={name}
              aria-pressed={tab === name}
              title={name === 'BTTV' ? 'BetterTTV' : undefined}
              onClick={() => setTab(name)}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="emote-list" key={tab}>
          {(tab === 'Emoji' ? emoji : sets[tab]).map((word) => (
            <button key={word} type="button" title={word} onClick={() => pick(word)}>
              <Emote word={word} />
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
// Dopisuje słowo w miejscu kursora i oddaje mu pole.
export function insertAt(node: HTMLTextAreaElement, word: string, write: (next: string) => void) {
  const { value, selectionStart: a, selectionEnd: b } = node,
    before = value.slice(0, a),
    made = (before && !/\s$/.test(before) ? ' ' : '') + word + ' '
  write(before + made + value.slice(b))
  requestAnimationFrame(() => {
    node.focus({ preventScroll: true })
    node.setSelectionRange(a + made.length, a + made.length)
  })
}
