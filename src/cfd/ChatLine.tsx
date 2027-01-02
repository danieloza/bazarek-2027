import type { CSSProperties } from 'react'
import { Ban, Clock, Crown, Reply, ShieldCheck, Trash2 } from 'lucide-react'
import { From } from './Board'
import { clock } from './format'
import { deed, inkOf } from './speech'
import type { ChatAct, Post } from './wire'
import { Words } from './Words'
import { tr, words } from '../lang'

type Tool = 'reply' | 'hide' | 'mute' | 'ban'
const tools = words({
  reply: ['Odpowiedz', <Reply key="r" />],
  hide: ['Usuń wpis', <Trash2 key="h" />],
  mute: ['Wycisz na 10 minut', <Clock key="m" />],
  ban: ['Zbanuj', <Ban key="b" />],
} as const)

// Jeden wpis: godzina, znaczki, nick i treść. Narzędzia pokazują się po najechaniu, tak jak na Kicku.
export function ChatLine({
  post,
  day,
  medal,
  hours,
  bar,
  jump,
  pick,
  use,
}: {
  post: Post
  day: string
  medal?: number
  hours: boolean
  bar: Tool[]
  jump: (id: number) => void
  pick: (node: HTMLButtonElement) => void
  use: (tool: Tool) => void
}) {
  const deedText = /^\/me\s+(.+)$/is.exec(post.text)?.[1]
  const ink = inkOf(post.who),
    badge = post.boss ? tr('Właściciel czatu') : post.mod ? tr('Moderator') : ''
  return (
    <div className="chat-line" data-me={!!deedText || undefined}>
      {post.re && (
        <button type="button" className="chat-quote" onClick={() => jump(post.re!.id)}>
          <Reply /> {tr('Odpowiedź do')} <b>@{post.re.nick}</b>: {post.re.text}
        </button>
      )}
      {hours && <time dateTime={new Date(post.t).toISOString()}>{clock(post.t)}</time>}
      <button
        type="button"
        className="chat-nick"
        aria-haspopup="dialog"
        title={`${day}, ${clock(post.t)}`}
        style={{ color: ink }}
        onClick={(e) => pick(e.currentTarget)}
      >
        {badge && (
          <i className="chat-mod" data-boss={post.boss} title={badge}>
            {post.boss ? (
              <Crown role="img" aria-label={badge} />
            ) : (
              <ShieldCheck role="img" aria-label={badge} />
            )}
          </i>
        )}
        {medal && (
          <i
            className="chat-medal"
            data-place={medal}
            title={tr`${medal}. miejsce w rankingu`}
            aria-hidden="true"
          >
            {medal}
          </i>
        )}
        <From platform={post.platform} />
        {post.nick}
      </button>
      <span className="chat-words" style={deedText ? ({ color: ink } as CSSProperties) : undefined}>
        <Words text={deedText ?? post.text} />
      </span>
      {bar.length > 0 && (
        <span className="chat-tools">
          {bar.map((tool) => (
            <button
              key={tool}
              type="button"
              tabIndex={-1}
              data-tool={tool}
              aria-label={tools[tool][0]}
              title={tools[tool][0]}
              onClick={() => use(tool)}
            >
              {tools[tool][1]}
            </button>
          ))}
        </span>
      )}
    </div>
  )
}

// Polecenie moderatora, widoczne dla wszystkich.
export function ChatDeed({
  act,
  pick,
  undo,
}: {
  act: ChatAct
  pick?: (node: HTMLButtonElement) => void
  undo?: () => void
}) {
  return (
    <p className="chat-deed">
      {act.nick && (
        <>
          <button type="button" disabled={!pick} onClick={(e) => pick?.(e.currentTarget)}>
            {act.nick}
          </button>{' '}
        </>
      )}
      {deed(act)}
      <small> ({act.by ?? (act.ai ? tr('agent AI') : tr('organizator'))})</small>
      {undo && (
        <button type="button" className="chat-undo" onClick={undo}>
          {tr('Cofnij')}
        </button>
      )}
    </p>
  )
}
export type { Tool }
