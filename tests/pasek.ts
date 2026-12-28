import type { Page } from '@playwright/test'

// Dolny pasek Safari na iPhonie unosi się nad stroną, a pod nim widać jej dalszy ciąg. Wyjątek: gdy przy dolnej
// krawędzi ekranu stoi przyklejony element, Safari zakrywa ten pas jednolitym kolorem. Nie robi tego, gdy element
// na cały ekran jest od niego wyższy o ponad 5% albo ma ujemny z-index. Reguła jest przepisana z kodu WebKita
// (LocalFrameView::fixedContainerEdges), bo w testach nie ma prawdziwego iPhone'a.
export const covers = (page: Page) =>
  page.evaluate(() => {
    const [width, height] = [innerWidth, innerHeight]
    return [...document.querySelectorAll<HTMLElement>('body *')]
      .filter((node) => {
        const { position, visibility, opacity, zIndex, display } = getComputedStyle(node)
        if (!/^(fixed|(-webkit-)?sticky)$/.test(position) || display === 'none') return false
        if (visibility === 'hidden' || +opacity < 0.05) return false
        const box = node.getBoundingClientRect()
        if (box.top > height - 3 || box.bottom < height - 3 || box.width < width * 0.9) return false
        return box.height < height * 1.05 && !(box.height >= height * 0.9 && +zIndex < 0)
      })
      .map((node) => node.className)
  })

// Włącza style, które strona ma tylko dla iPhone'a. Przeglądarki w testach je pomijają.
export const asPhone = (page: Page) =>
  page.evaluate(() => {
    const own = [...document.styleSheets]
      .flatMap((sheet) => [...sheet.cssRules])
      .filter((rule) => rule instanceof CSSSupportsRule && /touch-callout/.test(rule.conditionText))
      .flatMap((rule) => [...(rule as CSSSupportsRule).cssRules].map(({ cssText }) => cssText))
    const style = document.createElement('style')
    style.textContent = own.join('\n')
    document.head.append(style)
    dispatchEvent(new Event('resize'))
    return own.length
  })
