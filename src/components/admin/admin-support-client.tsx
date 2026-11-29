'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { ClipboardList, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, Textarea } from '@/components/ui/input';

type Ticket = { id: string; subject: string; category: string; priority: string; status: string; message: string; orderId: string | null; createdAt: string; customerName: string; customerEmail: string };
const fetcher = async (url: string) => { const response = await fetch(url, { cache: 'no-store' }); const json = await response.json(); if (!response.ok) throw new Error(json.error?.message ?? 'Unable to load tickets.'); return json.data; };
const statuses = ['OPEN', 'IN_PROGRESS', 'WAITING_FOR_CUSTOMER', 'ESCALATED', 'RESOLVED', 'CLOSED'];

export function AdminSupportClient() {
  const { data, error, isLoading, mutate } = useSWR<{ tickets: Ticket[] }>('/api/admin/support', fetcher);
  const [busyId, setBusyId] = useState('');
  const [notice, setNotice] = useState('');
  async function update(ticketId: string, status: string, internalNote: string, reply: string) {
    setBusyId(ticketId); setNotice('');
    try {
      const response = await fetch(`/api/admin/support/${ticketId}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status, ...(internalNote.trim() ? { internalNote: internalNote.trim() } : {}), ...(reply.trim() ? { reply: reply.trim() } : {}) }) });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error?.message ?? 'Unable to update ticket.');
      setNotice('Support ticket updated and audit event recorded.'); await mutate();
    } catch (cause) { setNotice(cause instanceof Error ? cause.message : 'Unable to update ticket.'); }
    finally { setBusyId(''); }
  }
  return <div className="flex flex-col gap-5">
    <Card><CardHeader><CardTitle className="flex items-center gap-2"><ClipboardList className="size-5" />Support inbox</CardTitle><CardDescription>Customer support permissions are separate from financial operations. Updates are audit logged.</CardDescription></CardHeader>
      <CardContent className="flex flex-col gap-4">
        {notice && <p role="status" className="text-sm text-slate-600">{notice}</p>}{isLoading && <p className="text-sm text-slate-500">Loading inbox…</p>}{error && <p role="alert" className="text-sm text-rose-600">{error.message}</p>}
        {!isLoading && !error && data?.tickets.length === 0 && <p className="rounded-xl border border-dashed p-6 text-sm text-slate-500">The inbox is clear.</p>}
        {data?.tickets.map((ticket) => <TicketCard key={ticket.id} ticket={ticket} busy={busyId === ticket.id} onUpdate={update} />)}
      </CardContent></Card>
  </div>;
}

function TicketCard({ ticket, busy, onUpdate }: { ticket: Ticket; busy: boolean; onUpdate: (id: string, status: string, note: string, reply: string) => Promise<void> }) {
  const [status, setStatus] = useState(ticket.status);
  const [note, setNote] = useState('');
  const [reply, setReply] = useState('');
  return <article className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold">{ticket.subject}</h2><p className="mt-1 text-xs text-slate-500">{ticket.customerName} · {ticket.customerEmail} · {ticket.category} · {new Date(ticket.createdAt).toLocaleString()}</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs dark:bg-slate-800">{ticket.status.replaceAll('_', ' ')}</span></div>
    <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">{ticket.message}</p>{ticket.orderId && <p className="mt-2 text-xs text-slate-500">Linked order: {ticket.orderId}</p>}
    <div className="mt-4 grid gap-3 md:grid-cols-2"><label className="flex flex-col gap-1 text-xs font-medium">Status<Select value={status} onChange={(event) => setStatus(event.target.value)}>{statuses.map((value) => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}</Select></label>
      <label className="flex flex-col gap-1 text-xs font-medium"><span className="flex items-center gap-1"><ShieldCheck className="size-3" />Internal note (admin only)</span><Textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={4000} placeholder="Private operational note" /></label>
      <label className="flex flex-col gap-1 text-xs font-medium md:col-span-2">Reply to customer<Textarea value={reply} onChange={(event) => setReply(event.target.value)} maxLength={4000} placeholder="Customer-visible response" /></label>
      <Button disabled={busy} onClick={() => void onUpdate(ticket.id, status, note, reply)}>{busy ? 'Saving…' : 'Save update'}</Button>
    </div>
  </article>;
}
