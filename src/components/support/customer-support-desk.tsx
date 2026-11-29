'use client';

import { useState, type FormEvent } from 'react';
import useSWR from 'swr';
import { MessageSquareText, Send, TicketPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField, Input, Select, Textarea } from '@/components/ui/input';

type SupportTicket = { id: string; subject: string; category: string; status: string; createdAt: string };
const fetcher = async (url: string) => {
  const response = await fetch(url, { cache: 'no-store' });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error?.message ?? 'Unable to load support requests.');
  return body.data;
};

export function CustomerSupportDesk() {
  const { data, error, isLoading, mutate } = useSWR<{ tickets: SupportTicket[] }>('/api/customer/support', fetcher);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const thread = useSWR<{ ticket: SupportTicket; messages: { id: string; message: string; createdAt: string }[] }>(selectedTicketId ? `/api/customer/support/${selectedTicketId}` : null, fetcher);
  const [reply, setReply] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [category, setCategory] = useState('OTHER');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [replyNotice, setReplyNotice] = useState('');
  const [replyBusy, setReplyBusy] = useState(false);

  async function submitReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedTicketId) return;
    setReplyBusy(true); setReplyNotice('');
    try {
      const response = await fetch(`/api/customer/support/${selectedTicketId}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: reply }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? 'Unable to send reply.');
      setReply(''); setReplyNotice('Reply sent.'); await thread.mutate(); await mutate();
    } catch (cause) { setReplyNotice(cause instanceof Error ? cause.message : 'Unable to send reply.'); }
    finally { setReplyBusy(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice('');
    try {
      const response = await fetch('/api/customer/support', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ subject, message, category }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? 'Unable to open ticket.');
      setSubject(''); setMessage(''); setCategory('OTHER');
      setNotice('Your support request is now in the queue.');
      await mutate();
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : 'Unable to open ticket.');
    } finally { setBusy(false); }
  }

  return <div className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(320px,0.9fr)]">
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><MessageSquareText className="size-5 text-[var(--color-brand-primary)]" />Your support requests</CardTitle><CardDescription>Track purchase issues and replies in one secure place.</CardDescription></CardHeader>
      <CardContent className="flex flex-col gap-3">
        {isLoading && <p className="text-sm text-slate-500">Loading support history…</p>}
        {error && <p role="alert" className="text-sm text-rose-600">{error.message}</p>}
        {!isLoading && !error && data?.tickets.length === 0 && <p className="rounded-xl border border-dashed p-5 text-sm text-slate-500">No support requests yet. Start a request and our team can follow up here.</p>}
        {data?.tickets.map((ticket) => <article key={ticket.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">{ticket.subject}</h3><p className="mt-1 text-xs text-slate-500">{ticket.category.replaceAll('_', ' ')} · {new Date(ticket.createdAt).toLocaleDateString()}</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold dark:bg-slate-800">{ticket.status.replaceAll('_', ' ')}</span></div>
          <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => setSelectedTicketId(selectedTicketId === ticket.id ? null : ticket.id)}>{selectedTicketId === ticket.id ? 'Hide conversation' : 'View conversation'}</Button>
        </article>)}
        {selectedTicketId && <section aria-label="Support conversation" className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
          <h3 className="font-semibold">Conversation</h3>
          {thread.error && <p role="alert" className="mt-2 text-sm text-rose-600">{thread.error.message}</p>}
          <div className="mt-3 flex flex-col gap-3">{thread.data?.messages.map((item) => <p key={item.id} className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800">{item.message}<span className="mt-2 block text-xs text-slate-500">{new Date(item.createdAt).toLocaleString()}</span></p>)}</div>
          {thread.data?.ticket.status !== 'CLOSED' && <form onSubmit={submitReply} className="mt-4 flex flex-col gap-3"><FormField id="support-reply" label="Your reply" required><Textarea id="support-reply" value={reply} onChange={(event) => setReply(event.target.value)} minLength={1} maxLength={4000} required /></FormField>{replyNotice && <p role="status" className="text-sm">{replyNotice}</p>}<Button type="submit" disabled={replyBusy}>{replyBusy ? 'Sending…' : 'Send reply'}</Button></form>}
        </section>}
      </CardContent>
    </Card>
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><TicketPlus className="size-5 text-[var(--color-brand-primary)]" />Open a request</CardTitle><CardDescription>Never include passwords, one-time codes, or payment card details.</CardDescription></CardHeader>
      <CardContent><form onSubmit={submit} className="flex flex-col gap-4">
        <FormField id="support-category" label="Issue category"><Select id="support-category" value={category} onChange={(event) => setCategory(event.target.value)}><option value="PURCHASE">Purchase or delivery</option><option value="PAYMENT">Wallet or payment</option><option value="ACCOUNT">Account access</option><option value="RESELLER">Reseller support</option><option value="OTHER">Other</option></Select></FormField>
        <FormField id="support-subject" label="Subject" required><Input id="support-subject" value={subject} onChange={(event) => setSubject(event.target.value)} minLength={5} maxLength={180} required placeholder="Briefly describe the issue" /></FormField>
        <FormField id="support-message" label="Details" required><Textarea id="support-message" value={message} onChange={(event) => setMessage(event.target.value)} minLength={10} maxLength={4000} required placeholder="Include relevant details, such as the order reference." /></FormField>
        {notice && <p role="status" className="text-sm text-slate-600 dark:text-slate-300">{notice}</p>}
        <Button type="submit" disabled={busy} className="w-full"><Send data-icon="inline-start" />{busy ? 'Sending…' : 'Send support request'}</Button>
      </form></CardContent>
    </Card>
  </div>;
}
