import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/config";
import { getCurrentMembership } from "@/lib/business/queries";
import { getWhatsAppConnection } from "@/lib/whatsapp/queries";
import { joinLink } from "@/lib/marketing-mode/visits";
import { qrSvg } from "@/lib/help/qr";
import { PrintButton } from "@/components/gst/print-button";
import { guardPage } from "@/lib/auth/page-guard";

export const dynamic = "force-dynamic";

/** A sheet to stick at the counter: scan, tap Send, and the customer is in (with their yes to offers). */
export default async function JoinQrPage() {
  await guardPage("/settings");
  const membership = isSupabaseConfigured ? await getCurrentMembership() : null;
  if (!membership) return <p className="p-6 text-sm text-muted-foreground">Log in first.</p>;
  const { business } = membership;
  const connection = await getWhatsAppConnection(business.id).catch(() => null);
  const link = connection?.connection_status === "connected" ? joinLink(connection.display_phone_number, business.name) : null;

  return (
    <div className="mx-auto w-full max-w-[210mm] flex-1 p-4 sm:p-8 print:p-0">
      <div className="mb-4 flex items-center justify-between print:hidden">
        <Link href="/settings#join-qr" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand-600">
          <ChevronLeft className="h-4 w-4" /> Settings
        </Link>
        {link && <PrintButton label="Print" />}
      </div>
      {!link ? (
        <p className="rounded-xl border border-border bg-white p-5 text-sm">
          Connect your WhatsApp number first (Settings → WhatsApp). The QR opens a chat with your salon&apos;s number.
        </p>
      ) : (
        <div className="rounded-3xl border-2 border-slate-900 bg-white p-8 text-center text-slate-900">
          <p className="text-3xl font-bold">{business.name}</p>
          <p className="mt-2 text-xl">Get reminders &amp; offers on WhatsApp</p>
          <p className="text-lg">WhatsApp पर रिमाइंडर और ऑफ़र पाएं · WhatsApp-এ রিমাইন্ডার ও অফার</p>
          <div className="mx-auto my-6 w-72 [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qrSvg(link, 10, 2).svg }} />
          <ol className="mx-auto max-w-sm space-y-1 text-left text-lg">
            <li>1. Scan with your phone camera · कैमरा से स्कैन करें</li>
            <li>2. Tap Send in WhatsApp · Send दबाएं · Send চাপুন</li>
          </ol>
          <p className="mt-6 text-sm text-slate-500">Reply STOP any time to stop.</p>
        </div>
      )}
    </div>
  );
}
