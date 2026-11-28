'use server';

import { revalidatePath } from 'next/cache';
import type { LeadStage } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { FOUNDER_ROLES, isFounderRole, requireFounder, requireGrowthViewer } from '@/lib/session';
import { sendEmail } from '@/lib/email-actions';
import { OUTCOME_LABEL, type Outcome } from '@/lib/labels';

type Result = { success: true } | { success: false; error: string };

const DAY = 86400000;
const FOLLOW_UP_DAYS = 4;

/**
 * Every prospect that has outreach written for it, with its messages, owner and
 * recent history. Founders and the sales team see the whole list; who may act on
 * a lead is checked in each action.
 */
export async function getOutreachBoard() {
  await requireGrowthViewer();
  const leads = await prisma.lead.findMany({
    where: { outreach: { some: {} } },
    include: {
      owner: { select: { id: true, name: true } },
      outreach: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
    },
    orderBy: [{ nextActionDate: 'asc' }, { company: 'asc' }],
  });

  const activity = await prisma.activity.findMany({
    where: { entityType: 'Lead', entityId: { in: leads.map(l => l.id) } },
    include: { user: { select: { name: true } } },
    orderBy: { createdAt: 'desc' },
  });
  const historyFor = (id: string) => activity.filter(a => a.entityId === id).slice(0, 8);

  const team = await prisma.user.findMany({
    where: { isActive: true, role: { in: [...FOUNDER_ROLES, 'BDE', 'BUSINESS_ANALYST'] } },
    select: { id: true, name: true },
    orderBy: { name: 'asc' },
  });

  return { leads: leads.map(l => ({ ...l, history: historyFor(l.id) })), team };
}

export type OutreachBoard = Awaited<ReturnType<typeof getOutreachBoard>>;
export type OutreachLead = OutreachBoard['leads'][number];

// Founders work every lead; the sales team works the leads assigned to them
async function requireLeadWorker(leadId: string) {
  const user = await requireGrowthViewer();
  const lead = await prisma.lead.findUnique({ where: { id: leadId } });
  if (!lead) return { error: 'This lead no longer exists.' } as const;
  if (!isFounderRole(user.role) && lead.ownerId !== user.id) {
    return { error: 'This lead is assigned to someone else. Ask a founder to assign it to you.' } as const;
  }
  return { user, lead } as const;
}

async function moveStage(leadId: string, from: LeadStage, to: LeadStage, userId: string, extra: Record<string, unknown> = {}) {
  await prisma.lead.update({ where: { id: leadId }, data: { stage: to, ...extra } });
  if (from !== to) {
    // Same shape as the lead page, so the BDE scorecard counts it
    await prisma.activity.create({
      data: { entityType: 'Lead', entityId: leadId, action: 'Stage changed', details: `${from} → ${to}`, userId },
    });
  }
}

function refresh(leadId: string) {
  revalidatePath('/growth/outreach');
  revalidatePath('/growth/approvals');
  revalidatePath(`/leads/${leadId}`);
}

/**
 * Records that a message went out (emailed from the dashboard, from Gmail, on
 * WhatsApp or as a DM). A new lead becomes Contacted and gets a follow-up date.
 */
export async function markOutreachSent(contentId: string): Promise<Result> {
  const item = await prisma.contentItem.findUnique({ where: { id: contentId } });
  if (!item?.leadId) return { success: false, error: 'This message is not linked to a lead.' };
  const auth = await requireLeadWorker(item.leadId);
  if ('error' in auth) return { success: false, error: auth.error! };
  const { user, lead } = auth;
  if (item.status !== 'APPROVED' && item.status !== 'SENT') {
    return { success: false, error: 'A founder needs to approve this message first.' };
  }

  try {
    const now = new Date();
    if (item.status !== 'SENT') {
      await prisma.contentItem.update({ where: { id: item.id }, data: { status: 'SENT', sentAt: now } });
    }
    await prisma.activity.create({
      data: { entityType: 'Lead', entityId: lead.id, action: 'Outreach sent', details: `${item.channel}: ${item.title}`, userId: user.id },
    });
    if (lead.stage === 'NEW') {
      await moveStage(lead.id, 'NEW', 'CONTACTED', user.id, {
        nextAction: 'Follow up if no reply',
        nextActionDate: new Date(now.getTime() + FOLLOW_UP_DAYS * DAY),
      });
    }
    refresh(lead.id);
    return { success: true };
  } catch (error) {
    console.error('Error marking outreach sent:', error);
    return { success: false, error: 'Could not save. Try again.' };
  }
}

/** Sends an outreach email from the company mailbox, logs it, and marks it sent. */
export async function sendOutreachEmail(contentId: string, input: { to: string; subject: string; body: string }): Promise<Result> {
  const item = await prisma.contentItem.findUnique({ where: { id: contentId } });
  if (!item?.leadId) return { success: false, error: 'This message is not linked to a lead.' };
  if (item.status !== 'APPROVED' && item.status !== 'SENT') {
    return { success: false, error: 'A founder needs to approve this message first.' };
  }

  const sent = await sendEmail({
    kind: 'GENERAL',
    context: { leadId: item.leadId },
    to: [input.to],
    cc: [],
    subject: input.subject,
    body: input.body,
    signature: '', // the outreach text carries its own sign-off and address
    attachments: [],
  });
  if (!sent.success) return sent;
  return markOutreachSent(contentId);
}


/**
 * Logs what happened on a call, WhatsApp or email thread, moves the lead to the
 * matching stage and sets the next step.
 */
export async function logOutreachOutcome(leadId: string, outcome: Outcome, note: string, nextDate?: string): Promise<Result> {
  if (!(outcome in OUTCOME_LABEL)) return { success: false, error: 'Pick what happened.' };
  const text = note.trim();
  if ((outcome === 'NOT_INTERESTED' || outcome === 'NOTE') && !text) {
    return { success: false, error: outcome === 'NOTE' ? 'Write the note.' : 'Add the reason they gave.' };
  }
  const auth = await requireLeadWorker(leadId);
  if ('error' in auth) return { success: false, error: auth.error! };
  const { user, lead } = auth;

  const now = Date.now();
  const at = (days: number) => (nextDate ? new Date(`${nextDate}T06:30:00.000Z`) : new Date(now + days * DAY));
  const early = (s: LeadStage) => s === 'NEW' || s === 'CONTACTED';

  try {
    await prisma.activity.create({
      data: {
        entityType: 'Lead', entityId: lead.id, action: 'Added Note / Update',
        details: `${OUTCOME_LABEL[outcome]}${text ? `: ${text}` : ''}`, userId: user.id,
      },
    });

    switch (outcome) {
      case 'NO_ANSWER':
        await moveStage(lead.id, lead.stage, early(lead.stage) ? 'CONTACTED' : lead.stage, user.id, {
          nextAction: 'Try again', nextActionDate: at(2),
        });
        break;
      case 'REPLIED':
        await moveStage(lead.id, lead.stage, early(lead.stage) ? 'CONNECTED' : lead.stage, user.id, {
          nextAction: 'Reply and book a 20-minute call', nextActionDate: at(0),
        });
        break;
      case 'MEETING':
        await moveStage(lead.id, lead.stage, ['NEW', 'CONTACTED', 'CONNECTED', 'QUALIFIED'].includes(lead.stage) ? 'DISCOVERY' : lead.stage, user.id, {
          nextAction: 'Discovery meeting', nextActionDate: at(1),
        });
        break;
      case 'NOT_INTERESTED':
        await moveStage(lead.id, lead.stage, 'LOST', user.id, { lostReason: text, nextAction: 'None', nextActionDate: new Date(now) });
        break;
      case 'WRONG_CONTACT':
        await prisma.lead.update({ where: { id: lead.id }, data: { nextAction: 'Find the right person and number', nextActionDate: at(1) } });
        break;
      case 'NOTE':
        if (nextDate) await prisma.lead.update({ where: { id: lead.id }, data: { nextActionDate: at(0) } });
        break;
    }
    refresh(lead.id);
    return { success: true };
  } catch (error) {
    console.error('Error logging outreach outcome:', error);
    return { success: false, error: 'Could not save. Try again.' };
  }
}

/** Assigns a prospect to a founder or someone on the sales team. Founders only. */
export async function assignOutreachLead(leadId: string, ownerId: string): Promise<Result> {
  const user = await requireFounder();
  const owner = await prisma.user.findFirst({ where: { id: ownerId, isActive: true } });
  if (!owner) return { success: false, error: 'That person is not an active user.' };
  try {
    await prisma.lead.update({ where: { id: leadId }, data: { ownerId } });
    await prisma.activity.create({
      data: { entityType: 'Lead', entityId: leadId, action: 'Assigned', details: `Assigned to ${owner.name}`, userId: user.id },
    });
    refresh(leadId);
    return { success: true };
  } catch (error) {
    console.error('Error assigning lead:', error);
    return { success: false, error: 'Could not save. Try again.' };
  }
}
