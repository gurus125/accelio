import type { Metadata } from "next";
import { headers } from "next/headers";
import { PrintButton } from "@/components/help/print-button";
import { qrSvg } from "@/lib/help/qr";

export const metadata: Metadata = { title: "Counter card — Accelio", robots: { index: false } };

const STEPS = [
  { img: "/marketing/screens/en/first-bill-1.webp", en: "Type 4 digits of the phone number", hi: "फ़ोन नंबर के 4 अंक लिखें", bn: "ফোন নম্বরের ৪টি সংখ্যা লিখুন" },
  { img: "/marketing/screens/en/first-bill-3.webp", en: "Tap the services", hi: "सर्विस दबाएँ", bn: "সার্ভিস টিপুন" },
  { img: "/marketing/screens/en/first-bill-5.webp", en: "Save bill", hi: "बिल सेव करें", bn: "বিল সেভ করুন" },
];

/** A4 sheet to stick near the register: "Bill in 10 seconds" in 3 pictures, with a QR code to the how-to videos. */
export default async function CounterCardPage() {
  const host = (await headers()).get("host") ?? "accelio.in";
  const proto = host.startsWith("localhost") ? "http" : "https";
  const helpUrl = `${proto}://${host}/help#first-bill`;
  const qr = qrSvg(helpUrl, 5);
  return (
    <main className="mx-auto max-w-[210mm] bg-white p-6 text-slate-900 print:p-0">
      <div className="mb-4 flex justify-end print:hidden">
        <PrintButton />
      </div>
      <h1 className="text-center text-4xl font-bold">Bill in 10 seconds</h1>
      <p className="mt-1 text-center text-xl">10 सेकंड में बिल · ১০ সেকেন্ডে বিল</p>
      <ol className="mt-8 grid grid-cols-3 gap-4">
        {STEPS.map((s, i) => (
          <li key={s.img} className="flex flex-col items-center text-center">
            <span className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-blue-600 text-xl font-bold text-white">{i + 1}</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.img} alt="" className="w-full rounded-xl border-2 border-slate-800" />
            <p className="mt-3 text-lg font-semibold leading-tight">{s.en}</p>
            <p className="text-base leading-tight">{s.hi}</p>
            <p className="text-base leading-tight">{s.bn}</p>
          </li>
        ))}
      </ol>
      <div className="mt-8 flex items-center justify-center gap-6 rounded-2xl border-2 border-dashed border-slate-400 p-4">
        <div dangerouslySetInnerHTML={{ __html: qr.svg }} />
        <div>
          <p className="text-xl font-semibold">New customer? No number? Stuck?</p>
          <p className="text-base">Scan to watch 30-second videos · वीडियो देखें · ভিডিও দেখুন</p>
          <p className="mt-1 text-sm text-slate-600">{helpUrl}</p>
        </div>
      </div>
    </main>
  );
}
