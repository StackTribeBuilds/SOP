'use server'

// Day planner: each person plans their own day; founders can look at (not edit) the other partner's day.

import { prisma } from './prisma'
import { FOUNDER_ROLES, requireUser } from './session'
import { revalidatePath } from 'next/cache'
import { blockProblem, isDayKey, shiftDay, type PlannerCategory } from './planner'

const PAGE = '/planner'
const SELECT = { id: true, day: true, startMin: true, endMin: true, category: true, title: true, done: true } as const

function checkDay(day: string) {
  if (!isDayKey(day)) throw new Error('Invalid day')
}

function cleanTitle(t: unknown) {
  const s = typeof t === 'string' ? t.trim().slice(0, 140) : ''
  return s || null
}

export async function getPlannerDay(day: string, forUserId?: string) {
  const me = await requireUser()
  checkDay(day)
  const isFounder = FOUNDER_ROLES.includes(me.role)
  const targetId = forUserId && isFounder ? forUserId : me.id

  const [blocks, people, week] = await Promise.all([
    prisma.plannerBlock.findMany({ where: { userId: targetId, day }, select: SELECT, orderBy: { startMin: 'asc' } }),
    isFounder
      ? prisma.user.findMany({ where: { isActive: true, role: { in: FOUNDER_ROLES } }, select: { id: true, name: true }, orderBy: { name: 'asc' } })
      : Promise.resolve([{ id: me.id, name: me.name }]),
    // The 7 days ending on this day, for the weekly sales-time check
    prisma.plannerBlock.findMany({
      where: { userId: targetId, day: { gte: shiftDay(day, -6), lte: day } },
      select: { day: true, startMin: true, endMin: true, category: true, done: true },
    }),
  ])
  return { day, me: { id: me.id, name: me.name }, targetId, readOnly: targetId !== me.id, people, blocks, week }
}

export type PlannerDay = Awaited<ReturnType<typeof getPlannerDay>>
export type PlannerBlockRow = PlannerDay['blocks'][number]

async function dayBlocks(userId: string, day: string) {
  return prisma.plannerBlock.findMany({ where: { userId, day }, select: { id: true, startMin: true, endMin: true, category: true } })
}

export async function createBlock(data: { day: string; startMin: number; endMin: number; category: PlannerCategory; title?: string }) {
  const me = await requireUser()
  checkDay(data.day)
  const others = await dayBlocks(me.id, data.day)
  const err = blockProblem({ startMin: data.startMin, endMin: data.endMin, category: data.category }, others)
  if (err) throw new Error(err)
  const block = await prisma.plannerBlock.create({
    data: { userId: me.id, day: data.day, startMin: data.startMin, endMin: data.endMin, category: data.category, title: cleanTitle(data.title) },
    select: SELECT,
  })
  revalidatePath(PAGE)
  return block
}

async function ownBlock(id: string, userId: string) {
  const b = await prisma.plannerBlock.findUnique({ where: { id } })
  if (!b || b.userId !== userId) throw new Error('Block not found')
  return b
}

export async function updateBlock(id: string, patch: { startMin?: number; endMin?: number; category?: PlannerCategory; title?: string | null; done?: boolean }) {
  const me = await requireUser()
  const b = await ownBlock(id, me.id)
  const next = {
    id,
    startMin: patch.startMin ?? b.startMin,
    endMin: patch.endMin ?? b.endMin,
    category: (patch.category ?? b.category) as PlannerCategory,
  }
  const err = blockProblem(next, await dayBlocks(me.id, b.day))
  if (err) throw new Error(err)
  const block = await prisma.plannerBlock.update({
    where: { id },
    data: {
      startMin: next.startMin,
      endMin: next.endMin,
      category: next.category,
      ...(patch.title !== undefined ? { title: cleanTitle(patch.title) } : {}),
      ...(patch.done !== undefined ? { done: Boolean(patch.done) } : {}),
    },
    select: SELECT,
  })
  revalidatePath(PAGE)
  return block
}

export async function deleteBlock(id: string) {
  const me = await requireUser()
  await ownBlock(id, me.id)
  await prisma.plannerBlock.delete({ where: { id } })
  revalidatePath(PAGE)
}

// Copy another day's plan onto this day (only into empty time; anything overlapping is skipped).
export async function copyDay(fromDay: string, toDay: string) {
  const me = await requireUser()
  checkDay(fromDay)
  checkDay(toDay)
  if (fromDay === toDay) throw new Error('Pick a different day to copy from.')
  const [source, existing] = await Promise.all([
    prisma.plannerBlock.findMany({ where: { userId: me.id, day: fromDay }, orderBy: { startMin: 'asc' } }),
    dayBlocks(me.id, toDay),
  ])
  if (source.length === 0) throw new Error('Nothing is planned on that day.')
  const placed: { id?: string; startMin: number; endMin: number; category: PlannerCategory }[] = [...existing]
  const toCreate = []
  for (const s of source) {
    const candidate = { startMin: s.startMin, endMin: s.endMin, category: s.category as PlannerCategory }
    if (blockProblem(candidate, placed)) continue
    placed.push(candidate)
    toCreate.push({ userId: me.id, day: toDay, startMin: s.startMin, endMin: s.endMin, category: s.category, title: s.title })
  }
  if (toCreate.length) await prisma.plannerBlock.createMany({ data: toCreate })
  revalidatePath(PAGE)
  return { copied: toCreate.length, skipped: source.length - toCreate.length }
}

export async function clearDay(day: string) {
  const me = await requireUser()
  checkDay(day)
  await prisma.plannerBlock.deleteMany({ where: { userId: me.id, day } })
  revalidatePath(PAGE)
}

