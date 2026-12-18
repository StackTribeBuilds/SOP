'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronLeft, ChevronRight, Copy, Eraser, GripVertical, Check, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Progress } from '@/components/ui/progress'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import {
  PLANNER_CATEGORIES, DAY_START, DAY_END, SLOT, SNAP, DEFAULT_SALES_TARGET,
  blockProblem, durationLabel, shiftDay, snap, timeLabel, totals, type PlannerCategory,
} from '@/lib/planner'
import { clearDay, copyDay, createBlock, deleteBlock, updateBlock, type PlannerBlockRow, type PlannerDay } from '@/lib/planner-actions'

const PX_PER_MIN = 1.2 // 30 minutes = 36px
const GRID_HEIGHT = (DAY_END - DAY_START) * PX_PER_MIN
const CAT = Object.fromEntries(PLANNER_CATEGORIES.map(c => [c.key, c])) as Record<PlannerCategory, (typeof PLANNER_CATEGORIES)[number]>
const DRAG_TYPE = 'application/x-stacktribe-block'

type Drag = { id: string; mode: 'move' | 'resize'; startY: number; orig: { startMin: number; endMin: number }; moved: boolean }

export function PlannerBoard({ data, today }: { data: PlannerDay; today: string }) {
  const router = useRouter()
  const [blocks, setBlocks] = useState<PlannerBlockRow[]>(data.blocks)
  const [selected, setSelected] = useState<PlannerCategory>('CLIENT_WORK')
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<PlannerBlockRow | null>(null)
  const [hoverMin, setHoverMin] = useState<number | null>(null)
  const [now, setNow] = useState<number | null>(null)
  const gridRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<Drag | null>(null)
  const readOnly = data.readOnly

  useEffect(() => {
    const tick = () => {
      const d = new Date()
      setNow(d.getHours() * 60 + d.getMinutes())
    }
    tick()
    const t = setInterval(tick, 60_000)
    return () => clearInterval(t)
  }, [])

  // Scroll so the morning (or the current time) is in view
  useEffect(() => {
    const el = gridRef.current?.parentElement
    if (!el) return
    const target = data.day === today && now ? now - 60 : 9 * 60
    el.scrollTop = Math.max(0, (target - DAY_START) * PX_PER_MIN)
    // only on first render for this day
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const go = (params: { day?: string; user?: string }) => {
    const q = new URLSearchParams()
    q.set('day', params.day ?? data.day)
    const user = params.user ?? (data.readOnly ? data.targetId : undefined)
    if (user && user !== data.me.id) q.set('user', user)
    router.push(`/planner?${q.toString()}`)
  }

  const minuteAt = (clientY: number) => {
    const rect = gridRef.current!.getBoundingClientRect()
    return DAY_START + (clientY - rect.top) / PX_PER_MIN
  }

  const fail = (e: unknown) => setError(e instanceof Error ? e.message : 'Something went wrong')

  // Place a new block at a minute: 1 hour long, shortened to fit before the next block.
  const place = async (category: PlannerCategory, atMin: number) => {
    if (readOnly) return
    setError(null)
    const startMin = Math.min(DAY_END - SNAP, Math.max(DAY_START, Math.floor(atMin / SLOT) * SLOT))
    let endMin = Math.min(startMin + 60, DAY_END)
    const next = blocks.filter(b => b.startMin >= startMin).sort((a, b) => a.startMin - b.startMin)[0]
    if (next && next.startMin < endMin) endMin = next.startMin
    const problem = endMin <= startMin ? 'That time is already taken.' : blockProblem({ startMin, endMin, category }, blocks)
    if (problem) return setError(problem)
    const temp: PlannerBlockRow = { id: `temp-${Date.now()}`, day: data.day, startMin, endMin, category, title: null, done: false }
    setBlocks(bs => [...bs, temp])
    try {
      const created = await createBlock({ day: data.day, startMin, endMin, category })
      setBlocks(bs => bs.map(b => (b.id === temp.id ? created : b)))
    } catch (e) {
      setBlocks(bs => bs.filter(b => b.id !== temp.id))
      fail(e)
    }
  }

  const save = async (id: string, patch: Parameters<typeof updateBlock>[1], before: PlannerBlockRow) => {
    try {
      const updated = await updateBlock(id, patch)
      setBlocks(bs => bs.map(b => (b.id === id ? updated : b)))
    } catch (e) {
      setBlocks(bs => bs.map(b => (b.id === id ? before : b)))
      fail(e)
    }
  }

  // ---- moving and resizing existing blocks (pointer events: works with mouse, pen and touch)
  const onBlockPointerDown = (e: React.PointerEvent, b: PlannerBlockRow, mode: Drag['mode']) => {
    if (readOnly || b.id.startsWith('temp-')) return
    e.stopPropagation()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    dragRef.current = { id: b.id, mode, startY: e.clientY, orig: { startMin: b.startMin, endMin: b.endMin }, moved: false }
  }

  const onBlockPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current
    if (!d) return
    const delta = snap((e.clientY - d.startY) / PX_PER_MIN)
    if (delta !== 0) d.moved = true
    setBlocks(bs => bs.map(b => {
      if (b.id !== d.id) return b
      if (d.mode === 'resize') {
        const endMin = Math.min(DAY_END, Math.max(d.orig.startMin + SNAP, d.orig.endMin + delta))
        return { ...b, endMin }
      }
      const len = d.orig.endMin - d.orig.startMin
      const startMin = Math.min(DAY_END - len, Math.max(DAY_START, d.orig.startMin + delta))
      return { ...b, startMin, endMin: startMin + len }
    }))
  }

  const onBlockPointerUp = (b: PlannerBlockRow) => {
    const d = dragRef.current
    dragRef.current = null
    if (!d) return
    if (!d.moved) {
      setEditing(b)
      return
    }
    const current = blocks.find(x => x.id === d.id)
    if (!current) return
    const before = { ...current, ...d.orig }
    if (current.startMin === d.orig.startMin && current.endMin === d.orig.endMin) return
    const problem = blockProblem(current, blocks)
    if (problem) {
      setBlocks(bs => bs.map(x => (x.id === d.id ? before : x)))
      return setError(problem)
    }
    setError(null)
    save(d.id, { startMin: current.startMin, endMin: current.endMin }, before)
  }

  // ---- dropping a new block from the palette
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setHoverMin(null)
    const cat = e.dataTransfer.getData(DRAG_TYPE) as PlannerCategory
    if (CAT[cat]) place(cat, minuteAt(e.clientY))
  }

  const sum = totals(blocks)
  const planned = Object.values(sum).reduce((s, v) => s + v, 0)
  const doneSales = blocks.filter(b => b.category === 'SALES' && b.done).reduce((s, b) => s + b.endMin - b.startMin, 0)
  const weekSales = data.week.filter(b => b.category === 'SALES').reduce((s, b) => s + b.endMin - b.startMin, 0)
  const daysWithPlan = new Set(data.week.map(b => b.day)).size
  const rows = Array.from({ length: (DAY_END - DAY_START) / SLOT }, (_, i) => DAY_START + i * SLOT)

  return (
    <div className="grid gap-6 grid-cols-1 lg:grid-cols-[280px_1fr]">
      <div className="space-y-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">{readOnly ? 'Block types' : 'Drag onto your day'}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {PLANNER_CATEGORIES.map(c => (
              <div
                key={c.key}
                draggable={!readOnly}
                onDragStart={e => {
                  e.dataTransfer.setData(DRAG_TYPE, c.key)
                  e.dataTransfer.effectAllowed = 'copy'
                  setSelected(c.key)
                }}
                onClick={() => setSelected(c.key)}
                className={cn(
                  'flex items-start gap-2 rounded-md border-l-4 border px-3 py-2 select-none',
                  c.className,
                  !readOnly && 'cursor-grab active:cursor-grabbing',
                  selected === c.key && !readOnly && 'ring-2 ring-primary ring-offset-1',
                )}
              >
                {!readOnly && <GripVertical className="h-4 w-4 mt-0.5 opacity-50 shrink-0" />}
                <div className="min-w-0">
                  <div className="text-sm font-medium">{c.label}</div>
                  <div className="text-xs opacity-75">{c.hint}</div>
                </div>
                <span className="ml-auto text-xs font-medium whitespace-nowrap">{sum[c.key] ? durationLabel(sum[c.key]) : ''}</span>
              </div>
            ))}
            {!readOnly && <p className="text-xs text-muted-foreground pt-1">On a phone: tap a type, then tap a time on the day.</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Sales time</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>
              <div className="flex justify-between"><span>Planned today</span><span className="font-medium">{durationLabel(sum.SALES || 0)} of {durationLabel(DEFAULT_SALES_TARGET)}</span></div>
              <Progress className="mt-1" value={Math.min(100, (sum.SALES / DEFAULT_SALES_TARGET) * 100)} />
            </div>
            <div className="flex justify-between"><span>Done today</span><span className="font-medium">{durationLabel(doneSales)}</span></div>
            <div className="flex justify-between"><span>Last 7 days</span><span className="font-medium">{durationLabel(weekSales)}</span></div>
            {sum.SALES < DEFAULT_SALES_TARGET && planned > 0 && (
              <p className="text-xs text-warn">Less than {durationLabel(DEFAULT_SALES_TARGET)} of sales planned. Protect it before client work fills the day.</p>
            )}
            <p className="text-xs text-muted-foreground">Planned on {daysWithPlan} of the last 7 days. Total planned today: {durationLabel(planned)}.</p>
          </CardContent>
        </Card>
      </div>

      <Card className="min-w-0">
        <CardHeader className="flex flex-row flex-wrap items-center gap-2 space-y-0 pb-3">
          <Button variant="outline" size="icon" aria-label="Previous day" onClick={() => go({ day: shiftDay(data.day, -1) })}><ChevronLeft className="h-4 w-4" /></Button>
          <Input type="date" className="w-[150px]" value={data.day} onChange={e => e.target.value && go({ day: e.target.value })} />
          <Button variant="outline" size="icon" aria-label="Next day" onClick={() => go({ day: shiftDay(data.day, 1) })}><ChevronRight className="h-4 w-4" /></Button>
          {data.day !== today && <Button variant="ghost" onClick={() => go({ day: today })}>Today</Button>}
          {data.people.length > 1 && (
            <Select value={data.targetId} onValueChange={v => go({ user: v })}>
              <SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                {data.people.map(p => <SelectItem key={p.id} value={p.id}>{p.id === data.me.id ? `${p.name} (me)` : p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          {!readOnly && (
            <div className="ml-auto flex gap-2">
              <Button variant="outline" onClick={async () => {
                setError(null)
                try {
                  const r = await copyDay(shiftDay(data.day, -1), data.day)
                  if (r.skipped) setError(`${r.skipped} block${r.skipped === 1 ? '' : 's'} skipped because the time was already taken.`)
                  router.refresh()
                } catch (e) { fail(e) }
              }}>
                <Copy className="h-4 w-4 mr-2" />Copy previous day
              </Button>
              {blocks.length > 0 && (
                <Button variant="ghost" onClick={async () => {
                  if (!confirm('Remove every block on this day?')) return
                  try { await clearDay(data.day); setBlocks([]) } catch (e) { fail(e) }
                }}>
                  <Eraser className="h-4 w-4 mr-2" />Clear
                </Button>
              )}
            </div>
          )}
        </CardHeader>
        <CardContent>
          {readOnly && <p className="mb-3 text-sm text-muted-foreground">You’re looking at {data.people.find(p => p.id === data.targetId)?.name}’s day. Only they can change it.</p>}
          {error && <p className="mb-3 rounded-md bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p>}
          <div className="max-h-[70vh] overflow-y-auto rounded-md border">
            <div className="relative flex" style={{ height: GRID_HEIGHT }}>
              <div className="w-14 shrink-0 border-r bg-muted/30">
                {rows.map(m => (
                  <div key={m} className="relative text-[11px] text-muted-foreground" style={{ height: SLOT * PX_PER_MIN }}>
                    {m % 60 === 0 && <span className="absolute -top-2 right-2 bg-card px-0.5">{m === DAY_START ? '' : timeLabel(m)}</span>}
                  </div>
                ))}
              </div>
              <div
                ref={gridRef}
                className={cn('relative flex-1', !readOnly && 'cursor-copy')}
                onDragOver={e => {
                  if (readOnly || !e.dataTransfer.types.includes(DRAG_TYPE)) return
                  e.preventDefault()
                  e.dataTransfer.dropEffect = 'copy'
                  setHoverMin(Math.floor((minuteAt(e.clientY) - DAY_START) / SLOT) * SLOT + DAY_START)
                }}
                onDragLeave={() => setHoverMin(null)}
                onDrop={onDrop}
                onClick={e => {
                  if (e.target !== e.currentTarget) return
                  place(selected, minuteAt(e.clientY))
                }}
              >
                {rows.map(m => (
                  <div key={m} className={cn('pointer-events-none border-b', m % 60 === 30 ? 'border-dashed border-border/50' : 'border-border')} style={{ height: SLOT * PX_PER_MIN }} />
                ))}

                {hoverMin !== null && (
                  <div className="pointer-events-none absolute inset-x-1 rounded border-2 border-dashed border-primary/60 bg-primary/5"
                    style={{ top: (hoverMin - DAY_START) * PX_PER_MIN, height: 60 * PX_PER_MIN }} />
                )}

                {data.day === today && now !== null && now >= DAY_START && now <= DAY_END && (
                  <div className="pointer-events-none absolute inset-x-0 z-20 border-t-2 border-bad" style={{ top: (now - DAY_START) * PX_PER_MIN }}>
                    <span className="absolute -left-1 -top-[5px] h-2 w-2 rounded-full bg-bad" />
                  </div>
                )}

                {blocks.map(b => {
                  const c = CAT[b.category]
                  const height = (b.endMin - b.startMin) * PX_PER_MIN
                  return (
                    <div
                      key={b.id}
                      onPointerDown={e => onBlockPointerDown(e, b, 'move')}
                      onPointerMove={onBlockPointerMove}
                      onPointerUp={() => onBlockPointerUp(b)}
                      onClick={e => { e.stopPropagation(); if (readOnly) setEditing(b) }}
                      className={cn(
                        'absolute inset-x-1 z-10 overflow-hidden rounded-md border-l-4 border px-2 py-1 text-xs shadow-sm touch-none select-none',
                        c.className,
                        !readOnly && 'cursor-move',
                        b.done && 'opacity-60',
                        b.id.startsWith('temp-') && 'animate-pulse',
                      )}
                      style={{ top: (b.startMin - DAY_START) * PX_PER_MIN, height }}
                    >
                      <div className="flex items-center gap-1 font-medium">
                        {b.done && <Check className="h-3 w-3 shrink-0" />}
                        <span className={cn('truncate', b.done && 'line-through')}>{b.title || c.label}</span>
                      </div>
                      {height >= 30 && (
                        <div className="opacity-75">{timeLabel(b.startMin)}–{timeLabel(b.endMin)} · {durationLabel(b.endMin - b.startMin)}{b.title ? ` · ${c.label}` : ''}</div>
                      )}
                      {!readOnly && (
                        <div
                          aria-label="Change length"
                          onPointerDown={e => onBlockPointerDown(e, b, 'resize')}
                          onPointerMove={onBlockPointerMove}
                          onPointerUp={e => { e.stopPropagation(); onBlockPointerUp(b) }}
                          className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize hover:bg-black/10"
                        />
                      )}
                    </div>
                  )
                })}

                {blocks.length === 0 && (
                  <div className="pointer-events-none absolute inset-x-0 top-24 text-center text-sm text-muted-foreground">
                    {readOnly ? 'Nothing planned on this day.' : 'Nothing planned yet. Drag a block here, or copy the previous day.'}
                  </div>
                )}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <BlockDialog
        key={editing?.id ?? 'none'}
        block={editing}
        readOnly={readOnly}
        onClose={() => setEditing(null)}
        onSave={async patch => {
          if (!editing) return
          const before = editing
          setBlocks(bs => bs.map(b => (b.id === before.id ? { ...b, ...patch } as PlannerBlockRow : b)))
          setEditing(null)
          setError(null)
          await save(before.id, patch, before)
        }}
        onDelete={async () => {
          if (!editing) return
          const before = editing
          setBlocks(bs => bs.filter(b => b.id !== before.id))
          setEditing(null)
          try { await deleteBlock(before.id) } catch (e) { setBlocks(bs => [...bs, before]); fail(e) }
        }}
      />
    </div>
  )
}

function BlockDialog({ block, readOnly, onClose, onSave, onDelete }: {
  block: PlannerBlockRow | null
  readOnly: boolean
  onClose: () => void
  onSave: (patch: { title: string | null; category: PlannerCategory; done: boolean; startMin: number; endMin: number }) => void
  onDelete: () => void
}) {
  // The parent gives this a key per block, so state starts from the block each time it opens
  const [title, setTitle] = useState(block?.title ?? '')
  const [category, setCategory] = useState<PlannerCategory>((block?.category as PlannerCategory) ?? 'CLIENT_WORK')
  const [done, setDone] = useState(block?.done ?? false)
  const [start, setStart] = useState(toHHMM(block?.startMin ?? 540))
  const [end, setEnd] = useState(toHHMM(block?.endMin ?? 600))

  return (
    <Dialog open={!!block} onOpenChange={o => { if (!o) onClose() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{readOnly ? (block?.title || (block && CAT[block.category as PlannerCategory].label)) : 'Edit block'}</DialogTitle>
        </DialogHeader>
        {readOnly ? (
          block && <p className="text-sm">{CAT[block.category as PlannerCategory].label}, {timeLabel(block.startMin)}–{timeLabel(block.endMin)}{block.done ? ', done' : ''}</p>
        ) : (
          <form
            id="block-form"
            className="space-y-3"
            onSubmit={e => {
              e.preventDefault()
              const s = fromHHMM(start)
              const en = fromHHMM(end)
              onSave({ title: title.trim() || null, category, done, startMin: snap(s), endMin: snap(en) })
            }}
          >
            <div className="space-y-1">
              <Label htmlFor="block-title">What</Label>
              <Input id="block-title" value={title} onChange={e => setTitle(e.target.value)} maxLength={140} placeholder="e.g. Follow up 5 leads, Acme app sprint" autoFocus />
            </div>
            <div className="space-y-1">
              <Label>Type</Label>
              <Select value={category} onValueChange={v => setCategory(v as PlannerCategory)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PLANNER_CATEGORIES.map(c => <SelectItem key={c.key} value={c.key}>{c.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="block-start">From</Label>
                <Input id="block-start" type="time" step={SNAP * 60} value={start} onChange={e => setStart(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="block-end">To</Label>
                <Input id="block-end" type="time" step={SNAP * 60} value={end} onChange={e => setEnd(e.target.value)} />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={done} onCheckedChange={setDone} /> Done
            </label>
          </form>
        )}
        <DialogFooter className="gap-2">
          {!readOnly && <Button type="button" variant="ghost" className="mr-auto text-bad" onClick={onDelete}><Trash2 className="h-4 w-4 mr-2" />Delete</Button>}
          <Button type="button" variant="outline" onClick={onClose}>{readOnly ? 'Close' : 'Cancel'}</Button>
          {!readOnly && <Button type="submit" form="block-form">Save</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function toHHMM(min: number) {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
}

function fromHHMM(s: string) {
  const [h, m] = s.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}
