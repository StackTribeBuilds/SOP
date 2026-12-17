import { redirect } from 'next/navigation'
import { getCurrentUser, isFounderRole } from '@/lib/session'
import { getAuditItems } from '@/lib/command-center-actions'
import { auditDate, budget, calendar, istartLeads, kpis, scorecard } from '@/lib/command-center-data'
import { Gauge, ListChecks, Scale, Users } from 'lucide-react'
import { HeroChip, PageHeader, Stat, StatStrip } from '@/components/layout/page-header'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { AuditList } from './audit-list'

export const metadata = { title: 'Command center' }

// Scorecard bars: red at 3 or below, amber at 4 to 5, green from 6
function scoreTone(score: number) {
  return score <= 3 ? 'bg-bad' : score <= 5 ? 'bg-[#e0a03a]' : 'bg-good'
}

const CHANNEL_BADGE: Record<string, 'default' | 'warning' | 'secondary' | 'success'> = {
  LinkedIn: 'default', X: 'secondary', Instagram: 'warning', Ops: 'success',
}

function longDate(iso: string) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
}

export default async function CommandCenterPage() {
  const user = await getCurrentUser()
  if (!user || !isFounderRole(user.role)) redirect('/dashboard')

  const items = await getAuditItems()
  const fixes = items.filter(i => i.kind === 'FIX')
  const legal = items.filter(i => i.kind === 'LEGAL')

  const auditScore = scorecard.reduce((s, a) => s + a.score, 0) / Math.max(scorecard.length, 1)
  const highLegalOpen = legal.filter(i => i.risk === 'High' && i.status !== 'DONE').length
  const fixesDone = fixes.filter(i => i.status === 'DONE').length
  const fixesDoing = fixes.filter(i => i.status === 'DOING').length
  const priorityA = istartLeads.filter(l => l.priority === 'A').length

  // iStart leads by industry, biggest first, split by priority
  const industries = [...new Set(istartLeads.map(l => l.industry))]
    .map(industry => ({
      industry,
      a: istartLeads.filter(l => l.industry === industry && l.priority === 'A').length,
      b: istartLeads.filter(l => l.industry === industry && l.priority === 'B').length,
      c: istartLeads.filter(l => l.industry === industry && l.priority === 'C').length,
    }))
    .map(i => ({ ...i, total: i.a + i.b + i.c }))
    .sort((x, y) => y.total - x.total)
  const maxIndustry = Math.max(...industries.map(i => i.total), 1)

  const days = [...new Set(calendar.map(c => c.date))].sort()
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })

  const auditLabel = new Date(`${auditDate}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

  return (
    <div className="space-y-6">
      <PageHeader
        title="Command center"
        description="What the public audit of stacktribe.dev found, and the work to fix it: site fixes, legal risks, the iStart lead list, targets, budget and the next 30 days."
        actions={<HeroChip label="Audit" sub={auditLabel} />}
      />

      <StatStrip>
        <Stat featured icon={Gauge} label="Audit score" value={`${auditScore.toFixed(1)}/10`} hint={`Mean of ${scorecard.length} areas`} />
        <Stat icon={Scale} label="High legal risks open" value={highLegalOpen} tone={highLegalOpen > 0 ? 'bad' : 'good'}
          hint={`${legal.filter(i => i.status === 'DONE').length} of ${legal.length} legal items done`} />
        <Stat icon={ListChecks} label="Fixes done" value={`${fixesDone}/${fixes.length}`} hint={`${fixesDoing} in progress`} />
        <Stat icon={Users} label="iStart leads" value={istartLeads.length} hint={`${priorityA} priority A`} />
      </StatStrip>

      {items.length === 0 && (
        <p className="surface px-6 py-5 text-sm">
          The fixes and legal items haven&apos;t been loaded yet. Run <code className="font-medium">npm run command-center:seed -- --apply</code> from the stms folder.
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section className="surface overflow-hidden">
          <header className="flex items-baseline justify-between px-5 pb-2 pt-4">
            <h2>Fix roadmap</h2>
            <span className="text-xs text-muted-foreground">{fixesDone} of {fixes.length} done</span>
          </header>
          <AuditList items={fixes} groupByWave />
        </section>

        <div className="space-y-6">
          <section className="surface overflow-hidden">
            <header className="flex items-baseline justify-between px-5 pb-2 pt-4">
              <h2>Legal checklist</h2>
              <span className="text-xs text-muted-foreground">{highLegalOpen} high risk open</span>
            </header>
            <AuditList items={legal} />
          </section>

          <section className="surface p-5">
            <h2>Scorecard</h2>
            <ul className="mt-4 space-y-3.5">
              {scorecard.map(a => (
                <li key={a.area}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-semibold">{a.area}</span>
                    <span className="figure text-sm font-semibold">{a.score}/10</span>
                  </div>
                  <div className="mt-1.5 h-1.5 rounded-full bg-secondary">
                    <div className={cn('h-full rounded-full', scoreTone(a.score))} style={{ width: `${a.score * 10}%` }} />
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{a.reason}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="surface p-5">
          <div className="flex items-baseline justify-between">
            <h2>iStart leads by industry</h2>
            <span className="flex items-center gap-3 text-xs text-muted-foreground">
              Priority
              <span className="flex items-center gap-1"><span className="h-3 w-3 rounded-full bg-primary" /> A</span>
              <span className="flex items-center gap-1"><span className="h-3 w-3 rounded-full bg-[#c4b5e6]" /> B</span>
              <span className="flex items-center gap-1"><span className="h-3 w-3 rounded-full bg-[#dcdae5]" /> C</span>
            </span>
          </div>
          <ul className="mt-4 space-y-2.5">
            {industries.map(i => (
              <li key={i.industry} className="grid grid-cols-[10.5rem_minmax(0,1fr)_2rem] items-center gap-3 text-sm">
                <span className="truncate font-semibold" title={i.industry}>{i.industry}</span>
                <div className="flex h-2.5 gap-px overflow-hidden rounded-full" style={{ width: `${(i.total / maxIndustry) * 100}%` }}>
                  {i.a > 0 && <div className="bg-primary" style={{ flex: i.a }} title={`${i.a} priority A`} />}
                  {i.b > 0 && <div className="bg-[#c4b5e6]" style={{ flex: i.b }} title={`${i.b} priority B`} />}
                  {i.c > 0 && <div className="bg-[#dcdae5]" style={{ flex: i.c }} title={`${i.c} priority C`} />}
                </div>
                <span className="text-right font-medium tabular-nums">{i.total}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="surface p-5">
          <h2>Budget split</h2>
          <p className="mt-1 text-xs text-muted-foreground">Share of each month&apos;s growth budget.</p>
          <ul className="mt-4 space-y-3">
            {budget.map(b => (
              <li key={b.item}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="font-semibold">{b.item}</span>
                  <span className="figure text-sm font-semibold">{b.pct}%</span>
                </div>
                <div className="mt-1.5 h-1.5 rounded-full bg-secondary">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${b.pct}%` }} />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{b.note}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="surface overflow-hidden">
        <header className="px-5 pb-3 pt-4">
          <h2>KPI targets</h2>
        </header>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y bg-muted/50 text-left text-xs font-medium text-muted-foreground">
                <th className="px-5 py-2.5">Metric</th>
                <th className="px-3 py-2.5 text-right">Now</th>
                <th className="px-3 py-2.5 text-right">In 30 days</th>
                <th className="px-5 py-2.5 text-right">In 90 days</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {kpis.map(k => (
                <tr key={k.metric}>
                  <td className="px-5 py-2.5 font-semibold">{k.metric}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{k.baseline ?? <span className="text-muted-foreground">Unknown</span>}</td>
                  <td className="px-3 py-2.5 text-right font-medium tabular-nums">{k.target_30d ?? <span className="font-normal text-muted-foreground">Unknown</span>}</td>
                  <td className="px-5 py-2.5 text-right font-medium tabular-nums">{k.target_90d ?? <span className="font-normal text-muted-foreground">Unknown</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="surface overflow-hidden">
        <header className="px-5 pb-3 pt-4">
          <h2>Next 30 days</h2>
        </header>
        <ol className="divide-y border-t">
          {days.map(day => (
            <li key={day} className={cn('grid gap-2 px-5 py-3 sm:grid-cols-[9rem_minmax(0,1fr)]', day === today && 'bg-primary-soft/60')}>
              <span className="text-sm font-medium">
                {longDate(day)}
                {day === today && <span className="ml-2 rounded-full bg-primary px-2 py-0.5 text-[11px] font-medium text-white">Today</span>}
              </span>
              <ul className="space-y-1.5">
                {calendar.filter(c => c.date === day).map((c, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm">
                    <Badge variant={CHANNEL_BADGE[c.channel] ?? 'secondary'} className="mt-0.5 w-[4.75rem] justify-center">{c.channel}</Badge>
                    <span>{c.item}</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}
