import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/config";
import { getCurrentMembership } from "@/lib/business/queries";
import { getCreditNoteForInvoice, getInvoice } from "@/lib/gst/queries";
import { createClient } from "@/lib/supabase/server";
import { toWhatsAppNumber } from "@/lib/phone";
import { InvoiceDocument } from "@/components/gst/invoice-document";
import { InvoiceActions } from "@/components/gst/invoice-actions";
import { guardPage } from "@/lib/auth/page-guard";

export const dynamic = "force-dynamic";

export default async function InvoicePage(
  props: { params: Promise<{ id: string }>; searchParams: Promise<{ format?: string }> }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  await guardPage(`/invoices/${params.id}`);
  if (!isSupabaseConfigured) notFound();
  const membership = await getCurrentMembership();
  if (!membership) notFound();
  const supabase = createClient();
  const invoice = await getInvoice(params.id, supabase);
  if (!invoice || invoice.business_id !== membership.business.id) notFound();
  const [creditNote, phone] = await Promise.all([
    invoice.status === "cancelled" ? getCreditNoteForInvoice(invoice.id, supabase) : Promise.resolve(null),
    invoice.customer_id
      ? supabase
          .from("customers")
          .select("phone")
          .eq("id", invoice.customer_id)
          .maybeSingle()
          .then((r) => (r.data as { phone: string | null } | null)?.phone ?? null)
      : Promise.resolve(null),
  ]);
  const thermal = searchParams.format === "thermal";

  return (
    <div className="mx-auto w-full max-w-4xl flex-1 space-y-4 p-4 sm:p-8 print:max-w-none print:p-0">
      {membership.role === "staff" ? (
        <Link href="/counter" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand-600 print:hidden">
          <ChevronLeft className="h-4 w-4" /> Back to the counter
        </Link>
      ) : (
        <Link href="/invoices" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand-600 print:hidden">
          <ChevronLeft className="h-4 w-4" /> All invoices
        </Link>
      )}
      <InvoiceActions
        invoiceId={invoice.id}
        number={invoice.number}
        shareToken={invoice.share_token}
        customerWhatsApp={toWhatsAppNumber(phone)}
        thermal={thermal}
        canCancel={membership.role === "owner" && invoice.status === "issued"}
      />
      <div className="overflow-hidden rounded-xl border border-border bg-white shadow-sm print:rounded-none print:border-0 print:shadow-none">
        <InvoiceDocument invoice={invoice} creditNote={creditNote} layout={thermal ? "thermal" : "a4"} />
      </div>
    </div>
  );
}
