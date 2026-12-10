import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/config";
import { createAdminClient } from "@/lib/supabase/admin";
import type { CreditNoteRow, InvoiceRow } from "@/lib/gst/queries";
import { InvoiceDocument } from "@/components/gst/invoice-document";
import { PrintButton } from "@/components/gst/print-button";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Invoice", robots: { index: false, follow: false } };

const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The customer's copy, opened from the WhatsApp link. Only someone with the link can see it. */
export default async function SharedInvoicePage(props: { params: Promise<{ token: string }> }) {
  const params = await props.params;
  if (!isSupabaseConfigured || !TOKEN.test(params.token)) notFound();
  let admin;
  try {
    admin = createAdminClient();
  } catch {
    notFound();
  }
  const { data } = await admin.from("invoices").select("*").eq("share_token", params.token).maybeSingle();
  const invoice = data as InvoiceRow | null;
  if (!invoice) notFound();
  let creditNote: CreditNoteRow | null = null;
  if (invoice.status === "cancelled") {
    const { data: cn } = await admin.from("credit_notes").select("*").eq("invoice_id", invoice.id).maybeSingle();
    creditNote = (cn as CreditNoteRow | null) ?? null;
  }
  return (
    <main className="min-h-screen bg-slate-100 p-2 sm:p-8 print:bg-white print:p-0">
      <div className="mx-auto mb-3 flex max-w-[210mm] justify-end print:hidden">
        <PrintButton />
      </div>
      <div className="overflow-hidden rounded-xl bg-white shadow-sm print:rounded-none print:shadow-none">
        <InvoiceDocument invoice={invoice} creditNote={creditNote} />
      </div>
    </main>
  );
}
