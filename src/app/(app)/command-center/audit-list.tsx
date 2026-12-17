'use client'

import { useState, useTransition } from 'react'
import type { AuditItemStatus } from '@prisma/client'
import { toast } from 'sonner'
import { setAuditItemStatus, type AuditItemRow } from '@/lib/command-center-actions'
import { Badge } from '@/components/ui/badge'
import { shortDate } from '@/lib/labels'
import { cn } from '@/lib/utils'

const STATUSES: { value: AuditItemStatus; label: string; on: string }[] = [
  { value: 'TODO', label: 'To do', on: 'bg-card text-foreground shadow-[0_1px_2px_rgba(24,23,31,0.08)]' },
  { value: 'DOING', label: 'Doing', on: 'bg-primary text-white' },
  { value: 'DONE', label: 'Done', on: 'bg-good text-white' },
]

const RISK_BADGE: Record<string, 'danger' | 'warning' | 'secondary'> = { High: 'danger', Med: 'warning', Low: 'secondary' }

// Owners in the pack are free text ("Aditya + lawyer", "Both", "CA"), so the filter
// matches people rather than exact strings
const OWNER_FILTERS = [
  { key: 'all', label: 'Everyone', match: () => true },
  { key: 'nimesh', label: 'Nimesh', match: (o: string) => /nimesh|both/i.test(o) },
  { key: 'aditya', label: 'Aditya', match: (o: string) => /aditya|both/i.test(o) },
  { key: 'outside', label: 'Lawyer, CA & agents', match: (o: string) => /lawyer|\bca\b|agent/i.test(o) },
] as const

type Group = { label: string | null; items: AuditItemRow[] }

export function AuditList({ items, groupByWave = false }: { items: AuditItemRow[]; groupByWave?: boolean }) {
  const [owner, setOwner] = useState<(typeof OWNER_FILTERS)[number]['key']>('all')
  const [hideDone, setHideDone] = useState(false)

  const match = OWNER_FILTERS.find(f => f.key === owner)!.match
  const shown = items.filter(i => match(i.owner) && !(hideDone && i.status === 'DONE'))

  const groups: Group[] = groupByWave
    ? [...new Set(items.map(i => i.wave ?? 0))].sort((a, b) => a - b)
        .map(w => ({ label: `Wave ${w}`, items: shown.filter(i => (i.wave ?? 0) === w) }))
        .filter(g => g.items.length > 0)
    : [{ label: null, items: shown }]

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by owner">
          {OWNER_FILTERS.map(f => (
            <button key={f.key} type="button" onClick={() => setOwner(f.key)} aria-pressed={owner === f.key}
              className={cn('rounded-full px-3 py-1 text-xs font-medium transition-colors',
                owner === f.key ? 'bg-foreground text-white' : 'text-muted-foreground hover:bg-[#ebe8f4] hover:text-foreground')}>
              {f.label}
            </button>
          ))}
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-muted-foreground">
          <input type="checkbox" checked={hideDone} onChange={e => setHideDone(e.target.checked)} className="h-4 w-4 accent-primary" />
          Hide done
        </label>
      </div>

      {groups.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-muted-foreground">Nothing here for this filter.</p>
      ) : (
        groups.map(g => (
          <div key={g.label ?? 'all'}>
            {g.label && (
              <div className="flex items-baseline justify-between border-b bg-muted/50 px-5 py-2">
                <h3 className="text-[13px] font-semibold">{g.label}</h3>
                <span className="text-xs text-muted-foreground">
                  {g.items.filter(i => i.status === 'DONE').length} of {g.items.length} done
                </span>
              </div>
            )}
            <ul className="divide-y">
              {g.items.map(item => <AuditRow key={item.id} item={item} />)}
            </ul>
          </div>
        ))
      )}
    </div>
  )
}

function AuditRow({ item }: { item: AuditItemRow }) {
  const [pending, startTransition] = useTransition()
  // Shown straight away; rolled back if the save fails
  const [status, setStatus] = useState(item.status)

  const change = (next: AuditItemStatus) => {
    if (next === status) return
    const previous = status
    setStatus(next)
    startTransition(async () => {
      const res = await setAuditItemStatus(item.id, next)
      if (!res.success) {
        setStatus(previous)
        toast.error(res.error)
      }
    })
  }

  return (
    <li className="flex flex-col gap-3 px-5 py-3 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className={cn('text-sm font-semibold', status === 'DONE' && 'text-muted-foreground line-through')}>{item.title}</p>
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <Badge variant={RISK_BADGE[item.risk] ?? 'secondary'}>{item.risk} risk</Badge>
          <span className="font-semibold text-foreground">{item.owner}</span>
          {item.type && <span>· {item.type}</span>}
          {item.effort && <span>· Effort {item.effort}</span>}
          {item.statusChangedAt && (
            <span>· Moved by {item.statusChangedByName ?? 'a founder'}, {shortDate(item.statusChangedAt)}</span>
          )}
        </div>
      </div>
      <div className="flex shrink-0 gap-0.5 rounded-lg bg-secondary p-0.5" role="group"
        aria-label={`Status of ${item.key}`}>
        {STATUSES.map(s => (
          <button key={s.value} type="button" disabled={pending} onClick={() => change(s.value)} aria-pressed={status === s.value}
            className={cn('rounded-full px-3 py-1 text-xs font-medium transition-colors disabled:cursor-wait',
              status === s.value ? s.on : 'text-muted-foreground hover:text-foreground')}>
            {s.label}
          </button>
        ))}
      </div>
    </li>
  )
}
