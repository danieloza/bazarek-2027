import { langs, language, names, tr, type Lang } from './lang'
import { speak } from './lang/choose'
import './languages.css'

// Przełącznik języka w nagłówku i w menu na telefonie. Zmienia język bez przeładowania, więc skład, rachunek
// i miejsce na stronie zostają.
export function Languages() {
  const now = language.view()
  return (
    <div className="langs" role="group" aria-label={tr('Język strony')}>
      {langs.map((lang: Lang) => (
        <button
          type="button"
          key={lang}
          lang={lang}
          title={names[lang]}
          aria-pressed={lang === now}
          onClick={(e) => void speak(lang, [...e.currentTarget.parentElement!.querySelectorAll('button')])}
        >
          {lang.toUpperCase()}
        </button>
      ))}
    </div>
  )
}
