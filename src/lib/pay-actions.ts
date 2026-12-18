'use server'

// Founder pay & reserve: Partnership Deed Clause 8, worked out from the money the OS already records.
// Money received comes from logged payments, operating costs from expenses; founders add GST and advances.
// Flow (Deed 8.8): prepare a draft → share it with the other partner → they check it → record it as paid,
// which logs each partner's base pay and profit share and credits the reserve, tax account and growth fund.

import { prisma } from './prisma'
import { requireFounder } from './session'
import { revalidatePath } from 'next/cache'
import { computePay, readPaySettings, validatePaySettings, PAY_SETTING_KEYS, type PaySettings, type PayResult, type PayInputs } from './pay-formula'
import type { FundKind } from '@prisma/client'

const PAGE = '/finance/pay'

function monthRange(year: number, month: number) {
  return { start: new Date(year, month, 1), end: new Date(year, month + 1, 0, 23, 59, 59, 999) }
}

function monthLabel(d: Date) {
  return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
}

function checkMonth(year: number, month: number) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 0 || month > 11 || year < 2020 || year > 2100) {
    throw new Error('Invalid month')
  }
}

function money(n: unknown, field: string) {
  const v = Number(n ?? 0)
  if (!Number.isFinite(v) || v < 0) throw new Error(`${field} must be zero or more`)
  return Math.round(v * 100) / 100
}

async function loadSettings(): Promise<PaySettings> {
  const rows = await prisma.setting.findMany({ where: { key: { startsWith: 'pay_' } }, select: { key: true, value: true } })
  return readPaySettings(rows)
}

// The partners who share pay equally: users with the FOUNDER role (Nimesh and Aditya).
async function loadPartners() {
  return prisma.user.findMany({
    where: { role: 'FOUNDER', isActive: true },
    select: { id: true, name: true },
    orderBy: { name: 'asc' },
  })
}

async function sumPayments(start: Date, end: Date) {
  const r = await prisma.payment.aggregate({ where: { date: { gte: start, lte: end } }, _sum: { amount: true }, _count: true })
  return { total: r._sum.amount ?? 0, count: r._count }
}

async function sumExpenses(start: Date, end: Date) {
  const r = await prisma.expense.aggregate({ where: { date: { gte: start, lte: end } }, _sum: { amount: true }, _count: true })
  return { total: r._sum.amount ?? 0, count: r._count }
}

async function fundBalances(before?: Date, excludePayMonthId?: string) {
  const rows = await prisma.fundEntry.groupBy({
    by: ['fund'],
    where: {
      ...(before ? { date: { lt: before } } : {}),
      ...(excludePayMonthId ? { OR: [{ payMonthId: null }, { payMonthId: { not: excludePayMonthId } }] } : {}),
    },
    _sum: { amount: true },
  })
  const get = (f: FundKind) => rows.find(r => r.fund === f)?._sum.amount ?? 0
  return { reserve: get('RESERVE'), tax: get('TAX'), growth: get('GROWTH') }
}

// Everything the formula needs for a month, except the founder-entered GST and advances.
async function monthBasis(year: number, month: number, payMonthId?: string) {
  const { start, end } = monthRange(year, month)
  const [received, costs, opening] = await Promise.all([
    sumPayments(start, end),
    sumExpenses(start, end),
    fundBalances(start, payMonthId),
  ])

  // Up to 3 months (this one and the two before). Earlier months only count if they have records,
  // so a newly started OS doesn't drag the averages down with empty months.
  const prior: { costs: number | null; netReceipts: number | null }[] = []
  for (const back of [2, 1]) {
    const r = monthRange(year, month - back)
    const [c, p, saved] = await Promise.all([
      sumExpenses(r.start, r.end),
      sumPayments(r.start, r.end),
      prisma.payMonth.findUnique({ where: { month: r.start }, select: { result: true } }),
    ])
    const savedNet = saved ? Number((saved.result as unknown as PayResult).netReceipts) : null
    prior.push({
      costs: c.count > 0 ? c.total : null,
      netReceipts: savedNet ?? (p.count > 0 ? p.total : null),
    })
  }
  const priorCosts = prior.map(p => p.costs).filter((v): v is number => v !== null)
  const priorNetReceipts = prior.map(p => p.netReceipts).filter((v): v is number => v !== null)

  return {
    start,
    moneyReceived: received.total,
    paymentCount: received.count,
    operatingCosts: costs.total,
    expenseCount: costs.count,
    openingReserve: opening.reserve,
    avgOperatingCosts: (priorCosts.reduce((s, v) => s + v, 0) + costs.total) / (priorCosts.length + 1),
    priorNetReceipts,
  }
}

type Manual = { gstCollected: number; unearnedAdvances: number; earnedAdvances: number }

function buildInputs(basis: Awaited<ReturnType<typeof monthBasis>>, manual: Manual, partners: number, settings: PaySettings): PayInputs {
  const gst = settings.gstApplicable ? manual.gstCollected : 0
  const net = basis.moneyReceived - gst - manual.unearnedAdvances + manual.earnedAdvances
  return {
    moneyReceived: basis.moneyReceived,
    gstCollected: gst,
    unearnedAdvances: manual.unearnedAdvances,
    earnedAdvances: manual.earnedAdvances,
    operatingCosts: basis.operatingCosts,
    openingReserve: basis.openingReserve,
    partners,
    avgOperatingCosts: basis.avgOperatingCosts,
    avgNetReceipts: (basis.priorNetReceipts.reduce((s, v) => s + v, 0) + net) / (basis.priorNetReceipts.length + 1),
  }
}

// ============================================
// READ
// ============================================

export async function getPayView(year: number, month: number) {
  await requireFounder()
  checkMonth(year, month)
  const { start } = monthRange(year, month)
  const existing = await prisma.payMonth.findUnique({ where: { month: start } })
  const [settings, partners, basis, balances, bank, history, entries] = await Promise.all([
    loadSettings(),
    loadPartners(),
    monthBasis(year, month, existing?.id),
    fundBalances(),
    prisma.bankBalance.findFirst({ orderBy: { date: 'desc' } }),
    prisma.payMonth.findMany({ orderBy: { month: 'desc' }, take: 12 }),
    prisma.fundEntry.findMany({ orderBy: [{ date: 'desc' }, { createdAt: 'desc' }], take: 25 }),
  ])

  // A shared or paid month is frozen: show exactly what was shared, not today's data.
  const frozen = existing && existing.status !== 'DRAFT'
  return {
    year,
    month,
    label: monthLabel(start),
    settings: frozen ? (existing.settings as unknown as PaySettings) : settings,
    currentSettings: settings,
    partners,
    basis: frozen
      ? { ...basis, moneyReceived: existing.moneyReceived, operatingCosts: existing.operatingCosts, openingReserve: existing.openingReserve }
      : basis,
    manual: {
      gstCollected: existing?.gstCollected ?? 0,
      unearnedAdvances: existing?.unearnedAdvances ?? 0,
      earnedAdvances: existing?.earnedAdvances ?? 0,
    },
    notes: existing?.notes ?? '',
    record: existing
      ? {
          id: existing.id,
          status: existing.status,
          preparedByName: existing.preparedByName,
          preparedById: existing.preparedById,
          sharedAt: existing.sharedAt?.toISOString() ?? null,
          reviewedByName: existing.reviewedByName,
          reviewedAt: existing.reviewedAt?.toISOString() ?? null,
          paidAt: existing.paidAt?.toISOString() ?? null,
          result: existing.result as unknown as PayResult,
        }
      : null,
    balances,
    bank: bank ? { amount: bank.amount, date: bank.date.toISOString() } : null,
    history: history.map(h => ({
      id: h.id,
      label: monthLabel(h.month),
      year: h.month.getFullYear(),
      month: h.month.getMonth(),
      status: h.status,
      result: h.result as unknown as PayResult,
    })),
    entries: entries.map(e => ({
      id: e.id,
      fund: e.fund,
      amount: e.amount,
      date: e.date.toISOString(),
      description: e.description,
      automatic: e.payMonthId !== null,
      createdByName: e.createdByName,
    })),
  }
}

export type PayView = Awaited<ReturnType<typeof getPayView>>

// ============================================
// MONTHLY FLOW (Deed 8.8)
// ============================================

async function saveDraft(year: number, month: number, raw: Manual & { notes?: string }, user: { id: string; name: string }) {
  checkMonth(year, month)
  const { start } = monthRange(year, month)
  const manual: Manual = {
    gstCollected: money(raw.gstCollected, 'GST collected'),
    unearnedAdvances: money(raw.unearnedAdvances, 'Advances not yet earned'),
    earnedAdvances: money(raw.earnedAdvances, 'Earlier advances earned'),
  }
  const existing = await prisma.payMonth.findUnique({ where: { month: start } })
  if (existing && existing.status !== 'DRAFT') throw new Error('This month has been shared. Reopen it before changing anything.')

  const [settings, partners, basis] = await Promise.all([loadSettings(), loadPartners(), monthBasis(year, month, existing?.id)])
  if (partners.length === 0) throw new Error('No partners found (users with the FOUNDER role).')
  const inputs = buildInputs(basis, manual, partners.length, settings)
  const result = computePay(inputs, settings)
  const data = {
    moneyReceived: inputs.moneyReceived,
    gstCollected: inputs.gstCollected,
    unearnedAdvances: inputs.unearnedAdvances,
    earnedAdvances: inputs.earnedAdvances,
    operatingCosts: inputs.operatingCosts,
    openingReserve: inputs.openingReserve,
    settings: settings as object,
    result: result as object,
    notes: raw.notes?.trim() || null,
    preparedById: user.id,
    preparedByName: user.name,
  }
  return prisma.payMonth.upsert({ where: { month: start }, create: { month: start, ...data }, update: data })
}

export async function savePayDraft(year: number, month: number, manual: Manual & { notes?: string }) {
  const user = await requireFounder()
  await saveDraft(year, month, manual, user)
  revalidatePath(PAGE)
}

// Freeze the calculation and share it with the other partner before anything is paid.
export async function sharePayMonth(year: number, month: number, manual: Manual & { notes?: string }) {
  const user = await requireFounder()
  const saved = await saveDraft(year, month, manual, user)
  await prisma.payMonth.update({ where: { id: saved.id }, data: { status: 'SHARED', sharedAt: new Date(), reviewedById: null, reviewedByName: null, reviewedAt: null } })
  await prisma.activity.create({
    data: { entityType: 'PayMonth', entityId: saved.id, action: 'Pay calculation shared', details: monthLabel(saved.month), userId: user.id },
  })
  revalidatePath(PAGE)
}

export async function reopenPayMonth(id: string) {
  const user = await requireFounder()
  const pm = await prisma.payMonth.findUnique({ where: { id } })
  if (!pm) throw new Error('Not found')
  if (pm.status !== 'SHARED') throw new Error('Only a shared month can be reopened.')
  await prisma.payMonth.update({ where: { id }, data: { status: 'DRAFT', sharedAt: null, reviewedById: null, reviewedByName: null, reviewedAt: null } })
  await prisma.activity.create({ data: { entityType: 'PayMonth', entityId: id, action: 'Pay calculation reopened', details: monthLabel(pm.month), userId: user.id } })
  revalidatePath(PAGE)
}

// The other partner confirms they've checked the shared calculation.
export async function confirmPayMonth(id: string) {
  const user = await requireFounder()
  const pm = await prisma.payMonth.findUnique({ where: { id } })
  if (!pm) throw new Error('Not found')
  if (pm.status !== 'SHARED') throw new Error('Only a shared calculation can be checked.')
  if (pm.preparedById === user.id) throw new Error('The other partner should check this, not the person who prepared it.')
  await prisma.payMonth.update({ where: { id }, data: { reviewedById: user.id, reviewedByName: user.name, reviewedAt: new Date() } })
  await prisma.activity.create({ data: { entityType: 'PayMonth', entityId: id, action: 'Pay calculation checked', details: monthLabel(pm.month), userId: user.id } })
  revalidatePath(PAGE)
}

// Record the month as paid: one withdrawal per partner for base pay (and profit share, if any),
// and the tax, reserve and growth-fund movements. The actual bank transfers are done by the founders.
export async function recordPayMonthPaid(id: string, paidOn: string) {
  const user = await requireFounder()
  const pm = await prisma.payMonth.findUnique({ where: { id } })
  if (!pm) throw new Error('Not found')
  if (pm.status !== 'SHARED') throw new Error('Share the calculation with your partner before recording it as paid.')
  const paidDate = new Date(paidOn)
  if (Number.isNaN(paidDate.getTime())) throw new Error('Invalid payment date')

  const result = pm.result as unknown as PayResult & { partners?: number }
  const partners = await loadPartners()
  if (result.basePayPaid > 0 && Math.abs(result.basePayPerPartner * partners.length - result.basePayPaid) > 1) {
    throw new Error('The number of partners has changed since this was shared. Reopen and share it again.')
  }
  const label = monthLabel(pm.month)
  const monthEnd = new Date(pm.month.getFullYear(), pm.month.getMonth() + 1, 0, 12)

  await prisma.$transaction(async tx => {
    const withdrawalIds: string[] = []
    for (const p of partners) {
      if (result.basePayPerPartner > 0) {
        const w = await tx.founderWithdrawal.create({
          data: { userId: p.id, amount: result.basePayPerPartner, date: paidDate, type: 'SALARY', notes: `Base pay, ${label} (Deed 8.3)` },
        })
        withdrawalIds.push(w.id)
      }
      if (result.profitSharePerPartner > 0) {
        const w = await tx.founderWithdrawal.create({
          data: { userId: p.id, amount: result.profitSharePerPartner, date: paidDate, type: 'BONUS', notes: `Profit share, ${label} (Deed 8.5)` },
        })
        withdrawalIds.push(w.id)
      }
    }
    const moves: { fund: FundKind; amount: number; description: string }[] = [
      { fund: 'TAX', amount: result.taxProvision, description: `Tax provision, ${label}` },
      { fund: 'RESERVE', amount: result.toReserve, description: result.toReserve < 0 ? `Loss taken from reserve, ${label}` : `Added to reserve, ${label}` },
      { fund: 'GROWTH', amount: result.toGrowthFund, description: `Added to growth fund, ${label}` },
    ]
    for (const m of moves) {
      if (m.amount === 0) continue
      await tx.fundEntry.create({
        data: { fund: m.fund, amount: m.amount, date: monthEnd, description: m.description, payMonthId: pm.id, createdById: user.id, createdByName: user.name },
      })
    }
    await tx.payMonth.update({
      where: { id: pm.id },
      data: { status: 'PAID', paidAt: paidDate, result: { ...result, withdrawalIds } as object },
    })
    await tx.activity.create({ data: { entityType: 'PayMonth', entityId: pm.id, action: 'Pay recorded as paid', details: label, userId: user.id } })
  })
  revalidatePath(PAGE)
  revalidatePath('/finance/withdrawals')
  revalidatePath('/finance/pnl')
  revalidatePath('/dashboard')
}

// Undo a mistaken "paid" record: removes the withdrawals and fund movements it created and returns the month to shared.
export async function undoPayMonthPaid(id: string) {
  const user = await requireFounder()
  const pm = await prisma.payMonth.findUnique({ where: { id } })
  if (!pm) throw new Error('Not found')
  if (pm.status !== 'PAID') throw new Error('This month is not recorded as paid.')
  const result = pm.result as unknown as PayResult & { withdrawalIds?: string[] }
  const { withdrawalIds = [], ...rest } = result
  await prisma.$transaction([
    prisma.founderWithdrawal.deleteMany({ where: { id: { in: withdrawalIds } } }),
    prisma.fundEntry.deleteMany({ where: { payMonthId: pm.id } }),
    prisma.payMonth.update({ where: { id: pm.id }, data: { status: 'SHARED', paidAt: null, result: rest as object } }),
    prisma.activity.create({ data: { entityType: 'PayMonth', entityId: pm.id, action: 'Pay record undone', details: monthLabel(pm.month), userId: user.id } }),
  ])
  revalidatePath(PAGE)
  revalidatePath('/finance/withdrawals')
  revalidatePath('/finance/pnl')
}

export async function deletePayDraft(id: string) {
  await requireFounder()
  const pm = await prisma.payMonth.findUnique({ where: { id } })
  if (!pm) throw new Error('Not found')
  if (pm.status !== 'DRAFT') throw new Error('Only a draft can be deleted.')
  await prisma.payMonth.delete({ where: { id } })
  revalidatePath(PAGE)
}

// ============================================
// FUNDS
// ============================================

export async function addFundEntry(data: { fund: FundKind; direction: 'IN' | 'OUT'; amount: number; date: string; description: string }) {
  const user = await requireFounder()
  if (!['RESERVE', 'TAX', 'GROWTH'].includes(data.fund)) throw new Error('Unknown fund')
  const amount = money(data.amount, 'Amount')
  if (amount === 0) throw new Error('Amount must be more than zero')
  const date = new Date(data.date)
  if (Number.isNaN(date.getTime())) throw new Error('Invalid date')
  const description = data.description?.trim()
  if (!description) throw new Error('Say what the money was for')
  await prisma.fundEntry.create({
    data: {
      fund: data.fund,
      amount: data.direction === 'OUT' ? -amount : amount,
      date,
      description: description.slice(0, 300),
      createdById: user.id,
      createdByName: user.name,
    },
  })
  revalidatePath(PAGE)
}

export async function deleteFundEntry(id: string) {
  await requireFounder()
  const e = await prisma.fundEntry.findUnique({ where: { id } })
  if (!e) throw new Error('Not found')
  if (e.payMonthId) throw new Error('This entry came from a monthly pay record. Undo that month instead.')
  await prisma.fundEntry.delete({ where: { id } })
  revalidatePath(PAGE)
}

// ============================================
// SETTINGS (Deed 8.10: change only with both partners' written agreement)
// ============================================

export async function savePaySettings(next: PaySettings) {
  const user = await requireFounder()
  const clean: PaySettings = {
    basePayPerPartner: Number(next.basePayPerPartner),
    taxPct: Number(next.taxPct),
    stage2SharePct: Number(next.stage2SharePct),
    stage3SharePct: Number(next.stage3SharePct),
    reserveMonths: Number(next.reserveMonths),
    extendedReserveMonths: Number(next.extendedReserveMonths),
    basePayCapPct: Number(next.basePayCapPct),
    gstApplicable: Boolean(next.gstApplicable),
    taxApplicable: Boolean(next.taxApplicable),
  }
  const err = validatePaySettings(clean)
  if (err) throw new Error(err)
  const before = await loadSettings()
  const changed = (Object.keys(PAY_SETTING_KEYS) as (keyof PaySettings)[]).filter(k => before[k] !== clean[k])
  await prisma.$transaction(
    (Object.entries(PAY_SETTING_KEYS) as [keyof PaySettings, string][]).map(([field, key]) => {
      const v = clean[field]
      const value = typeof v === 'boolean' ? (v ? '1' : '0') : String(v)
      return prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } })
    }),
  )
  if (changed.length) {
    await prisma.activity.create({
      data: {
        entityType: 'Setting',
        entityId: 'pay',
        action: 'Pay settings changed',
        details: changed.map(k => `${k}: ${String(before[k])} → ${String(clean[k])}`).join('; ').slice(0, 1000),
        userId: user.id,
      },
    })
  }
  revalidatePath(PAGE)
}
