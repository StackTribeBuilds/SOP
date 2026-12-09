'use client'

import { useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { signOut, useSession } from 'next-auth/react'
import {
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
  { label: null, items: [{ name: 'My day', href: '/bde', icon: Sun }] },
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
        className="pressable lg:hidden fixed top-3 left-3 z-50 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-sun text-ink"
        aria-label="Open menu"
      >
        <Menu className="h-5 w-5" />
      </button>

      {sidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-40 bg-ink/50" onClick={() => setSidebarOpen(false)} />
      )}

      {/* A floating yellow panel, inset from the window edge like a printed card */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-64 p-3 transition-transform duration-200 lg:translate-x-0 lg:p-4 lg:pr-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex min-h-0 flex-1 flex-col rounded-2xl border-2 border-ink bg-sidebar text-sidebar-foreground shadow-[var(--shadow-surface)]">
          <div className="flex items-center justify-between px-4 pb-2 pt-4">
            <Link href={isFounder ? '/dashboard' : '/bde'} className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-lg border-2 border-ink bg-primary shadow-[var(--shadow-press)]">
                <Image src="/logo.jpg" alt="" width={32} height={32} className="h-full w-full object-cover" />
              </span>
              <span className="display text-[22px] leading-none">StackTribe <span className="text-primary">OS</span></span>
            </Link>
            <button type="button" className="lg:hidden text-ink" onClick={() => setSidebarOpen(false)} aria-label="Close menu">
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto px-3 pb-3 pt-2 space-y-4 [scrollbar-width:thin]">
            {navigation.map((group, gi) => (
              <div key={group.label ?? gi} className="space-y-1">
                {group.label && <p className="px-1 pb-0.5 text-[13px] font-extrabold text-ink">{group.label}</p>}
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
                        'group flex items-center gap-2.5 rounded-lg border-2 px-2.5 py-1.5 text-[13.5px] font-semibold transition-colors',
                        active
                          ? 'border-ink bg-sidebar-active text-white shadow-[var(--shadow-press)]'
                          : 'border-transparent text-ink hover:border-ink/80 hover:bg-white/45'
                      )}
                    >
                      <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-white' : 'text-ink/70 group-hover:text-ink')} />
                      {item.name}
                    </Link>
                  )
                })}
              </div>
            ))}
          </nav>

          <div className="border-t-2 border-ink p-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-card text-sm font-extrabold">
                {session?.user?.name?.charAt(0) ?? '·'}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-bold">{session?.user?.name}</p>
                <p className="truncate text-xs font-medium text-sidebar-muted">{role ? ROLE_LABEL[role] ?? role : ''}</p>
              </div>
              <button
                type="button"
                onClick={() => signOut({ callbackUrl: '/login' })}
                className="pressable rounded-lg bg-card p-1.5 text-ink"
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
