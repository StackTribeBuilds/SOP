/**
 * Loads the audit's site fixes and legal-risk items into StackTribe OS so their
 * status can be tracked on the Command Center page.
 *
 *   npm run command-center:seed            # dry run: shows what would change
 *   npm run command-center:seed -- --apply # writes it
 *
 * Safe to run again with the same or an updated pack:
 * - Items are matched on `key` (the pack's id, e.g. "fix-03").
 * - A new item takes its status from the file.
 * - An existing item gets its text, owner, risk and order refreshed, but keeps
 *   its status, so a founder's progress is never reset by a re-run.
 *
 * Reads docs/command-center/data/fixes.json and legal.json.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { PrismaClient, type AuditItemKind, type AuditItemStatus } from '@prisma/client'

type FixIn = { id: string; order: number; wave: number; title: string; type: string; owner: string; risk: string; status: string }
type LegalIn = { id: string; order: number; title: string; risk: string; owner: string; effort: string; status: string }

type Row = {
  key: string
  kind: AuditItemKind
  sortOrder: number
  wave: number | null
  title: string
  type: string | null
  owner: string
  risk: string
  effort: string | null
  status: AuditItemStatus
}

const STATUS: Record<string, AuditItemStatus> = { todo: 'TODO', doing: 'DOING', done: 'DONE' }

function read<T>(file: string): T[] {
  return JSON.parse(readFileSync(join(__dirname, '..', 'docs', 'command-center', 'data', file), 'utf8'))
}

function status(key: string, value: string): AuditItemStatus {
  const s = STATUS[value]
  if (!s) throw new Error(`${key}: unknown status "${value}" (expected todo, doing or done)`)
  return s
}

const rows: Row[] = [
  ...read<FixIn>('fixes.json').map(f => ({
    key: f.id, kind: 'FIX' as const, sortOrder: f.order, wave: f.wave, title: f.title, type: f.type,
    owner: f.owner, risk: f.risk, effort: null, status: status(f.id, f.status),
  })),
  ...read<LegalIn>('legal.json').map(l => ({
    key: l.id, kind: 'LEGAL' as const, sortOrder: l.order, wave: null, title: l.title, type: null,
    owner: l.owner, risk: l.risk, effort: l.effort, status: status(l.id, l.status),
  })),
]

async function main() {
  const apply = process.argv.includes('--apply')
  const prisma = new PrismaClient()
  try {
    const existing = new Map((await prisma.auditItem.findMany()).map(i => [i.key, i]))
    let created = 0, updated = 0, same = 0

    for (const row of rows) {
      const { status: initialStatus, ...text } = row
      const current = existing.get(row.key)
      if (!current) {
        created++
        console.log(`  + ${row.key}  ${row.title}`)
        if (apply) await prisma.auditItem.create({ data: { ...text, status: initialStatus } })
        continue
      }
      const changed = (Object.keys(text) as (keyof typeof text)[]).filter(k => current[k] !== text[k])
      if (changed.length === 0) { same++; continue }
      updated++
      console.log(`  ~ ${row.key}  ${changed.join(', ')} changed (status kept: ${current.status})`)
      if (apply) await prisma.auditItem.update({ where: { key: row.key }, data: text })
    }

    console.log(`\n${apply ? 'Done' : 'Dry run'}: ${created} to create, ${updated} to update, ${same} left as they are.`)
    if (!apply && created + updated > 0) console.log('Run again with --apply to write these changes.')
  } finally {
    await prisma.$disconnect()
  }
}

main().catch(e => {
  console.error(e)
  process.exit(1)
})
