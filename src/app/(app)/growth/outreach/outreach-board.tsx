'use client';

import { useMemo, useState, useTransition } from 'react';
import type { ContentItem, LeadSegment } from '@prisma/client';
import { toast } from 'sonner';
import { Copy, ExternalLink, Mail, MessageCircle, Phone, Send } from 'lucide-react';
import { assignOutreachLead, logOutreachOutcome, markOutreachSent, sendOutreachEmail, type OutreachLead } from '@/lib/outreach-actions';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  CONTENT_STATUS_BADGE, CONTENT_STATUS_LABEL, LEAD_SEGMENT_LABEL, LEAD_STAGE_BADGE, LEAD_STAGE_LABEL, OUTCOME_LABEL, shortDate, type Outcome,
} from '@/lib/labels';
import { cn } from '@/lib/utils';

type Me = { id: string; founder: boolean };
type Member = { id: string; name: string };

const VIEWS = [
  { key: 'todo', label: 'To contact' },
  { key: 'due', label: 'Follow-up due' },
  { key: 'waiting', label: 'Contacted' },
  { key: 'talking', label: 'In conversation' },
  { key: 'closed', label: 'Closed' },
  { key: 'all', label: 'All' },
] as const;
type View = (typeof VIEWS)[number]['key'];

function viewOf(l: OutreachLead, endOfToday: number): Exclude<View, 'all'> {
  if (l.stage === 'WON' || l.stage === 'LOST') return 'closed';
  if (l.stage === 'NEW') return 'todo';
  if (new Date(l.nextActionDate).getTime() <= endOfToday) return 'due';
  return l.stage === 'CONTACTED' ? 'waiting' : 'talking';
}

// The channel name says how a message goes out: "Email · Nimesh", "WhatsApp · BDR", "Call · BDR", "LinkedIn · Nimesh"
type Way = 'email' | 'whatsapp' | 'call' | 'dm';
const wayOf = (item: ContentItem): Way => {
  const c = item.channel.toLowerCase();
  if (c.startsWith('email')) return 'email';
  if (c.startsWith('whatsapp')) return 'whatsapp';
  if (c.startsWith('call')) return 'call';
  return 'dm';
};
const WAY_LABEL: Record<Way, string> = { email: 'Email', whatsapp: 'WhatsApp', call: 'Call script', dm: 'DM' };

// Outreach emails keep their subject on the first line as "Subject: ..."
function splitSubject(body: string) {
  const m = body.match(/^Subject:\s*(.+)\n+/i);
  return m ? { subject: m[1].trim(), text: body.slice(m[0].length) } : { subject: '', text: body };
}

// wa.me wants the number with its country code; Indian numbers are stored as 10 digits
function waNumber(phone: string | null) {
  const digits = (phone ?? '').split(/[,/]/)[0].replace(/\D/g, '');
  if (!digits) return null;
  return digits.length === 10 ? `91${digits}` : digits.replace(/^0+/, '');
}

const firstUrl = (...parts: (string | null | undefined)[]) =>
  parts.map(p => p?.match(/https?:\/\/[^\s)]+/)?.[0]).find(Boolean) ?? null;

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success('Copied');
  } catch {
    toast.error('Copy failed. Select the text and copy it manually.');
  }
}

export function OutreachBoard({
  leads, team, me, endOfToday, mailbox,
}: { leads: OutreachLead[]; team: Member[]; me: Me; endOfToday: number; mailbox: string | null }) {
  const [view, setView] = useState<View>('todo');
  const [segment, setSegment] = useState<LeadSegment | 'all'>('all');
  const [mineOnly, setMineOnly] = useState(!me.founder);
  const [query, setQuery] = useState('');

  const base = useMemo(() => {
    const q = query.trim().toLowerCase();
    return leads.filter(l =>
      (segment === 'all' || l.segment === segment) &&
      (!mineOnly || l.ownerId === me.id) &&
      (!q || [l.company, l.contactName, l.location, l.email, l.phone].some(v => v?.toLowerCase().includes(q))));
  }, [leads, segment, mineOnly, query, me.id]);

  const visible = base.filter(l => view === 'all' || viewOf(l, endOfToday) === view);
  const count = (v: View) => base.filter(l => v === 'all' || viewOf(l, endOfToday) === v).length;
  const segments = [...new Set(leads.map(l => l.segment).filter(Boolean))] as LeadSegment[];

  return (
    <div className="surface overflow-hidden">
      <div className="flex flex-col gap-2 border-b px-3 py-2 lg:flex-row lg:items-center lg:justify-between">
        <nav className="flex gap-1 overflow-x-auto" aria-label="Outreach status">
          {VIEWS.map(v => (
            <button
              key={v.key}
              type="button"
              onClick={() => setView(v.key)}
              aria-pressed={view === v.key}
              className={cn(
                'whitespace-nowrap rounded-full px-3 py-1 text-[13px] font-medium transition-colors',
                view === v.key ? 'bg-foreground text-white' : 'text-muted-foreground hover:bg-[#ebe8f4] hover:text-foreground'
              )}
            >
              {v.label} <span className="figure ml-0.5 opacity-70">{count(v.key)}</span>
            </button>
          ))}
        </nav>
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            aria-label="Segment"
            value={segment}
            onChange={e => setSegment(e.target.value as LeadSegment | 'all')}
            className="h-8 rounded-md border bg-card px-2 text-[13px]"
          >
            <option value="all">All segments</option>
            {segments.map(s => <option key={s} value={s}>{LEAD_SEGMENT_LABEL[s]}</option>)}
          </select>
          <button
            type="button"
            onClick={() => setMineOnly(m => !m)}
            aria-pressed={mineOnly}
            className={cn(
              'h-8 whitespace-nowrap rounded-md border px-2.5 text-[13px] transition-colors',
              mineOnly ? 'border-foreground text-foreground' : 'border-transparent text-muted-foreground hover:bg-muted'
            )}
          >
            Assigned to me
          </button>
          <Input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search" className="h-8 w-40 text-[13px]" />
        </div>
      </div>

      <div className="divide-y">
        {visible.map(l => <LeadCard key={l.id} lead={l} team={team} me={me} mailbox={mailbox} />)}
        {visible.length === 0 && (
          <p className="px-6 py-14 text-center text-sm text-muted-foreground">
            {mineOnly && !me.founder ? 'Nothing assigned to you here. Ask a founder to assign you prospects.' : 'Nothing here.'}
          </p>
        )}
      </div>
    </div>
  );
}

function LeadCard({ lead, team, me, mailbox }: { lead: OutreachLead; team: Member[]; me: Me; mailbox: string | null }) {
  const canWork = me.founder || lead.ownerId === me.id;
  const [tab, setTab] = useState(lead.outreach[0]?.id);
  const [showResearch, setShowResearch] = useState(false);
  const [pending, startTransition] = useTransition();
  const item = lead.outreach.find(i => i.id === tab) ?? lead.outreach[0];
  const phones = (lead.phone ?? '').split(/[,/]/).map(p => p.trim()).filter(Boolean);

  const assign = (ownerId: string) =>
    startTransition(async () => {
      const res = await assignOutreachLead(lead.id, ownerId);
      if (res.success) toast.success('Assigned');
      else toast.error(res.error);
    });

  return (
    <article id={`l-${lead.id}`} className="scroll-mt-20 space-y-3 px-5 py-5 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold leading-snug">
            <a href={`/leads/${lead.id}`} className="hover:underline">{lead.company}</a>
          </h2>
          <p className="text-[13px] text-muted-foreground">
            {[lead.decisionMaker || lead.contactName, lead.location].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {lead.segment && <Badge variant="secondary">{LEAD_SEGMENT_LABEL[lead.segment]}</Badge>}
          <Badge variant={LEAD_STAGE_BADGE[lead.stage]}>{LEAD_STAGE_LABEL[lead.stage]}</Badge>
          {me.founder ? (
            <select
              aria-label="Assigned to"
              value={lead.ownerId}
              disabled={pending}
              onChange={e => assign(e.target.value)}
              className="h-7 rounded-md border bg-card px-1.5 text-xs"
            >
              {team.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          ) : (
            <span className="text-xs text-muted-foreground">{lead.owner.name}</span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
        {lead.email && <a href={`mailto:${lead.email}`} className="inline-flex items-center gap-1 text-primary hover:underline"><Mail className="h-3.5 w-3.5" />{lead.email}</a>}
        {phones.map(p => (
          <a key={p} href={`tel:${p.replace(/[^\d+]/g, '')}`} className="inline-flex items-center gap-1 text-primary hover:underline"><Phone className="h-3.5 w-3.5" />{p}</a>
        ))}
        {lead.website && <a href={lead.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline"><ExternalLink className="h-3.5 w-3.5" />Website</a>}
        <span className="text-muted-foreground">Next: {lead.nextAction} · {shortDate(lead.nextActionDate)}</span>
      </div>

      {lead.problemToSolve && (
        <p className="max-w-[75ch] text-[13px]"><span className="font-medium">Problem to pitch:</span> {lead.problemToSolve}</p>
      )}
      {lead.fitReason && (
        <div className="max-w-[75ch] text-[13px] text-muted-foreground">
          <button type="button" onClick={() => setShowResearch(s => !s)} className="font-medium text-primary hover:underline">
            {showResearch ? 'Hide research' : 'Why this prospect'}
          </button>
          {showResearch && <p className="mt-1 whitespace-pre-wrap">{lead.fitReason}</p>}
        </div>
      )}

      {lead.outreach.length > 1 && (
        <nav className="flex flex-wrap gap-1" aria-label="Messages">
          {lead.outreach.map(i => (
            <button
              key={i.id}
              type="button"
              onClick={() => setTab(i.id)}
              aria-pressed={item?.id === i.id}
              className={cn(
                'whitespace-nowrap rounded-md border px-2.5 py-1 text-[13px] transition-colors',
                item?.id === i.id ? 'border-foreground text-foreground' : 'border-transparent text-muted-foreground hover:bg-muted'
              )}
            >
              {WAY_LABEL[wayOf(i)]}{i.status === 'SENT' ? ' ✓' : ''}
            </button>
          ))}
        </nav>
      )}

      {item && <Message key={item.id} item={item} lead={lead} canWork={canWork} founder={me.founder} mailbox={mailbox} />}

      {canWork && <OutcomeLogger leadId={lead.id} />}

      {lead.history.length > 0 && (
        <details className="max-w-[75ch] text-[13px]">
          <summary className="cursor-pointer text-muted-foreground">History ({lead.history.length})</summary>
          <ul className="mt-2 space-y-1">
            {lead.history.map(h => (
              <li key={h.id} className="text-muted-foreground">
                <span className="figure">{shortDate(h.createdAt)}</span> · {h.user.name}: <span className="text-foreground">{h.action}</span>
                {h.details && ` (${h.details.length > 140 ? `${h.details.slice(0, 140)}…` : h.details})`}
              </li>
            ))}
          </ul>
        </details>
      )}
    </article>
  );
}

function Message({ item, lead, canWork, founder, mailbox }: { item: ContentItem; lead: OutreachLead; canWork: boolean; founder: boolean; mailbox: string | null }) {
  const way = wayOf(item);
  const parsed = splitSubject(item.body);
  const [editing, setEditing] = useState(false);
  const [to, setTo] = useState(lead.email ?? '');
  const [subject, setSubject] = useState(parsed.subject);
  const [body, setBody] = useState(parsed.text);
  const [pending, startTransition] = useTransition();
  const approved = item.status === 'APPROVED' || item.status === 'SENT';
  const wa = waNumber(lead.phone);
  const profile = firstUrl(item.target, item.context);

  const markSent = () =>
    startTransition(async () => {
      const res = await markOutreachSent(item.id);
      if (res.success) toast.success('Logged as sent. Follow-up date set.');
      else toast.error(res.error);
    });

  const send = () =>
    startTransition(async () => {
      const res = await sendOutreachEmail(item.id, { to, subject, body });
      if (res.success) {
        toast.success(`Sent to ${to}`);
        setEditing(false);
      } else toast.error(res.error);
    });

  const gmail = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="outline">{item.channel}</Badge>
        <Badge variant={CONTENT_STATUS_BADGE[item.status]}>{CONTENT_STATUS_LABEL[item.status]}</Badge>
        {item.sentAt && <span className="text-xs text-muted-foreground">Sent {shortDate(item.sentAt)}</span>}
      </div>
      {item.context && <p className="max-w-[75ch] text-[13px] text-muted-foreground">{item.context}</p>}

      {way === 'email' && editing ? (
        <div className="max-w-[75ch] space-y-2">
          <Input aria-label="To" value={to} onChange={e => setTo(e.target.value)} placeholder="name@company.com" />
          <Input aria-label="Subject" value={subject} onChange={e => setSubject(e.target.value)} placeholder="Subject" />
          <Textarea aria-label="Message" value={body} onChange={e => setBody(e.target.value)} rows={14} className="text-[13.5px] leading-relaxed" />
          <p className="text-xs text-muted-foreground">
            {mailbox ? `Sends from ${mailbox}. It is logged on this lead and in Emails.` : 'The company mailbox is not set up, so use Gmail instead.'}
          </p>
        </div>
      ) : (
        <div className="max-w-[75ch] whitespace-pre-wrap break-words rounded-md bg-muted/60 px-4 py-3 text-[13.5px] leading-relaxed">
          {way === 'email' && parsed.subject && <p className="mb-2 font-medium">Subject: {parsed.subject}</p>}
          {parsed.text}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {way === 'email' && canWork && approved && (
          editing ? (
            <>
              <Button size="sm" disabled={pending || !mailbox || !to.trim()} onClick={send}><Send className="h-3.5 w-3.5" /> Send now</Button>
              <Button size="sm" variant="outline" asChild><a href={gmail} target="_blank" rel="noreferrer">Open in Gmail</a></Button>
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
            </>
          ) : (
            <>
              <Button size="sm" onClick={() => setEditing(true)}><Mail className="h-3.5 w-3.5" /> Review & send</Button>
              <Button size="sm" variant="outline" asChild><a href={gmail} target="_blank" rel="noreferrer">Open in Gmail</a></Button>
            </>
          )
        )}
        {way === 'whatsapp' && canWork && approved && wa && (
          <Button size="sm" asChild>
            <a href={`https://wa.me/${wa}?text=${encodeURIComponent(item.body)}`} target="_blank" rel="noreferrer"><MessageCircle className="h-3.5 w-3.5" /> Open WhatsApp</a>
          </Button>
        )}
        {way === 'call' && canWork && lead.phone && (
          <Button size="sm" asChild><a href={`tel:${lead.phone.split(/[,/]/)[0].replace(/[^\d+]/g, '')}`}><Phone className="h-3.5 w-3.5" /> Call</a></Button>
        )}
        {way === 'dm' && profile && (
          <Button size="sm" variant="outline" asChild><a href={profile} target="_blank" rel="noreferrer"><ExternalLink className="h-3.5 w-3.5" /> Open profile</a></Button>
        )}
        <Button size="sm" variant="ghost" onClick={() => copyText(way === 'email' ? `${subject}\n\n${body}` : item.body)}><Copy className="h-3.5 w-3.5" /> Copy</Button>
        {canWork && approved && item.status !== 'SENT' && way !== 'call' && (
          <Button size="sm" variant="outline" disabled={pending} onClick={markSent}>Mark as sent</Button>
        )}
      </div>
      {!approved && (
        <p className="text-xs text-muted-foreground">
          {founder ? 'Approve this in Approvals before it goes out.' : 'Waiting for a founder to approve this message.'}
        </p>
      )}
    </div>
  );
}

const OUTCOMES = Object.keys(OUTCOME_LABEL) as Outcome[];

function OutcomeLogger({ leadId }: { leadId: string }) {
  const [open, setOpen] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>('NO_ANSWER');
  const [note, setNote] = useState('');
  const [date, setDate] = useState('');
  const [pending, startTransition] = useTransition();

  const save = () =>
    startTransition(async () => {
      const res = await logOutreachOutcome(leadId, outcome, note, date || undefined);
      if (!res.success) { toast.error(res.error); return; }
      toast.success('Logged');
      setOpen(false);
      setNote('');
      setDate('');
    });

  if (!open) {
    return <Button size="sm" variant="ghost" className="-ml-2" onClick={() => setOpen(true)}>Log what happened</Button>;
  }

  return (
    <div className="max-w-[75ch] space-y-2 rounded-md border px-3 py-3">
      <div className="flex flex-wrap gap-1">
        {OUTCOMES.map(o => (
          <button
            key={o}
            type="button"
            onClick={() => setOutcome(o)}
            aria-pressed={outcome === o}
            className={cn(
              'rounded-full px-3 py-1 text-[13px] font-medium transition-colors',
              outcome === o ? 'bg-foreground text-white' : 'text-muted-foreground hover:bg-[#ebe8f4] hover:text-foreground'
            )}
          >
            {OUTCOME_LABEL[o]}
          </button>
        ))}
      </div>
      <Textarea
        aria-label="Note"
        value={note}
        onChange={e => setNote(e.target.value)}
        rows={2}
        placeholder={outcome === 'NOT_INTERESTED' ? 'The reason they gave' : 'What they said, who you spoke to, anything useful next time'}
      />
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
          Next step on
          <Input type="date" value={date} onChange={e => setDate(e.target.value)} className="h-8 w-40" />
        </label>
        <Button size="sm" disabled={pending} onClick={save}>Save</Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </div>
  );
}
