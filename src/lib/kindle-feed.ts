// Read-only feed of today's content-calendar posts for the owner's Kindle dashboard.
// Kept free of app imports so its tests run under plain Node (see kindle-feed.test.mjs).
import { timingSafeEqual } from 'node:crypto'

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000

// Same India-date rule as the content calendar page
export const istDayKey = (d: Date) => new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10)

export const istStartOfToday = (now: Date) => new Date(new Date(`${istDayKey(now)}T00:00:00Z`).getTime() - IST_OFFSET_MS)

export type FeedItem = {
  id: string
  channel: string
  title: string
  status: string
  target: string | null
  context: string | null
  body: string
  scheduledFor: Date
}

export type GrowthFeed = {
  today: (Omit<FeedItem, 'scheduledFor'> & { scheduledFor: string })[]
  next: { title: string; channel: string; date: string } | null
}

export function selectGrowthToday(items: FeedItem[], now: Date): GrowthFeed {
  const today = istDayKey(now)
  const byTime = (a: FeedItem, b: FeedItem) =>
    a.scheduledFor.getTime() - b.scheduledFor.getTime() || a.title.localeCompare(b.title)
  const todays = items.filter(i => istDayKey(i.scheduledFor) === today).sort(byTime)
  const upcoming = items.filter(i => istDayKey(i.scheduledFor) > today).sort(byTime)
  const next = todays.length === 0 && upcoming[0]
    ? { title: upcoming[0].title, channel: upcoming[0].channel, date: istDayKey(upcoming[0].scheduledFor) }
    : null
  return { today: todays.map(i => ({ ...i, scheduledFor: i.scheduledFor.toISOString() })), next }
}

export function authorized(header: string | null, key: string | undefined): boolean {
  if (!key || !header) return false
  const want = Buffer.from(`Bearer ${key}`)
  const got = Buffer.from(header)
  return got.length === want.length && timingSafeEqual(got, want)
}
