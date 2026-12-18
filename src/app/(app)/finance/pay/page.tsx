import { redirect } from 'next/navigation'
import { getPayView } from '@/lib/pay-actions'
import { getCurrentUser } from '@/lib/session'
import { PageHeader } from '@/components/layout/page-header'
import { MonthSelector } from '../pnl/month-selector'
import { PayBoard } from './pay-board'
import { PaySettingsDialog } from './pay-settings-dialog'

export const metadata = { title: 'Pay & reserve' }

export default async function PayPage({ searchParams }: { searchParams: Promise<{ year?: string; month?: string }> }) {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  const params = await searchParams
  const now = new Date()
  // Default to last month: pay for a month is worked out after it ends (Deed 8.8)
  const def = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const year = params.year ? parseInt(params.year) : def.getFullYear()
  const month = params.month ? parseInt(params.month) : def.getMonth()
  const view = await getPayView(year, month)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pay & reserve"
        description={`${view.label}. Founder pay, reserve, tax account and growth fund, worked out by Partnership Deed Clause 8.`}
        actions={
          <div className="flex items-center gap-2">
            <MonthSelector currentYear={year} currentMonth={month} basePath="/finance/pay" />
            <PaySettingsDialog settings={view.currentSettings} />
          </div>
        }
      />
      <PayBoard view={view} userId={user.id} />
    </div>
  )
}
