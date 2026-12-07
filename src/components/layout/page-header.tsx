import { cn } from '@/lib/utils'

// One header shape for every page: a black hero with the title in poster type, the page's
// purpose under it, and its main actions on the right. The title's last word is set in yellow.
export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: string
  description?: React.ReactNode
  actions?: React.ReactNode
  className?: string
}) {
  const words = title.trim().split(' ')
  const last = words.pop()
  return (
    <div className={cn(
      'flex flex-col gap-4 rounded-2xl border-2 border-ink bg-ink px-5 py-5 text-white shadow-[var(--shadow-surface)] sm:flex-row sm:items-center sm:justify-between sm:px-7 sm:py-6',
      className
    )}>
      <div className="min-w-0">
        <h1 className="display text-[34px] sm:text-[44px]">
          {words.length > 0 && <>{words.join(' ')} </>}
          <span className="text-sun">{last}</span>
        </h1>
        {/* A div, not a p: descriptions may contain badges, which render as divs */}
        {description && <div className="mt-2 max-w-[70ch] text-sm text-white/80">{description}</div>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

// The tilted yellow card that sits in a hero's corner: a short label and one line under it
export function HeroChip({ label, sub }: { label: string; sub?: React.ReactNode }) {
  return (
    <div className="hidden -rotate-2 rounded-xl border-2 border-ink bg-sun px-5 py-2.5 sm:block text-center text-ink shadow-[4px_4px_0_0_var(--primary)]">
      <p className="display text-[28px] leading-none">{label}</p>
      {sub && <p className="mt-1 text-xs font-bold">{sub}</p>}
    </div>
  )
}

// A labelled figure, shown as a bold tile. Used for the handful of numbers a page is about.
// Toned figures take their meaning's colour (green good, yellow warn, red bad); untoned tiles
// take the strip's rotating palette.
export function Stat({
  label,
  value,
  hint,
  tone,
  className,
}: {
  label: string
  value: React.ReactNode
  hint?: React.ReactNode
  tone?: 'good' | 'warn' | 'bad'
  className?: string
}) {
  return (
    <div
      data-tone={tone ?? 'plain'}
      className={cn(
        'min-w-0 rounded-2xl border-2 border-ink bg-card px-4 py-4 shadow-[var(--shadow-surface)]',
        tone === 'good' && 'bg-good text-white',
        tone === 'warn' && 'bg-sun text-ink',
        tone === 'bad' && 'bg-bad text-white',
        className
      )}
    >
      <p className="text-[13px] font-bold">{label}</p>
      <p className="display mt-1.5 text-[26px] leading-none tabular-nums sm:text-[34px]">{value}</p>
      {hint && <p className="mt-2 text-xs font-medium opacity-80">{hint}</p>}
    </div>
  )
}

// A row of stat tiles. Untoned tiles rotate yellow, purple, white so a row never looks flat.
export function StatStrip({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn(
      'grid grid-cols-2 gap-4 md:grid-flow-col md:auto-cols-fr md:grid-cols-none',
      '[&>[data-tone=plain]:nth-child(3n+1)]:bg-sun',
      '[&>[data-tone=plain]:nth-child(3n+2)]:bg-primary [&>[data-tone=plain]:nth-child(3n+2)]:text-white',
      // On phones an odd last stat takes the full row instead of leaving a gap
      '[&>*:last-child:nth-child(odd)]:col-span-2 md:[&>*:last-child:nth-child(odd)]:col-span-1',
      className
    )}>
      {children}
    </div>
  )
}
