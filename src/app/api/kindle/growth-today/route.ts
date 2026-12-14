import { NextResponse } from 'next/server'
import { authorized, istStartOfToday, selectGrowthToday } from '@/lib/kindle-feed'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

// Read-only: today's scheduled posts for the owner's Kindle dashboard. Protected by KINDLE_FEED_KEY, no user session.
export async function GET(req: Request) {
  const key = process.env.KINDLE_FEED_KEY
  if (!key) return NextResponse.json({ error: 'feed not configured' }, { status: 503 })
  if (!authorized(req.headers.get('authorization'), key)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const now = new Date()
  const items = await prisma.contentItem.findMany({
    where: { kind: 'POST', scheduledFor: { gte: istStartOfToday(now) } },
    orderBy: { scheduledFor: 'asc' },
    take: 50,
    select: { id: true, channel: true, title: true, status: true, target: true, context: true, body: true, scheduledFor: true },
  })
  const feed = selectGrowthToday(items.map(i => ({ ...i, scheduledFor: i.scheduledFor! })), now)
  return NextResponse.json(feed, { headers: { 'cache-control': 'no-store' } })
}
