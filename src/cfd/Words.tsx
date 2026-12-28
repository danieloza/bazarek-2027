import { useState } from 'react'
import { imageOf, partsOf } from './emotes'

// Emotka z serwera platformy. Gdy obrazek się nie wczyta, zostaje jej nazwa.
export function Emote({ word }: { word: string }) {
  const [failed, setFailed] = useState(false)
  const src = imageOf(word)
  return !src || failed ? (
    <>{word}</>
  ) : (
    <img
      alt={word}
      title={word}
      src={src}
      className="stream-emote"
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
    />
  )
}
// Treść wpisu: tekst, emotki i nicki po małpie.
export const Words = ({ text }: { text: string }) =>
  partsOf(text).map((part, i) =>
    i % 2 === 0 ? part : part.startsWith('@') ? <b key={i}>{part}</b> : <Emote key={i + part} word={part} />,
  )
