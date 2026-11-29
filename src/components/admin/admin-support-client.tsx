'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { ClipboardList, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, Textarea } from '@/components/ui/input';

type Ticket = { id: string; subject: string; category: string; priority: string; status: string; message: string; orderId: string | null; assignedAdminUserId: string | null; createdAt: string; customerName: string; customerEmail: string };
const fetcher = async (url: string) => { const response = await fetch(url, { cache: 'no-store' }); const json = await response.json(); if (!response.ok) throw new Error(json.error?.message ?? 'Unable to load tickets.'); return json.data; };
const statuses = ['OPEN', 'IN_PROGRESS', 'WAITING_FOR_CUSTOMER', 'ESCALATED', 'RESOLVED', 'CLOSED'];
const priorities = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];

export function AdminSupportClient() {
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const { data, error, isLoading, mutate } = useSWR<{ tickets: Ticket[] }>(`/api/admin/support?status=${statusFilter}&priority=${priorityFilter}`, fetcher);
  const [busyId, setBusyId] = useState('');
  const [notice, setNotice] = useState('');
  async function update(ticketId: string, status: string | undefined, priority: string | undefined, internalNote: string, reply: string, assignToMe = false) {
    setBusyId(ticketId); setNotice('');
    try {
      const response = await fetch(`/api/admin/support/${ticketId}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...(status ? { status } : {}), ...(priority ? { priority } : {}), ...(assignToMe ? { assignToMe: true } : {}), ...(internalNote.trim() ? { internalNote: internalNote.trim() } : {}), ...(reply.trim() ? { reply: reply.trim() } : {}) }) });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error?.message ?? 'Unable to update ticket.');
      setNotice('Support ticket updated and audit event recorded.'); await mutate();
    } catch (cause) { setNotice(cause instanceof Error ? cause.message : 'Unable to update ticket.'); }
    finally { setBusyId(''); }
  }
  return <div className="flex flex-col gap-5">
    <Card><CardHeader><CardTitle className="flex items-center gap-2"><ClipboardList className="size-5" />Support inbox</CardTitle><CardDescription>Customer support permissions are separate from financial operations. Updates are audit logged.</CardDescription></CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-2"><label className="flex flex-col gap-1 text-xs font-medium">Filter by status<Select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="ALL">All statuses</option>{statuses.map((value) => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}</Select></label><label className="flex flex-col gap-1 text-xs font-medium">Filter by priority<Select value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)}><option value="ALL">All priorities</option>{priorities.map((value) => <option key={value} value={value}>{value}</option>)}</Select></label></div>
        {notice && <p role="status" className="text-sm text-slate-600">{notice}</p>}{isLoading && <p className="text-sm text-slate-500">Loading inbox…</p>}{error && <p role="alert" className="text-sm text-rose-600">{error.message}</p>}
        {!isLoading && !error && data?.tickets.length === 0 && <p className="rounded-xl border border-dashed p-6 text-sm text-slate-500">The inbox is clear.</p>}
        {data?.tickets.map((ticket) => <TicketCard key={ticket.id} ticket={ticket} busy={busyId === ticket.id} onUpdate={update} />)}
      </CardContent></Card>
  </div>;
}

function TicketCard({ ticket, busy, onUpdate }: { ticket: Ticket; busy: boolean; onUpdate: (id: string, status: string | undefined, priority: string | undefined, note: string, reply: string, assignToMe?: boolean) => Promise<void> }) {
  const [status, setStatus] = useState(ticket.status);
  const [priority, setPriority] = useState(ticket.priority);
  const [expanded, setExpanded] = useState(false);
  const details = useSWR<{ messages: { id: string; message: string; isInternal: boolean; createdAt: string }[]; attachments: { id: string; fileName: string; sizeBytes: number }[] }>(expanded ? `/api/admin/support/${ticket.id}` : null, fetcher);
  const [note, setNote] = useState('');
  const [reply, setReply] = useState('');
  return <article className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold">{ticket.subject}</h2><p className="mt-1 text-xs text-slate-500">{ticket.customerName} · {ticket.customerEmail} · {ticket.category} · {new Date(ticket.createdAt).toLocaleString()}</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs dark:bg-slate-800">{ticket.status.replaceAll('_', ' ')}</span></div>
    <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">{ticket.message}</p>{ticket.orderId && <p className="mt-2 text-xs text-slate-500">Linked order: {ticket.orderId}</p>}
    <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => setExpanded((value) => !value)}>{expanded ? 'Hide conversation and evidence' : 'View conversation and evidence'}</Button>
    {expanded && <section aria-label={`Conversation and evidence for ${ticket.subject}`} className="mt-3 rounded-xl bg-slate-50 p-4 dark:bg-slate-800">
      {details.error && <p role="alert" className="text-sm text-rose-600">{details.error.message}</p>}
      {details.isLoading && <p className="text-sm text-slate-500">Loading conversation…</p>}
      <div className="flex flex-col gap-2">{details.data?.messages.map((item) => <article key={item.id} className="rounded-lg border border-slate-200 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-900"><p className="whitespace-pre-wrap">{item.message}</p>{item.isInternal && <span className="mt-1 inline-block text-xs font-semibold text-amber-700">Internal note</span>}<time className="mt-1 block text-xs text-slate-500">{new Date(item.createdAt).toLocaleString()}</time></article>)}</div>
      {details.data?.attachments.length ? <div className="mt-4"><h3 className="text-sm font-semibold">Customer evidence</h3><ul className="mt-2 flex flex-col gap-2">{details.data.attachments.map((attachment) => <li key={attachment.id}><a className="text-sm text-[var(--color-brand-primary)] underline" href={`/api/support-attachments/${attachment.id}`}>{attachment.fileName}</a><span className="ml-2 text-xs text-slate-500">{Math.ceil(attachment.sizeBytes / 1024)} KB</span></li>)}</ul></div> : null}
    </section>}
    <div className="mt-4 grid gap-3 md:grid-cols-2"><label className="flex flex-col gap-1 text-xs font-medium">Status<Select value={status} onChange={(event) => setStatus(event.target.value)}>{statuses.map((value) => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}</Select></label>
      <label className="flex flex-col gap-1 text-xs font-medium">Priority<Select value={priority} onChange={(event) => setPriority(event.target.value)}>{priorities.map((value) => <option key={value} value={value}>{value}</option>)}</Select></label>
      <div className="flex items-end justify-between gap-2"><span className="text-xs text-muted-foreground">{ticket.assignedAdminUserId ? `Assigned agent ${ticket.assignedAdminUserId.slice(0, 8)}` : 'Unassigned'}</span>{!ticket.assignedAdminUserId && <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void onUpdate(ticket.id, ticket.status, ticket.priority, '', '', true)}>Claim ticket</Button>}</div>
      <label className="flex flex-col gap-1 text-xs font-medium"><span className="flex items-center gap-1"><ShieldCheck className="size-3" />Internal note (admin only)</span><Textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={4000} placeholder="Private operational note" /></label>
      <label className="flex flex-col gap-1 text-xs font-medium md:col-span-2">Reply to customer<Textarea value={reply} onChange={(event) => setReply(event.target.value)} maxLength={4000} placeholder="Customer-visible response" /></label>
      <Button disabled={busy} onClick={() => void onUpdate(ticket.id, status, priority, note, reply)}>{busy ? 'Saving…' : 'Save update'}</Button>
    </div>
  </article>;
}
