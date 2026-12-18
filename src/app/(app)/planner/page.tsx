import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/session'
import { getPlannerDay } from '@/lib/planner-actions'
import { dayTitle, isDayKey } from '@/lib/planner'
import { PageHeader } from '@/components/layout/page-header'
import { PlannerBoard } from './planner-board'

export const metadata = { title: 'Day planner' }

function todayIST() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}

export default async function PlannerPage({ searchParams }: { searchParams: Promise<{ day?: string; user?: string }> }) {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  const params = await searchParams
  const today = todayIST()
  const day = params.day && isDayKey(params.day) ? params.day : today
  const data = await getPlannerDay(day, params.user)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Day planner"
        description={`${dayTitle(day)}. Drag a block onto the day, then move it or stretch it to fit.`}
      />
      <PlannerBoard key={`${data.targetId}-${day}`} data={data} today={today} />
    </div>
  )
}
