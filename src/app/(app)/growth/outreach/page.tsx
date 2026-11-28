import { redirect } from 'next/navigation';
import { canViewGrowth, getCurrentUser, isFounderRole } from '@/lib/session';
import { getOutreachBoard } from '@/lib/outreach-actions';
import { getEmailSetup } from '@/lib/email/transport';
import { PageHeader, Stat, StatStrip } from '@/components/layout/page-header';
import { OutreachBoard } from './outreach-board';

export const metadata = { title: 'Outreach' };

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY = 86400000;

// "Due" means on or before the end of today in India
function clock() {
  const now = Date.now();
  return { now, endOfToday: Math.floor((now + IST_OFFSET_MS) / DAY) * DAY + DAY - IST_OFFSET_MS };
}

export default async function OutreachPage() {
  const user = await getCurrentUser();
  if (!user || !canViewGrowth(user.role)) redirect('/dashboard');
  const founder = isFounderRole(user.role);

  const { leads, team } = await getOutreachBoard();
  const setup = getEmailSetup();

  const { now, endOfToday } = clock();
  const open = leads.filter(l => l.stage !== 'WON' && l.stage !== 'LOST');
  const sentThisWeek = leads.flatMap(l => l.outreach).filter(i => i.sentAt && new Date(i.sentAt).getTime() >= now - 7 * DAY).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Outreach"
        description={founder
          ? 'Each prospect with its messages. Send the email from here or Gmail, open WhatsApp, or call, then log what happened. Every send and reply is recorded on the lead.'
          : 'Your prospects and their approved messages. Send, call or WhatsApp, then log what happened so the founders see it. You can work the leads assigned to you.'}
      />

      <StatStrip>
        <Stat label="To contact" value={open.filter(l => l.stage === 'NEW').length} />
        <Stat
          label="Follow-ups due"
          value={open.filter(l => l.stage !== 'NEW' && new Date(l.nextActionDate).getTime() <= endOfToday).length}
          tone={open.some(l => l.stage !== 'NEW' && new Date(l.nextActionDate).getTime() <= endOfToday) ? 'warn' : undefined}
        />
        <Stat label="Sent this week" value={sentThisWeek} />
        <Stat label="In conversation" value={open.filter(l => !['NEW', 'CONTACTED'].includes(l.stage)).length} tone="good" />
      </StatStrip>

      <OutreachBoard
        leads={leads}
        team={team}
        me={{ id: user.id, founder }}
        endOfToday={endOfToday}
        mailbox={setup.mode === 'off' ? null : `${setup.fromName} <${setup.from}>`}
      />
    </div>
  );
}
