'use server'

import { revalidatePath } from 'next/cache'
import type { AuditItemStatus } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { requireFounder } from '@/lib/session'

const STATUS_WORD: Record<AuditItemStatus, string> = { TODO: 'to do', DOING: 'doing', DONE: 'done' }

/** Every fix and legal item in pack order, with the name of whoever last moved it. Founders only. */
export async function getAuditItems() {
  await requireFounder()
  const items = await prisma.auditItem.findMany({ orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }] })
  const ids = [...new Set(items.map(i => i.statusChangedById).filter((id): id is string => !!id))]
  const users = ids.length
    ? await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })
    : []
  const names = new Map(users.map(u => [u.id, u.name]))
  return items.map(i => ({ ...i, statusChangedByName: i.statusChangedById ? names.get(i.statusChangedById) ?? null : null }))
}

export type AuditItemRow = Awaited<ReturnType<typeof getAuditItems>>[number]

/** Moves a fix or legal item to to do / doing / done, and logs who did it. Founders only. */
export async function setAuditItemStatus(id: string, status: AuditItemStatus) {
  const user = await requireFounder()
  try {
    const item = await prisma.auditItem.findUnique({ where: { id } })
    if (!item) return { success: false as const, error: 'That item no longer exists.' }
    if (item.status === status) return { success: true as const }

    await prisma.$transaction([
      prisma.auditItem.update({
        where: { id },
        data: { status, statusChangedAt: new Date(), statusChangedById: user.id },
      }),
      prisma.activity.create({
        data: {
          entityType: 'AuditItem',
          entityId: id,
          action: 'status_changed',
          details: `${item.key}: ${STATUS_WORD[item.status]} → ${STATUS_WORD[status]}`,
          userId: user.id,
        },
      }),
    ])
    revalidatePath('/command-center')
    return { success: true as const }
  } catch (error) {
    console.error('Error updating audit item:', error)
    return { success: false as const, error: 'Could not save. Try again.' }
  }
}
