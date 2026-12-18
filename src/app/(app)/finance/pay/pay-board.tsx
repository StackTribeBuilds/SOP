'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Plus, Trash2, Undo2, Send, CheckCircle2, Banknote, RotateCcw } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Stat, StatStrip } from '@/components/layout/page-header'
import { formatCurrency } from '@/lib/utils'
import { computePay, STAGE_INFO, type PayResult } from '@/lib/pay-formula'
import {
  addFundEntry, confirmPayMonth, deleteFundEntry, deletePayDraft, recordPayMonthPaid,
  reopenPayMonth, savePayDraft, sharePayMonth, undoPayMonthPaid, type PayView,
} from '@/lib/pay-actions'

const FUND_LABEL = { RESERVE: 'Reserve', TAX: 'Tax account', GROWTH: 'Growth fund' } as const
const STATUS_LABEL = { DRAFT: 'Draft', SHARED: 'Shared with partner', PAID: 'Paid' } as const
const STATUS_VARIANT = { DRAFT: 'outline', SHARED: 'warning', PAID: 'success' } as const
const STAGE_VARIANT = { 1: 'danger', 2: 'warning', 3: 'success' } as const

const inr = (n: number) => formatCurrency(Math.round(n))
const today = () => new Date().toISOString().slice(0, 10)

export function PayBoard({ view, userId }: { view: PayView; userId: string }) {
  const router = useRouter()
  const { settings, basis, record, partners } = view
  const frozen = !!record && record.status !== 'DRAFT'

  const [gst, setGst] = useState(String(view.manual.gstCollected || ''))
  const [unearned, setUnearned] = useState(String(view.manual.unearnedAdvances || ''))
  const [earned, setEarned] = useState(String(view.manual.earnedAdvances || ''))
  const [notes, setNotes] = useState(view.notes)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [paidOn, setPaidOn] = useState(today())

  const manual = {
    gstCollected: Number(gst) || 0,
    unearnedAdvances: Number(unearned) || 0,
    earnedAdvances: Number(earned) || 0,
  }

  // Live preview while drafting; a shared or paid month shows exactly what was saved.
  const result: PayResult = useMemo(() => {
    if (frozen && record) return record.result
    const g = settings.gstApplicable ? manual.gstCollected : 0
    const net = basis.moneyReceived - g - manual.unearnedAdvances + manual.earnedAdvances
    const avgNet = (basis.priorNetReceipts.reduce((s, v) => s + v, 0) + net) / (basis.priorNetReceipts.length + 1)
    return computePay({
      moneyReceived: basis.moneyReceived, gstCollected: g,
      unearnedAdvances: manual.unearnedAdvances, earnedAdvances: manual.earnedAdvances,
      operatingCosts: basis.operatingCosts, openingReserve: basis.openingReserve,
      partners: Math.max(1, partners.length), avgOperatingCosts: basis.avgOperatingCosts, avgNetReceipts: avgNet,
    }, settings)
  }, [frozen, record, settings, basis, partners.length, manual.gstCollected, manual.unearnedAdvances, manual.earnedAdvances])

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key)
    setError(null)
    try {
      await fn()
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong')
    } finally {
      setBusy(null)
    }
  }

  const fundsTotal = view.balances.reserve + view.balances.tax + view.balances.growth
  const bankGap = view.bank ? view.bank.amount - fundsTotal : null
  const reservePct = result.reserveTarget > 0 ? Math.min(100, (view.balances.reserve / result.reserveTarget) * 100) : 0
  const iPrepared = record?.preparedById === userId
  const stage = STAGE_INFO[result.stage]

  const row = (label: React.ReactNode, value: number, opts: { sign?: '-' | '+'; strong?: boolean; tone?: 'good' | 'bad'; hint?: React.ReactNode } = {}) => (
    <div className={`flex items-start justify-between gap-4 py-1.5 ${opts.strong ? 'rounded bg-muted/50 px-2 font-semibold' : ''}`}>
      <div className="text-sm">
        {label}
        {opts.hint && <div className="text-xs font-normal text-muted-foreground">{opts.hint}</div>}
      </div>
      <span className={`figure text-sm whitespace-nowrap ${opts.tone === 'good' ? 'text-good' : opts.tone === 'bad' ? 'text-bad' : ''}`}>
        {opts.sign === '-' && value !== 0 ? '− ' : opts.sign === '+' && value !== 0 ? '+ ' : ''}{inr(Math.abs(value))}
      </span>
    </div>
  )

  return (
    <div className="space-y-6">
      <StatStrip>
        <Stat label="Reserve" value={inr(view.balances.reserve)} tone={view.balances.reserve >= result.reserveTarget ? 'good' : 'warn'}
          hint={`Target ${inr(result.reserveTarget)} (${settings.reserveMonths} months)`} />
        {(settings.taxApplicable || view.balances.tax !== 0) && (
          <Stat label="Tax account" value={inr(view.balances.tax)} hint="Kept for income tax and statutory dues" />
        )}
        <Stat label="Growth fund" value={inr(view.balances.growth)} hint="Debts → equipment → marketing → hiring" />
        <Stat label="Each partner this month" value={inr(result.totalPerPartner)} featured
          hint={`${inr(result.basePayPerPartner)} base + ${inr(result.profitSharePerPartner)} profit share`} />
      </StatStrip>

      <div className="rounded-lg border px-4 py-3 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={STAGE_VARIANT[result.stage]}>Stage {result.stage}: {stage.name}</Badge>
          <span className="text-sm text-muted-foreground">{stage.summary}</span>
        </div>
        <Progress value={reservePct} />
        <p className="text-xs text-muted-foreground">
          Reserve is {Math.round(reservePct)}% of the {settings.reserveMonths}-month target. Stage 3 starts at {inr(result.extendedReserveTarget)}.
        </p>
      </div>

      {(result.basePayShort || !result.withinCap || (bankGap !== null && Math.abs(bankGap) > 1)) && (
        <div className="space-y-2">
          {result.basePayShort && (
            <div className="rounded-lg border border-bad/20 bg-bad-soft px-4 py-3 text-sm text-bad">
              <span className="font-semibold">Not enough money for full base pay.</span> Both partners are cut equally to {inr(result.basePayPerPartner)} (Deed 8.6).
            </div>
          )}
          {!result.withinCap && (
            <div className="rounded-lg border border-warn/20 bg-warn-soft px-4 py-3 text-sm text-warn">
              <span className="font-semibold">Base pay is above the cap.</span> Total base pay {inr(result.basePayDue)} is more than {Math.round(settings.basePayCapPct * 100)}% of average receipts ({inr(result.basePayCap)}). Review it together (Deed 8.3).
            </div>
          )}
          {bankGap !== null && Math.abs(bankGap) > 1 && (
            <div className="rounded-lg border px-4 py-3 text-sm">
              <span className="font-semibold">Bank check:</span> the bank balance ({inr(view.bank!.amount)}, entered {new Date(view.bank!.date).toLocaleDateString('en-IN')}) is {inr(Math.abs(bankGap))} {bankGap > 0 ? 'more' : 'less'} than the reserve, tax account and growth fund together ({inr(fundsTotal)}).
              {' '}{bankGap > 0 ? 'Add the starting balances under Funds, or this month’s money hasn’t been allocated yet.' : 'Update the bank balance on the dashboard, or record money taken out of a fund.'}
            </div>
          )}
        </div>
      )}

      <div className="grid gap-6 grid-cols-1 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
            <div>
              <CardTitle>{view.label}</CardTitle>
              <CardDescription>Operating costs → base pay → {settings.taxApplicable ? 'tax → ' : ''}reserve → profit share</CardDescription>
            </div>
            <Badge variant={record ? STATUS_VARIANT[record.status] : 'outline'}>{record ? STATUS_LABEL[record.status] : 'Not started'}</Badge>
          </CardHeader>
          <CardContent className="space-y-1">
            {row(<>Money received <Link href="/finance/receivables" className="text-xs text-primary underline">payments</Link></>, basis.moneyReceived,
              { hint: frozen ? undefined : `${basis.paymentCount} payment${basis.paymentCount === 1 ? '' : 's'} logged this month` })}
            {settings.gstApplicable && row('GST inside that money', manual.gstCollected, { sign: '-' })}
            {row('Advances for work not yet delivered', manual.unearnedAdvances, { sign: '-' })}
            {row('Earlier advances, work delivered this month', manual.earnedAdvances, { sign: '+' })}
            {row('Net receipts', result.netReceipts, { strong: true })}
            {row(<>Operating costs <Link href="/finance/expenses" className="text-xs text-primary underline">expenses</Link></>, basis.operatingCosts,
              { sign: '-', hint: frozen ? undefined : `${basis.expenseCount} expense${basis.expenseCount === 1 ? '' : 's'} logged: office rent and electricity under the rent agreement, tools, salaries` })}
            {row(`Base pay (${partners.length} × ${inr(settings.basePayPerPartner)})`, result.basePayPaid, { sign: '-' })}
            {row('Monthly profit', result.monthlyProfit, { strong: true, tone: result.monthlyProfit < 0 ? 'bad' : undefined })}
            {settings.taxApplicable && row(`Tax provision (${Math.round(settings.taxPct * 100)}%)`, result.taxProvision, { sign: '-' })}
            {settings.taxApplicable && row('Distributable surplus', result.distributableSurplus, { strong: true })}
            <Separator className="my-2" />
            {row(`Profit share (${Math.round(result.sharePct * 100)}%, split equally)`, result.profitShareTotal, { hint: result.stage === 1 ? 'None while the reserve is below target' : undefined })}
            {row(result.toReserve < 0 ? 'Taken from the reserve' : 'Added to the reserve', result.toReserve, { tone: result.toReserve < 0 ? 'bad' : 'good' })}
            {row('Added to the growth fund', result.toGrowthFund)}
            {row('Reserve at the end of the month', result.closingReserve, { strong: true })}

            <div className="pt-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Partner</TableHead>
                    <TableHead className="text-right">Base pay</TableHead>
                    <TableHead className="text-right">Profit share</TableHead>
                    <TableHead className="text-right">Total to transfer</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {partners.map(p => (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium">{p.name}</TableCell>
                      <TableCell className="text-right">{inr(result.basePayPerPartner)}</TableCell>
                      <TableCell className="text-right">{inr(result.profitSharePerPartner)}</TableCell>
                      <TableCell className="text-right font-semibold">{inr(result.totalPerPartner)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Prepare, share, pay</CardTitle>
            <CardDescription>Deed 8.8: share the calculation with your partner before paying.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!frozen && (
              <div className="space-y-3">
                {settings.gstApplicable && (
                  <div className="space-y-1">
                    <Label htmlFor="gst">GST inside the money received</Label>
                    <Input id="gst" type="number" min={0} value={gst} onChange={e => setGst(e.target.value)} placeholder="0" />
                  </div>
                )}
                <div className="space-y-1">
                  <Label htmlFor="unearned">Advances for work not yet delivered</Label>
                  <Input id="unearned" type="number" min={0} value={unearned} onChange={e => setUnearned(e.target.value)} placeholder="0" />
                  <p className="text-xs text-muted-foreground">Counted in the month the milestone is delivered.</p>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="earned">Earlier advances, work delivered this month</Label>
                  <Input id="earned" type="number" min={0} value={earned} onChange={e => setEarned(e.target.value)} placeholder="0" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="notes">Notes</Label>
                  <Textarea id="notes" value={notes} onChange={e => setNotes(e.target.value)} rows={2} placeholder="Anything your partner should know" />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" disabled={!!busy} onClick={() => run('save', () => savePayDraft(view.year, view.month, { ...manual, notes }))}>
                    {busy === 'save' ? 'Saving…' : 'Save draft'}
                  </Button>
                  <Button disabled={!!busy} onClick={() => run('share', () => sharePayMonth(view.year, view.month, { ...manual, notes }))}>
                    <Send className="h-4 w-4 mr-2" />{busy === 'share' ? 'Sharing…' : 'Share with partner'}
                  </Button>
                  {record && (
                    <Button variant="ghost" disabled={!!busy} onClick={() => run('del', () => deletePayDraft(record.id))}>Delete draft</Button>
                  )}
                </div>
              </div>
            )}

            {record && record.status === 'SHARED' && (
              <div className="space-y-3">
                <p className="text-sm">
                  Prepared by <span className="font-medium">{record.preparedByName ?? '—'}</span>, shared {record.sharedAt ? new Date(record.sharedAt).toLocaleDateString('en-IN') : ''}.
                </p>
                {record.reviewedAt ? (
                  <p className="text-sm text-good flex items-center gap-1"><CheckCircle2 className="h-4 w-4" /> Checked by {record.reviewedByName} on {new Date(record.reviewedAt).toLocaleDateString('en-IN')}</p>
                ) : iPrepared ? (
                  <p className="text-sm text-muted-foreground">Waiting for your partner to check it. They have 7 days to point out errors.</p>
                ) : (
                  <Button variant="outline" disabled={!!busy} onClick={() => run('confirm', () => confirmPayMonth(record.id))}>
                    <CheckCircle2 className="h-4 w-4 mr-2" />I’ve checked this
                  </Button>
                )}
                <Separator />
                <div className="space-y-1">
                  <Label htmlFor="paidOn">Transferred on</Label>
                  <Input id="paidOn" type="date" value={paidOn} onChange={e => setPaidOn(e.target.value)} />
                  <p className="text-xs text-muted-foreground">
                    Do the bank transfers first. This records each partner’s pay under Founder pay and moves money into the funds.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button disabled={!!busy} onClick={() => run('paid', () => recordPayMonthPaid(record.id, paidOn))}>
                    <Banknote className="h-4 w-4 mr-2" />{busy === 'paid' ? 'Recording…' : 'Record as paid'}
                  </Button>
                  <Button variant="ghost" disabled={!!busy} onClick={() => run('reopen', () => reopenPayMonth(record.id))}>
                    <RotateCcw className="h-4 w-4 mr-2" />Reopen to edit
                  </Button>
                </div>
              </div>
            )}

            {record && record.status === 'PAID' && (
              <div className="space-y-3">
                <p className="text-sm text-good flex items-center gap-1">
                  <CheckCircle2 className="h-4 w-4" /> Paid on {record.paidAt ? new Date(record.paidAt).toLocaleDateString('en-IN') : ''}.
                  {record.reviewedByName ? ` Checked by ${record.reviewedByName}.` : ' Not checked by the other partner.'}
                </p>
                <p className="text-xs text-muted-foreground">Pay is logged under <Link className="underline" href="/finance/withdrawals">Founder pay</Link>; fund movements are listed below.</p>
                <Button variant="ghost" disabled={!!busy} onClick={() => run('undo', () => undoPayMonthPaid(record.id))}>
                  <Undo2 className="h-4 w-4 mr-2" />Undo paid record
                </Button>
              </div>
            )}

            {view.notes && frozen && <p className="text-sm rounded border p-2">{view.notes}</p>}
            {error && <p className="text-sm text-bad">{error}</p>}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
          <div>
            <CardTitle>Funds</CardTitle>
            <CardDescription>Money in and out of the reserve, tax account and growth fund. Monthly pay records add to them automatically.</CardDescription>
          </div>
          <FundEntryDialog taxApplicable={settings.taxApplicable} />
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Fund</TableHead>
                  <TableHead>What for</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {view.entries.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                      No fund entries yet. Start by adding the reserve you already have in the bank (“Add entry” → Reserve → Money in).
                    </TableCell>
                  </TableRow>
                ) : view.entries.map(e => (
                  <TableRow key={e.id}>
                    <TableCell>{new Date(e.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' })}</TableCell>
                    <TableCell><Badge variant="outline">{FUND_LABEL[e.fund]}</Badge></TableCell>
                    <TableCell className="text-sm">
                      {e.description}
                      {e.createdByName && <span className="text-xs text-muted-foreground"> · {e.createdByName}</span>}
                    </TableCell>
                    <TableCell className={`text-right font-medium ${e.amount < 0 ? 'text-bad' : 'text-good'}`}>{e.amount < 0 ? '− ' : '+ '}{inr(Math.abs(e.amount))}</TableCell>
                    <TableCell className="text-right">
                      {!e.automatic && (
                        <Button variant="ghost" size="icon" aria-label="Delete entry" onClick={() => run('fund-del', () => deleteFundEntry(e.id))}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {view.history.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Past months</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Month</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Stage</TableHead>
                    <TableHead className="text-right">Net receipts</TableHead>
                    <TableHead className="text-right">Profit</TableHead>
                    <TableHead className="text-right">Each partner</TableHead>
                    <TableHead className="text-right">To reserve</TableHead>
                    <TableHead className="text-right">To growth</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {view.history.map(h => (
                    <TableRow key={h.id}>
                      <TableCell><Link className="underline" href={`/finance/pay?year=${h.year}&month=${h.month}`}>{h.label}</Link></TableCell>
                      <TableCell><Badge variant={STATUS_VARIANT[h.status]}>{STATUS_LABEL[h.status]}</Badge></TableCell>
                      <TableCell>{h.result.stage}</TableCell>
                      <TableCell className="text-right">{inr(h.result.netReceipts)}</TableCell>
                      <TableCell className="text-right">{inr(h.result.monthlyProfit)}</TableCell>
                      <TableCell className="text-right font-medium">{inr(h.result.totalPerPartner)}</TableCell>
                      <TableCell className="text-right">{inr(h.result.toReserve)}</TableCell>
                      <TableCell className="text-right">{inr(h.result.toGrowthFund)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function FundEntryDialog({ taxApplicable }: { taxApplicable: boolean }) {
  const [open, setOpen] = useState(false)
  const [fund, setFund] = useState<'RESERVE' | 'TAX' | 'GROWTH'>('RESERVE')
  const [direction, setDirection] = useState<'IN' | 'OUT'>('IN')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const router = useRouter()

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setSaving(true)
    setError(null)
    try {
      await addFundEntry({
        fund, direction,
        amount: Number(form.get('amount')),
        date: String(form.get('date')),
        description: String(form.get('description') ?? ''),
      })
      setOpen(false)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline"><Plus className="h-4 w-4 mr-2" /> Add entry</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a fund entry</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Fund</Label>
              <Select value={fund} onValueChange={v => setFund(v as typeof fund)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="RESERVE">Reserve</SelectItem>
                  {taxApplicable && <SelectItem value="TAX">Tax account</SelectItem>}
                  <SelectItem value="GROWTH">Growth fund</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Direction</Label>
              <Select value={direction} onValueChange={v => setDirection(v as typeof direction)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="IN">Money in</SelectItem>
                  <SelectItem value="OUT">Money out (spent)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="amount">Amount (₹)</Label>
              <Input id="amount" name="amount" type="number" min={1} step="any" required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="date">Date</Label>
              <Input id="date" name="date" type="date" defaultValue={today()} required />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="description">What for</Label>
            <Input id="description" name="description" required
              placeholder={direction === 'IN' ? 'e.g. Starting reserve balance' : fund === 'GROWTH' ? 'e.g. Test phone for app QA' : fund === 'TAX' ? 'e.g. Advance tax, Q3' : 'e.g. Covered a slow month'} />
          </div>
          {error && <p className="text-sm text-bad">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Add entry'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
