import './aimark.css'

// Iskry, po których poznaje się funkcje AI. Rysunek własny: jedna duża i dwie małe.
const spark = (x: number, y: number, r: number) => {
  const w = r * 0.16
  return `M${x} ${y - r}Q${x + w} ${y - w} ${x + r} ${y}Q${x + w} ${y + w} ${x} ${y + r}Q${x - w} ${y + w} ${x - r} ${y}Q${x - w} ${y - w} ${x} ${y - r}Z`
}
const sparks = [spark(9.8, 13.4, 9), spark(19.2, 5.2, 4.4), spark(20, 19.6, 3.2)]
export const AiMark = ({ busy = false }: { busy?: boolean }) => (
  <svg
    className={'ai-mark' + (busy ? ' busy' : '')}
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
  >
    {sparks.map((d) => (
      <path key={d} d={d} />
    ))}
  </svg>
)
