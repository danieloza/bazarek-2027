import { useState, useRef, useEffect } from 'react'
import { ArrowUpRight, Download, Share2, Copy, X } from 'lucide-react'
import { cardImage, type CardData } from './cardImage'
import { months } from './simulation'
import { percent } from './model'
import { Mark } from './Mark'
import { sample } from './stage'
import { networks, pageLink, postText, type Network } from './social'
import './share.css'
import { tr } from './lang'

// Na telefonie instrukcja pojawia się pod dolną krawędzią okna.
const reveal = (el: HTMLElement | null) => el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
const mouse = () => matchMedia('(pointer: fine)').matches

export function ShareBody({ data, final = false }: { data: CardData; final?: boolean }) {
  const [scored, setScored] = useState(final)
  const [tall, setTall] = useState(false)
  const [png, setPng] = useState<{ file: File; url: string } | null>(null)
  const [message, say] = useState('')
  const [retry, again] = useState(0)
  const [failed, fail] = useState(false)
  // Wybrany portal i to, czy karta czeka w schowku, czy w pobranych.
  const [post, prepare] = useState<{ to: Network; copied: boolean } | null>(null)
  const { entry } = data
  const result = scored ? data.result : undefined
  const { month, value, rank } = result ?? {}
  useEffect(() => {
    let live = true,
      url = ''
    setPng(null)
    say('')
    prepare(null)
    fail(false)
    cardImage({ entry, result }, tall)
      .then((file) => {
        if (!live) return
        url = URL.createObjectURL(file)
        setPng({ file, url })
      })
      .catch(() => {
        if (live) fail(true)
      })
    return () => {
      live = false
      if (url) URL.revokeObjectURL(url)
    }
    // Obiekt z wynikiem powstaje przy każdym rysowaniu od nowa, więc liczą się jego pola.
  }, [entry, month, value, rank, tall, retry])
  const share = png && { files: [png.file] }
  const canShare = share && typeof navigator.share === 'function' && navigator.canShare?.(share)
  const canCopy =
    typeof ClipboardItem !== 'undefined' &&
    typeof navigator.clipboard?.write === 'function' &&
    (!ClipboardItem.supports || ClipboardItem.supports('image/png'))
  const send = async () => {
    if (!share) return
    try {
      await navigator.share(share)
      say('')
    } catch (e) {
      if ((e as Error).name !== 'AbortError') say(tr('Nie udało się udostępnić. Pobierz PNG.'))
    }
  }
  const toClipboard = async () => {
    if (!png || !canCopy) return false
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png.file })])
      return true
    } catch {
      return false
    }
  }
  const copy = async () => {
    prepare(null)
    say((await toClipboard()) ? tr('Obraz w schowku.') : tr('Brak dostępu do schowka. Pobierz PNG.'))
  }
  const save = useRef<HTMLAnchorElement>(null)
  const publish = async (to: Network) => {
    say('')
    const copied = !to.file && (await toClipboard())
    if (!copied) save.current?.click()
    prepare({ to, copied })
  }
  return (
    <div className="share-body">
      <div className="share-art" aria-busy={!png && !failed}>
        {png ? (
          <img
            className="share-preview"
            src={png.url}
            alt={[
              entry.nick,
              entry.team,
              ...entry.picks.map((p) => p.symbol || p.name),
              entry.wild,
              result &&
                tr`${months[result.month - 1]} ${percent(result.value)}, miejsce ${result.rank}${sample ? tr(', symulacja') : ''}`,
            ]
              .filter(Boolean)
              .join(', ')}
          />
        ) : failed ? (
          <button onClick={() => again(retry + 1)}>
            {tr('Nie udało się wczytać karty. Spróbuj ponownie.')}
          </button>
        ) : (
          <span role="status">{tr('Rysuję kartę…')}</span>
        )}
      </div>
      <div className="share-choices">
        <h2>{final ? tr('Twój rok') : tr('Udostępnij kartę')}</h2>
        <div className="share-form">
          {!final && data.result && (
            <div role="group" aria-label={tr('Treść karty')}>
              {[tr('Skład'), tr('Wynik')].map((name, i) => (
                <button key={name} onClick={() => setScored(!!i)} aria-pressed={scored === !!i}>
                  {name}
                </button>
              ))}
            </div>
          )}
          <div role="group" aria-label={tr('Proporcje karty')}>
            {['4:5', '9:16'].map((name, i) => (
              <button key={name} onClick={() => setTall(!!i)} aria-pressed={tall === !!i}>
                {name}
              </button>
            ))}
          </div>
        </div>
        <p>{tr`PNG · 1080 × ${tall ? 1920 : 1350} px`}</p>
        <div className="share-actions">
          {png && (
            <a
              ref={save}
              className="pill solid"
              href={png.url}
              download={png.file.name}
              role="button"
              onKeyDown={(e) => {
                if (e.key === ' ') {
                  e.preventDefault()
                  e.currentTarget.click()
                }
              }}
            >
              <Download />
              {tr('Pobierz PNG')}
            </a>
          )}
          {png && canShare && (
            <button className="pill lime" onClick={send}>
              <Share2 />
              {tr('Udostępnij')}
            </button>
          )}
          {png && canCopy && (
            <button className="pill soft" onClick={copy}>
              <Copy />
              {tr('Kopiuj obraz')}
            </button>
          )}
        </div>
        {png && (
          <div className="share-post" role="group" aria-label={tr('Wrzuć na')}>
            <span>{tr('Wrzuć na')}</span>
            {networks.map((to) => (
              <button
                key={to.name}
                type="button"
                title={to.name}
                aria-label={to.name}
                aria-pressed={post?.to === to}
                onClick={() => publish(to)}
              >
                <Mark name={to.name} />
              </button>
            ))}
          </div>
        )}
        <div role="status">
          {message}
          {post && (
            <div className="share-step" key={post.to.name} ref={reveal}>
              <p>
                <b>{post.copied ? tr('Karta jest w schowku.') : tr('Karta jest w pobranych.')}</b>{' '}
                {post.to.step}{' '}
                {post.copied
                  ? tr`Wklej kartę${mouse() ? tr(' (Ctrl+V)') : ''}.`
                  : !post.to.file && tr('Dodaj ją jako zdjęcie.')}
              </p>
              <a
                className="pill lime"
                href={post.to.link(postText({ entry, result }), pageLink())}
                target="_blank"
                rel="noopener noreferrer"
              >
                {tr`Otwórz ${post.to.name}`} <ArrowUpRight />
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function Share({ data, close }: { data: CardData; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      className="share-box"
      aria-label={tr('Udostępnij kartę')}
      ref={dialog}
      onCancel={(e) => {
        // Karta otwiera się też nad oknem z zatwierdzonym składem. Escape zamyka tylko ją.
        e.stopPropagation()
        close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="share-inner">
        <button className="close" aria-label={tr('Zamknij')} onClick={close}>
          <X size={20} />
        </button>
        <ShareBody data={data} />
      </div>
    </dialog>
  )
}
