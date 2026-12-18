'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Settings2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { savePaySettings } from '@/lib/pay-actions'
import type { PaySettings } from '@/lib/pay-formula'

// Percentages are stored as 0–1 and shown as 0–100.
const PCT: (keyof PaySettings)[] = ['taxPct', 'stage2SharePct', 'stage3SharePct', 'basePayCapPct']

export function PaySettingsDialog({ settings }: { settings: PaySettings }) {
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState<PaySettings>(settings)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const router = useRouter()

  const num = (k: keyof PaySettings) => {
    const v = form[k] as number
    return PCT.includes(k) ? Math.round(v * 1000) / 10 : v
  }
  const setNum = (k: keyof PaySettings, raw: string) => {
    const v = Number(raw)
    setForm(f => ({ ...f, [k]: PCT.includes(k) ? v / 100 : v }))
  }

  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      await savePaySettings(form)
      setOpen(false)
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save')
    } finally {
      setSaving(false)
    }
  }

  const field = (k: keyof PaySettings, label: string, suffix: string, hint?: string) => (
    <div className="space-y-1">
      <Label htmlFor={k}>{label}</Label>
      <div className="flex items-center gap-2">
        <Input id={k} type="number" min={0} step="any" value={num(k)} onChange={e => setNum(k, e.target.value)} />
        <span className="text-sm text-muted-foreground w-16">{suffix}</span>
      </div>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )

  return (
    <Dialog open={open} onOpenChange={o => { setOpen(o); if (o) setForm(settings) }}>
      <DialogTrigger asChild>
        <Button variant="outline"><Settings2 className="h-4 w-4 mr-2" /> Settings</Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Pay settings</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          Change these only after both partners agree in writing (Deed 8.10). Every change is logged.
        </p>
        <div className="space-y-3">
          <label className="flex items-start gap-3 rounded-md border p-3">
            <Checkbox checked={form.gstApplicable} onCheckedChange={v => setForm(f => ({ ...f, gstApplicable: v }))} />
            <span className="text-sm">
              <span className="font-medium">GST applies</span>
              <span className="block text-muted-foreground">Turn on once StackTribe is GST-registered. While off, GST is not asked for and counts as ₹0.</span>
            </span>
          </label>
          <label className="flex items-start gap-3 rounded-md border p-3">
            <Checkbox checked={form.taxApplicable} onCheckedChange={v => setForm(f => ({ ...f, taxApplicable: v }))} />
            <span className="text-sm">
              <span className="font-medium">Keep a tax provision</span>
              <span className="block text-muted-foreground">Turn on once income tax is payable. While off, nothing is set aside for tax.</span>
            </span>
          </label>
          {field('basePayPerPartner', 'Base pay per partner', '₹ / month', 'Equal for both partners (Deed 8.3).')}
          {form.taxApplicable && field('taxPct', 'Tax provision', '% of profit')}
          {field('stage2SharePct', 'Founders’ share in stage 2', '%', 'Split equally between partners.')}
          {field('stage3SharePct', 'Founders’ share in stage 3', '%')}
          {field('reserveMonths', 'Reserve target', 'months')}
          {field('extendedReserveMonths', 'Extended reserve target', 'months')}
          {field('basePayCapPct', 'Base pay cap', '% of receipts', 'Total base pay should stay under this share of the 3-month average.')}
        </div>
        {error && <p className="text-sm text-bad">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save settings'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
