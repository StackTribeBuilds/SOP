'use client'

import { useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { signOut, useSession } from 'next-auth/react'
import { Scale, Clock,
  BarChart3, BookOpen, Briefcase, CalendarCheck, CalendarClock, CalendarDays, CalendarRange, Columns3, FileSpreadsheet, Stamp,
  FolderKanban, Gauge, Handshake, LineChart, ListChecks, LogOut, Mail, Menu, PiggyBank, Radar, Receipt, ScrollText, Send, Sun, Target,
  TrendingUp, Users, Wallet, X, type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'

type NavItem = { name: string; href: string; icon: LucideIcon; match?: string[] }
type NavGroup = { label: string | null; items: NavItem[] }

// Grouped in the order work flows through the business: sell, grow, deliver, get paid, review
const founderNav: NavGroup[] = [
  {
    label: null,
    items: [
      { name: 'Today', href: '/dashboard', icon: Sun },
      { name: 'Day planner', href: '/planner', icon: Clock },
      { name: 'Command center', href: '/command-center', icon: Radar },
    ],
  },
  {
    label: 'Sell',
    items: [
      { name: 'Leads', href: '/leads', icon: Target, match: ['/leads'] },
      { name: 'Lead board', href: '/leads/kanban', icon: Columns3 },
      { name: 'Pipeline', href: '/sales', icon: TrendingUp },
      { name: 'BDE scorecard', href: '/bde', icon: Gauge, match: ['/bde'] },
    ],
  },
  {
    label: 'Grow',
    items: [
      { name: 'Outreach', href: '/growth/outreach', icon: Send },
      { name: 'Approvals', href: '/growth/approvals', icon: Stamp },
      { name: 'Content calendar', href: '/growth/calendar', icon: CalendarClock },
      { name: 'Growth to-dos', href: '/growth/todos', icon: ListChecks },
    ],
  },
  {
    label: 'Deliver',
    items: [
      { name: 'Clients', href: '/clients', icon: Handshake },
      { name: 'Projects', href: '/projects', icon: FolderKanban },
      { name: 'Emails', href: '/emails', icon: Mail },
    ],
  },
  {
    label: 'Money',
    items: [
      { name: 'Receivables', href: '/finance/receivables', icon: Receipt },
      { name: 'Cash forecast', href: '/finance/forecast', icon: LineChart },
      { name: 'P&L', href: '/finance/pnl', icon: BarChart3 },
      { name: 'Expenses', href: '/finance/expenses', icon: Wallet },
      { name: 'Pay & reserve', href: '/finance/pay', icon: Scale },
      { name: 'Founder pay', href: '/finance/withdrawals', icon: PiggyBank },
    ],
  },
  {
    label: 'Run the company',
    items: [
      { name: 'Daily review', href: '/founder/daily', icon: CalendarCheck },
      { name: 'Weekly meeting', href: '/founder/weekly', icon: CalendarDays },
      { name: 'Monthly review', href: '/founder/monthly', icon: CalendarRange },
      { name: 'KPIs', href: '/reports', icon: ScrollText },
      { name: 'Team', href: '/founder/staff', icon: Users },
      { name: 'SOPs & docs', href: '/founder/documents', icon: BookOpen },
      { name: 'Sheets', href: '/founder/spreadsheets', icon: FileSpreadsheet },
      { name: 'Case studies', href: '/case-studies', icon: Briefcase },
    ],
  },
]

const businessNav: NavGroup[] = [
  { label: null, items: [{ name: 'My day', href: '/bde', icon: Sun }, { name: 'Day planner', href: '/planner', icon: Clock }] },
  {
    label: 'Sell',
    items: [
      { name: 'Leads', href: '/leads', icon: Target, match: ['/leads'] },
      { name: 'Lead board', href: '/leads/kanban', icon: Columns3 },
      { name: 'Pipeline', href: '/sales', icon: TrendingUp },
      { name: 'Emails', href: '/emails', icon: Mail },
    ],
  },
  {
    // View only for the sales team: founders approve and tick things off
    label: 'Grow',
    items: [
      { name: 'Outreach', href: '/growth/outreach', icon: Send },
      { name: 'Approvals', href: '/growth/approvals', icon: Stamp },
      { name: 'Content calendar', href: '/growth/calendar', icon: CalendarClock },
      { name: 'Growth to-dos', href: '/growth/todos', icon: ListChecks },
    ],
  },
  {
    label: 'Resources',
    items: [
      { name: 'SOPs & docs', href: '/bde/documents', icon: BookOpen },
      { name: 'Sheets', href: '/bde/spreadsheets', icon: FileSpreadsheet },
      { name: 'Case studies', href: '/case-studies', icon: Briefcase },
    ],
  },
]

const ROLE_LABEL: Record<string, string> = {
  FOUNDER: 'Founder', CEO: 'CEO', CTO: 'CTO', ADMIN: 'Admin', BDE: 'BDE', BUSINESS_ANALYST: 'Business analyst', DEVELOPER: 'Developer',
}

export function Sidebar() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const pathname = usePathname()
  const { data: session } = useSession()

  const role = session?.user?.role
  const isFounder = role === 'FOUNDER' || role === 'CEO' || role === 'CTO' || role === 'ADMIN'
  const isBusiness = role === 'BDE' || role === 'BUSINESS_ANALYST'
  const navigation = isFounder ? founderNav : isBusiness ? businessNav : []

  // The most specific matching link wins, so /leads/kanban doesn't also light up Leads
  const allItems = navigation.flatMap(g => g.items)
  const activeHref = allItems
    .filter(i => pathname === i.href || pathname.startsWith(i.href + '/'))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href

  return (
    <>
      <button
        type="button"
        onClick={() => setSidebarOpen(true)}
        className="lg:hidden fixed top-3 left-3 z-50 inline-flex h-9 w-9 items-center justify-center rounded-lg border bg-card text-foreground shadow-[var(--shadow-surface)]"
        aria-label="Open menu"
      >
        <Menu className="h-5 w-5" />
      </button>

      {sidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-40 bg-[#18171f]/30" onClick={() => setSidebarOpen(false)} />
      )}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-64 p-3 transition-transform duration-200 lg:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        {/* Floats on the canvas as its own rounded panel */}
        <div className="flex min-h-0 flex-1 flex-col rounded-2xl border bg-sidebar text-sidebar-foreground shadow-[var(--shadow-surface)]">
        <div className="flex h-16 items-center justify-between px-4">
          <Link href={isFounder ? '/dashboard' : '/bde'} className="flex items-center gap-2.5">
            {/* The logo file has wide white margins, so it's scaled up inside a clipped tile */}
            <span className="h-8 w-8 overflow-hidden rounded-lg">
              <Image src="/logo.jpg" alt="" width={64} height={64} className="h-full w-full scale-[2.1] object-cover" />
            </span>
            <span className="font-heading text-[16px] font-bold tracking-[-0.02em]">StackTribe <span className="text-primary">OS</span></span>
          </Link>
          <button type="button" className="lg:hidden text-sidebar-muted" onClick={() => setSidebarOpen(false)} aria-label="Close menu">
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 pb-4 pt-1 space-y-5 [scrollbar-width:thin]">
          {navigation.map((group, gi) => (
            <div key={group.label ?? gi} className="space-y-0.5">
              {group.label && (
                <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-sidebar-muted">{group.label}</p>
              )}
              {group.items.map((item) => {
                const active = item.href === activeHref
                const Icon = item.icon
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setSidebarOpen(false)}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'group flex items-center gap-2.5 rounded-xl px-3 py-2 text-[14px] transition-all',
                      active
                        ? 'bg-brand-gradient font-semibold text-white shadow-[0_6px_16px_-6px_rgba(127,100,193,0.7)]'
                        : 'text-sidebar-foreground/85 hover:bg-[#f3f0fa] hover:text-foreground'
                    )}
                  >
                    <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-white' : 'text-sidebar-muted group-hover:text-primary')} />
                    {item.name}
                  </Link>
                )
              })}
            </div>
          ))}
        </nav>

        <div className="border-t p-3">
          <div className="flex items-center gap-2.5 px-1">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-semibold text-primary-strong">
              {session?.user?.name?.charAt(0) ?? '·'}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium">{session?.user?.name}</p>
              <p className="truncate text-xs text-sidebar-muted">{role ? ROLE_LABEL[role] ?? role : ''}</p>
            </div>
            <button
              type="button"
              onClick={() => signOut({ callbackUrl: '/login' })}
              className="rounded-md p-1.5 text-sidebar-muted hover:bg-muted hover:text-foreground"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
        </div>
      </aside>
    </>
  )
}
