// The audit pack's reference data (docs/command-center/data). These don't change
// day to day, so they're read from the repo rather than the database; the fixes
// and legal items, which founders update, live in the AuditItem table.
import scorecardJson from '../../docs/command-center/data/scorecard.json'
import leadsJson from '../../docs/command-center/data/istart-leads.json'
import kpisJson from '../../docs/command-center/data/kpis.json'
import budgetJson from '../../docs/command-center/data/budget.json'
import calendarJson from '../../docs/command-center/data/calendar.json'
import metaJson from '../../docs/command-center/data/meta.json'

export type ScoreArea = { area: string; score: number; reason: string }
export type IStartLead = { name: string; industry: string; city: string; priority: 'A' | 'B' | 'C' }
// null means the figure isn't known yet
export type KpiTarget = { metric: string; baseline: string | null; target_30d: string | null; target_90d: string | null }
export type BudgetLine = { item: string; pct: number; note: string }
export type CalendarEntry = { date: string; channel: string; item: string }

export const scorecard = scorecardJson as ScoreArea[]
export const istartLeads = leadsJson as IStartLead[]
export const kpis = kpisJson as KpiTarget[]
export const budget = budgetJson as BudgetLine[]
export const calendar = calendarJson as CalendarEntry[]
export const auditDate = metaJson.auditDate
