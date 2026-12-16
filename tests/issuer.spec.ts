import { createHash } from 'node:crypto'
import { expect, test } from './base'

test('PKO, PEO i 11B mają na liście właściwe znaki', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-20T12:00:00+01:00'))
  await page.goto('/#ranking')
  await page.locator('#zasady .pill').click()
  const dialog = page.getByRole('dialog')
  let atlas = ''
  for (const [symbol, name, x, y] of [
    ['PKO', 'PKO Bank Polski', '-100%', '0%'],
    ['11B', '11 bit studios', '-200%', '-200%'],
    ['PEO', 'Bank Pekao', '0%', '-200%'],
  ] as const) {
    await dialog.getByRole('textbox').fill(symbol)
    const row = dialog.locator('.stock-list button').first()
    await expect(row).toContainText(name)
    const icon = row.locator('img')
    atlas ||= (await icon.getAttribute('src'))!
    expect(atlas).toContain('ikony/0.webp')
    await expect(icon).toHaveAttribute('src', atlas)
    expect(await icon.evaluate((e) => [e.style.left, e.style.top])).toEqual([x, y])
  }
  const response = await page.request.get('/' + atlas.replace(/^\.\//, ''))
  // Sprawdzony arkusz z aktualnym znakiem PKO oraz pełnym logotypem 11 bit studios.
  expect(
    createHash('sha256')
      .update(await response.body())
      .digest('hex'),
  ).toBe('ef3b55adc9f5e5463c8fa2b833d991368fffdc4bcb2e0066dfc9dbc082457caa')
})
