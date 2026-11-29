import { brandConfig } from '@/config/brand';
import { ContactInquiryForm } from '@/components/shared/contact-inquiry-form';
import { Card, CardContent } from '@/components/ui/card';

export const metadata = {
  title: 'Contact',
};

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="grid gap-10 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <div className="space-y-3">
            <p className="text-xs font-semibold text-[#287BFF]">Contact &amp; Support</p>
            <h1 className="font-display text-3xl font-bold tracking-tight text-[#101D3A] dark:text-white">
              Connect with {brandConfig.name} operations.
            </h1>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Reach out for wholesale reseller onboarding, wallet support, or platform inquiries.
            </p>
          </div>

          <Card>
            <CardContent className="space-y-4 text-sm">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Support Desk Email
                </p>
                <p className="mt-0.5 font-medium text-[#101D3A] dark:text-white">
                  {brandConfig.supportEmail}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Operations Line
                </p>
                <p className="mt-0.5 font-mono text-[#101D3A] dark:text-white">
                  {brandConfig.supportPhone}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Operating Market
                </p>
                <p className="mt-0.5 text-[#101D3A] dark:text-white">
                  {brandConfig.country.name} · {brandConfig.country.timezone}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-7">
          <ContactInquiryForm />
        </div>
      </div>
    </div>
  );
}
