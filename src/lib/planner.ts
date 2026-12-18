// Day planner: time blocks for client work, sales, meetings and company work.
// Pure helpers only (no database), shared by the page, the server actions and the tests.

export type PlannerCategory = 'CLIENT_WORK' | 'SALES' | 'MEETING' | 'COMPANY_WORK'

export const PLANNER_CATEGORIES: { key: PlannerCategory; label: string; hint: string; className: string; dot: string }[] = [
  { key: 'CLIENT_WORK', label: 'Client work', hint: 'Building and delivering client projects', className: 'bg-violet-100 border-violet-400 text-violet-900', dot: 'bg-violet-500' },
  { key: 'SALES', label: 'Sales time', hint: 'Outreach, follow-ups, calls, proposals', className: 'bg-emerald-100 border-emerald-500 text-emerald-900', dot: 'bg-emerald-500' },
  { key: 'MEETING', label: 'Meetings & discussions', hint: 'Client calls, partner talks, reviews', className: 'bg-amber-100 border-amber-500 text-amber-900', dot: 'bg-amber-500' },
  { key: 'COMPANY_WORK', label: 'Company work', hint: 'Finance, hiring, StackTribe OS, admin', className: 'bg-sky-100 border-sky-500 text-sky-900', dot: 'bg-sky-500' },
]

export const CATEGORY_KEYS = PLANNER_CATEGORIES.map(c => c.key)

export const DAY_START = 7 * 60 // 07:00
export const DAY_END = 23 * 60 // 23:00
export const SLOT = 30 // minutes per grid row
export const SNAP = 15 // blocks snap to 15 minutes
export const DEFAULT_SALES_TARGET = 120 // minutes; Nimesh 2 h, Aditya 1 h while the pipeline is thin

export interface BlockLike {
  id?: string
  startMin: number
  endMin: number
  category: PlannerCategory
}

export function snap(min: number, step = SNAP) {
  return Math.round(min / step) * step
}

export function clampBlock(startMin: number, endMin: number) {
  const s = Math.max(DAY_START, Math.min(snap(startMin), DAY_END - SNAP))
  const e = Math.max(s + SNAP, Math.min(snap(endMin), DAY_END))
  return { startMin: s, endMin: e }
}

// Returns an error message, or null if the block is valid and doesn't overlap another (ignoring itself).
export function blockProblem(b: BlockLike, others: BlockLike[]): string | null {
  if (!CATEGORY_KEYS.includes(b.category)) return 'Unknown block type.'
  if (!Number.isInteger(b.startMin) || !Number.isInteger(b.endMin)) return 'Times must be whole minutes.'
  if (b.startMin < 0 || b.endMin > 24 * 60 || b.endMin <= b.startMin) return 'The block must end after it starts.'
  if (b.startMin % SNAP !== 0 || b.endMin % SNAP !== 0) return `Times must be in ${SNAP}-minute steps.`
  const clash = others.find(o => o.id !== b.id && o.startMin < b.endMin && b.startMin < o.endMin)
  if (clash) return `That overlaps a block from ${timeLabel(clash.startMin)} to ${timeLabel(clash.endMin)}.`
  return null
}

export function timeLabel(min: number) {
  const h = Math.floor(min / 60)
  const m = min % 60
  const suffix = h >= 12 ? 'pm' : 'am'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return m === 0 ? `${h12}${suffix}` : `${h12}:${String(m).padStart(2, '0')}${suffix}`
}

export function durationLabel(min: number) {
  const h = Math.floor(min / 60)
  const m = min % 60
  if (h && m) return `${h}h ${m}m`
  return h ? `${h}h` : `${m}m`
}

export function totals(blocks: BlockLike[]) {
  const out = Object.fromEntries(CATEGORY_KEYS.map(k => [k, 0])) as Record<PlannerCategory, number>
  for (const b of blocks) out[b.category] += b.endMin - b.startMin
  return out
}

// 'YYYY-MM-DD' helpers; dates are plain day keys so time zones can't shift a block to another day.
export function isDayKey(s: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`))
}

export function shiftDay(day: string, by: number) {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + by)
  return d.toISOString().slice(0, 10)
}

export function dayTitle(day: string) {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
}
