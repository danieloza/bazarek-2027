import * as React from 'react'
import { LiquidGlass } from './glass-notification-utils/liquid-glass'

// Powiadomienie ze szkła. Wzór komponentu przysłał Daniel, jest dopasowany do tej strony: bez pomocniczej
// funkcji cn, z przyciskiem zamykania i ze stosem, który rozkłada się też dotknięciem i klawiaturą.
export function GlassNotification({
  className = '',
  icon,
  sign,
  app,
  time,
  title,
  action,
  children,
  ...props
}: Omit<React.ComponentProps<typeof LiquidGlass>, 'title'> & {
  icon?: React.ReactNode
  // Własny znak zamiast ikony w kafelku.
  sign?: React.ReactNode
  app?: string
  time?: string
  title: React.ReactNode
  // Przycisk w rogu.
  action?: React.ReactNode
}) {
  return (
    <LiquidGlass
      role="status"
      data-slot="glass-notification"
      variant="frosted"
      className={`flex h-[86px] w-full max-w-sm items-center gap-3 rounded-[26px] p-3 text-(--glass-foreground) ${className}`}
      {...props}
    >
      {sign ??
        (icon ? (
          <div className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-[11px] shadow-[0_2px_6px_rgb(0_0_0/0.15)] [&>*]:size-full">
            {icon}
          </div>
        ) : null)}
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <div className="truncate text-[15px] font-semibold tracking-[-0.015em]">{title}</div>
          {time ? <div className="shrink-0 text-[13px] opacity-60">{time}</div> : null}
        </div>
        {app ? <div className="sr-only">{app}</div> : null}
        <div className="line-clamp-2 text-[14.5px] leading-snug tracking-[-0.01em] opacity-85">
          {children}
        </div>
      </div>
      {action}
    </LiquidGlass>
  )
}

/**
 * Układa powiadomienia jedno za drugim, jak na telefonie, i rozkłada je pod kursorem, palcem albo fokusem.
 * Rozłożone schodzą w dół, a przy --way: -1 idą w górę, więc z tej strony stosu musi być miejsce.
 */
export function GlassNotificationStack({
  className = '',
  open = false,
  children,
  ...props
}: React.ComponentProps<'div'> & { open?: boolean }) {
  const items = React.Children.toArray(children)
  return (
    <div
      data-slot="glass-notification-stack"
      data-open={open ? '' : undefined}
      className={`group/stack relative grid w-full max-w-sm ${className}`}
      {...props}
    >
      {items.map((child, i) => (
        <div
          key={React.isValidElement(child) ? child.key : i}
          data-hidden={i > 2 ? '' : undefined}
          className="col-start-1 row-start-1 origin-top [transform:translateY(calc(var(--i)*var(--way,1)*16px))_scale(calc(1-var(--i)*0.06))] transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.34,1.25,0.64,1)] group-data-open/stack:[transform:translateY(calc(var(--i)*var(--way,1)*(100%+0.5rem)))] data-[hidden]:opacity-0 group-data-open/stack:data-[hidden]:opacity-100 motion-reduce:transition-none"
          style={{ '--i': i, zIndex: items.length - i } as React.CSSProperties}
        >
          {child}
        </div>
      ))}
    </div>
  )
}

export default GlassNotification
