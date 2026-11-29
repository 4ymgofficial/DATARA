import Link from 'next/link';
import { brandConfig } from '@/config/brand';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { buttonClassName } from '@/components/ui/button';

export const metadata = {
  title: 'Support — Customer',
};

export default function CustomerSupportPage() {
  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle>Customer Support &amp; Dispute Resolution</CardTitle>
        <CardDescription>
          Structured escalation path for failed telecom deliveries or payment reconciliation.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-sm text-slate-600">
        <p>
          In production phases, each order reference links directly to its payment verification and
          fulfilment attempt log for rapid resolution.
        </p>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1 text-xs">
          <p className="font-semibold text-[#101D3A]">Support Desk Contact</p>
          <p>Email: {brandConfig.supportEmail}</p>
          <p>Phone: {brandConfig.supportPhone}</p>
        </div>
        <Link href="/contact" className={buttonClassName({ variant: 'outline', size: 'sm' })}>
          Open Public Contact Form
        </Link>
      </CardContent>
    </Card>
  );
}
