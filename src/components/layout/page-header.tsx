import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

// One header shape for every page: what this page is for, and its main action on the right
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
  return (
    <div className={cn('flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between', className)}>
      <div className="min-w-0">
        <h1 className="text-[28px] leading-tight tracking-[-0.03em] sm:text-[30px]">{title}</h1>
        {/* A div, not a p: descriptions may contain badges, which render as divs */}
        {description && <div className="mt-1 max-w-[70ch] text-sm text-muted-foreground">{description}</div>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

// A small pill beside a page title: a label and the date or period it covers
export function HeroChip({ label, sub }: { label: string; sub?: React.ReactNode }) {
  return (
    <div className="inline-flex items-center gap-2 rounded-full border bg-card py-1 pl-1 pr-3 text-[13px] shadow-[var(--shadow-surface)]">
      <span className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-medium text-primary-strong">{label}</span>
      {sub && <span className="font-medium text-muted-foreground">{sub}</span>}
    </div>
  )
}

// A labelled figure. Used for the handful of numbers a page is about, not as decoration.
// One stat per page can be `featured`: it sits on the brand gradient as the page's headline number.
export function Stat({
  label,
  value,
  hint,
  tone,
  icon: Icon,
  featured,
  className,
}: {
  label: string
  value: React.ReactNode
  hint?: React.ReactNode
  tone?: 'good' | 'warn' | 'bad'
  icon?: LucideIcon
  featured?: boolean
  className?: string
}) {
  return (
    <div className={cn(
      'relative min-w-0 overflow-hidden px-5 py-4',
      featured
        ? 'rounded-2xl bg-brand-gradient text-white shadow-[0_10px_30px_-12px_rgba(95,68,168,0.7)]'
        : 'surface',
      className
    )}>
      {/* A soft highlight in the corner of the featured card */}
      {featured && <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-white/10" aria-hidden />}
      <div className="flex items-start justify-between gap-3">
        <p className={cn('text-[13px]', featured ? 'text-white/80' : 'text-muted-foreground')}>{label}</p>
        {Icon && (
          <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
            featured ? 'bg-white/15 text-white'
              : tone === 'good' ? 'bg-good-soft text-good'
              : tone === 'warn' ? 'bg-warn-soft text-warn'
              : tone === 'bad' ? 'bg-bad-soft text-bad'
              : 'bg-primary-soft text-primary')}>
            <Icon className="h-4 w-4" />
          </span>
        )}
      </div>
      <p className={cn('figure mt-1 text-[24px] font-bold leading-none sm:text-[28px]',
        !featured && tone === 'good' && 'text-good', !featured && tone === 'warn' && 'text-warn', !featured && tone === 'bad' && 'text-bad')}>
        {value}
      </p>
      {hint && <p className={cn('mt-2 text-xs', featured ? 'text-white/75' : 'text-muted-foreground')}>{hint}</p>}
    </div>
  )
}

// A row of stat cards
export function StatStrip({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn(
      'grid grid-cols-2 gap-3 md:grid-flow-col md:auto-cols-fr md:grid-cols-none lg:gap-4',
      // On phones an odd last stat takes the full row instead of leaving a gap
      '[&>*:last-child:nth-child(odd)]:col-span-2 md:[&>*:last-child:nth-child(odd)]:col-span-1',
      className
    )}>
      {children}
    </div>
  )
}
