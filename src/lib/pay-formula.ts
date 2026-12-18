// Founder pay, reserve and surplus: the formula in Partnership Deed Clause 8.
// Pure functions only (no database), so the page can recalculate live and tests can pin the maths.
//
// Order each month (Deed 8.4): operating costs → base pay (equal) → tax provision → reserve → profit share.
// Stages (Deed 8.5): 1 = reserve below 3 months, 2 = at 3 months, 3 = at 6 months.

export interface PaySettings {
  basePayPerPartner: number // ₹ per partner per month (Deed 8.3)
  taxPct: number // share of monthly profit kept for tax, 0–1 (Deed 8.2)
  stage2SharePct: number // founders' share of the surplus in stage 2, 0–1
  stage3SharePct: number // founders' share of the surplus in stage 3, 0–1
  reserveMonths: number // reserve target in months (3)
  extendedReserveMonths: number // extended reserve target in months (6)
  basePayCapPct: number // total base pay should stay under this share of 3-month average net receipts, 0–1
  gstApplicable: boolean // off while StackTribe is not GST-registered: GST field hidden, counted as ₹0
  taxApplicable: boolean // off while no income tax is payable: no tax provision is kept
}

export const DEFAULT_PAY_SETTINGS: PaySettings = {
  basePayPerPartner: 25000,
  taxPct: 0.3,
  stage2SharePct: 0.3,
  stage3SharePct: 0.4,
  reserveMonths: 3,
  extendedReserveMonths: 6,
  basePayCapPct: 0.3,
  // Both off for now: the user confirmed on 19 Dec 2026 that GST and income tax don't apply yet
  gstApplicable: false,
  taxApplicable: false,
}

// Setting keys in the Setting table, and the order the settings form shows them.
export const PAY_SETTING_KEYS: Record<keyof PaySettings, string> = {
  basePayPerPartner: 'pay_base_per_partner',
  taxPct: 'pay_tax_pct',
  stage2SharePct: 'pay_stage2_share_pct',
  stage3SharePct: 'pay_stage3_share_pct',
  reserveMonths: 'pay_reserve_months',
  extendedReserveMonths: 'pay_extended_reserve_months',
  basePayCapPct: 'pay_base_pay_cap_pct',
  gstApplicable: 'pay_gst_applicable',
  taxApplicable: 'pay_tax_applicable',
}

export type PayNumberSetting = Exclude<keyof PaySettings, 'gstApplicable' | 'taxApplicable'>
export type PaySwitchSetting = 'gstApplicable' | 'taxApplicable'
const SWITCHES: PaySwitchSetting[] = ['gstApplicable', 'taxApplicable']

export interface PayInputs {
  moneyReceived: number // all money that reached the bank this month (after TDS)
  gstCollected: number // GST inside that money; it belongs to the government
  unearnedAdvances: number // advances for milestones not yet delivered
  earnedAdvances: number // earlier advances whose milestone was delivered this month
  operatingCosts: number // business expenses paid this month
  openingReserve: number // reserve at the start of the month, excluding tax account and growth fund
  partners: number // number of partners sharing equally (2)
  avgOperatingCosts: number // average monthly operating costs over up to the last 3 months, this month included
  avgNetReceipts: number // average monthly net receipts over up to the last 3 months, this month included
}

export type PayStage = 1 | 2 | 3

export interface PayResult {
  netReceipts: number
  basePayDue: number // all partners together
  basePayPaid: number // all partners together; less than due only when money runs out (Deed 8.6)
  basePayPerPartner: number
  basePayShort: boolean
  monthlyProfit: number
  taxProvision: number
  distributableSurplus: number
  reserveTarget: number
  extendedReserveTarget: number
  stage: PayStage
  sharePct: number
  profitShareTotal: number
  profitSharePerPartner: number
  toReserve: number // negative when a loss is taken from the reserve
  toGrowthFund: number
  closingReserve: number
  totalPerPartner: number
  basePayCap: number // the most total base pay the cap allows
  withinCap: boolean
}

const round = (n: number) => Math.round(n * 100) / 100

export function computePay(i: PayInputs, s: PaySettings): PayResult {
  const partners = Math.max(1, Math.floor(i.partners))
  const gst = s.gstApplicable ? i.gstCollected : 0
  const netReceipts = i.moneyReceived - gst - i.unearnedAdvances + i.earnedAdvances
  const basePayDue = s.basePayPerPartner * partners
  // Base pay is paid while money is available after operating costs, drawing on the reserve if needed;
  // if it can't be paid in full, both partners are cut equally (Deed 8.6).
  const available = Math.max(0, i.openingReserve + netReceipts - i.operatingCosts)
  const basePayPaid = Math.min(basePayDue, available)
  const monthlyProfit = netReceipts - i.operatingCosts - basePayPaid
  const taxProvision = s.taxApplicable ? Math.max(0, monthlyProfit) * s.taxPct : 0
  const distributableSurplus = monthlyProfit - taxProvision

  const monthlyNeed = i.avgOperatingCosts + basePayDue
  const reserveTarget = s.reserveMonths * monthlyNeed
  const extendedReserveTarget = s.extendedReserveMonths * monthlyNeed
  // The stage is set by the reserve at the start of the month
  const stage: PayStage = i.openingReserve >= extendedReserveTarget ? 3 : i.openingReserve >= reserveTarget ? 2 : 1

  const sharePct = distributableSurplus <= 0 ? 0 : stage === 3 ? s.stage3SharePct : stage === 2 ? s.stage2SharePct : 0
  const profitShareTotal = Math.max(0, distributableSurplus) * sharePct
  const retained = distributableSurplus - profitShareTotal

  let toReserve: number
  let toGrowthFund: number
  if (distributableSurplus <= 0) {
    toReserve = distributableSurplus // a loss comes out of the reserve
    toGrowthFund = 0
  } else if (stage === 1) {
    toReserve = retained
    toGrowthFund = 0
  } else if (stage === 2) {
    toReserve = retained / 2
    toGrowthFund = retained / 2
  } else {
    // Stage 3: keep the reserve at the 6-month target first, the rest grows the business
    toReserve = Math.min(retained, Math.max(0, extendedReserveTarget - i.openingReserve))
    toGrowthFund = retained - toReserve
  }

  const basePayCap = s.basePayCapPct * i.avgNetReceipts
  const basePayPerPartner = basePayPaid / partners
  const profitSharePerPartner = profitShareTotal / partners

  return {
    netReceipts: round(netReceipts),
    basePayDue: round(basePayDue),
    basePayPaid: round(basePayPaid),
    basePayPerPartner: round(basePayPerPartner),
    basePayShort: basePayPaid < basePayDue,
    monthlyProfit: round(monthlyProfit),
    taxProvision: round(taxProvision),
    distributableSurplus: round(distributableSurplus),
    reserveTarget: round(reserveTarget),
    extendedReserveTarget: round(extendedReserveTarget),
    stage,
    sharePct,
    profitShareTotal: round(profitShareTotal),
    profitSharePerPartner: round(profitSharePerPartner),
    toReserve: round(toReserve),
    toGrowthFund: round(toGrowthFund),
    closingReserve: round(i.openingReserve + toReserve),
    totalPerPartner: round(basePayPerPartner + profitSharePerPartner),
    basePayCap: round(basePayCap),
    withinCap: basePayDue <= basePayCap,
  }
}

export const STAGE_INFO: Record<PayStage, { name: string; summary: string }> = {
  1: { name: 'Building', summary: 'Reserve is below 3 months. Base pay only; every rupee of surplus goes to the reserve.' },
  2: { name: 'Safe', summary: 'Reserve is at 3 months. Founders share the surplus; the rest is split between the reserve and the growth fund.' },
  3: { name: 'Strong', summary: 'Reserve is at 6 months. A bigger founder share; the rest funds growth once the reserve is topped up.' },
}

// Read settings from Setting rows, falling back to defaults for anything missing or unreadable.
export function readPaySettings(rows: { key: string; value: string }[]): PaySettings {
  const byKey = new Map(rows.map(r => [r.key, r.value]))
  const out = { ...DEFAULT_PAY_SETTINGS }
  for (const [field, key] of Object.entries(PAY_SETTING_KEYS) as [keyof PaySettings, string][]) {
    if (!byKey.has(key)) continue
    const raw = byKey.get(key) as string
    if ((SWITCHES as string[]).includes(field)) {
      if (raw === '1' || raw === '0') out[field as PaySwitchSetting] = raw === '1'
      continue
    }
    const v = Number(raw)
    if (Number.isFinite(v) && v >= 0) out[field as PayNumberSetting] = v
  }
  return out
}

// Check settings someone typed in; returns an error message or null.
export function validatePaySettings(s: PaySettings): string | null {
  for (const f of ['taxPct', 'stage2SharePct', 'stage3SharePct', 'basePayCapPct'] as const) {
    if (!(s[f] >= 0 && s[f] <= 1)) return 'Percentages must be between 0% and 100%.'
  }
  if (!(s.basePayPerPartner >= 0)) return 'Base pay cannot be negative.'
  if (!(s.reserveMonths > 0 && s.extendedReserveMonths >= s.reserveMonths)) return 'The extended reserve must be at least as many months as the reserve.'
  return null
}
