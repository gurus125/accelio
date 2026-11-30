import Link from "next/link";
import { LegalPage } from "@/components/legal/legal-page";
import { SITE } from "@/lib/site-config";
import { PLANS, TOPUP_PACKS, formatPlanPrice } from "@/lib/billing/plans";

export const metadata = { title: "Terms of Service — Accelio" };

const who = SITE.companyName ? `${SITE.companyName} ("Accelio", "we", "us")` : `Accelio ("we", "us")`;

/**
 * Terms of Service. DRAFT until a lawyer reviews it (SITE.legalReviewed).
 * Prices and message allowances come from src/lib/billing/plans.ts.
 */
export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service">
      <p>
        These terms are an agreement between {who} and the business that signs up (&quot;you&quot;, the salon). By creating
        an account or using Accelio you agree to them. If you use Accelio for a business, you confirm you&apos;re allowed to
        agree on its behalf.
      </p>

      <h2>1. The service</h2>
      <p>
        Accelio is a billing counter and customer-reminder tool for salons and beauty parlours: bills, customer history,
        reports, WhatsApp bills and reminders, owner updates, insights and offers. We keep improving it, so features may
        change. We&apos;ll tell you before removing anything important you pay for.
      </p>
      <p>
        On the free plan, Accelio&apos;s bills are simple receipts, not GST tax invoices. On paid plans Accelio can issue GST
        invoices from the GST details you enter. <strong>You are responsible for those details, the GST rate and your
        filings</strong>; check them with your CA. Accelio does not file returns for you.
      </p>

      <h2>2. Your account</h2>
      <ul>
        <li>Give accurate details and keep your login safe. You&apos;re responsible for what happens under your account, including your staff&apos;s use.</li>
        <li>Tell us straight away if you think someone else has access.</li>
        <li>Demo salons (filled with sample data) are for demonstrations only and can never send WhatsApp messages.</li>
      </ul>

      <h2>3. Plans and payments</h2>
      <ul>
        <li>
          <strong>Free</strong>: the billing counter, with no time limit and no card.
        </li>
        <li>
          <strong>{PLANS.starter.name}</strong> ({formatPlanPrice(PLANS.starter)}/month) and <strong>{PLANS.growth.name}</strong> (
          {formatPlanPrice(PLANS.growth)}/month) include a monthly allowance of WhatsApp messages (
          {PLANS.starter.limits.maxWhatsappMessagesPerMonth.toLocaleString("en-IN")} and{" "}
          {PLANS.growth.limits.maxWhatsappMessagesPerMonth.toLocaleString("en-IN")}). Unused messages don&apos;t carry over.
        </li>
        <li>
          <strong>Top-ups</strong> (for example +{TOPUP_PACKS[0].messages} messages for ₹{TOPUP_PACKS[0].pricePaise / 100})
          add messages for the current billing month only, and are non-refundable once added.
        </li>
        <li>
          Paid plans renew automatically each month through Razorpay until you cancel. You can cancel any time in Billing;
          you keep paid features until the end of the month you&apos;ve paid for. We don&apos;t refund part-months.
        </li>
        <li>Prices are shown at checkout, with GST as applicable. We&apos;ll give at least 30 days&apos; notice of price changes.</li>
        <li>If a payment fails, paid features may pause until it&apos;s paid. Your data isn&apos;t deleted because of a missed payment.</li>
      </ul>

      <h2>4. WhatsApp messages: your responsibilities</h2>
      <ul>
        <li>
          Message only customers who have <strong>agreed</strong> to hear from you, and respect opt-outs. Accelio records
          consent and STOP replies and won&apos;t send reminders or offers to people who haven&apos;t agreed or have opted
          out. You must not try to get around this.
        </li>
        <li>Follow WhatsApp&apos;s Business and Commerce policies. Meta may restrict or ban numbers that break them; we can&apos;t override Meta&apos;s decisions.</li>
        <li>Don&apos;t send anything unlawful, misleading, abusive, or that you don&apos;t have the right to send.</li>
        <li>You&apos;re responsible for the offers and prices you send to your customers.</li>
      </ul>

      <h2>5. Your data</h2>
      <ul>
        <li>
          <strong>Your customer data belongs to you.</strong> We use it only to provide Accelio to you, as described in our{" "}
          <Link prefetch={false} className="text-brand-700 underline" href="/privacy">
            Privacy Policy
          </Link>
          . You can export your customer list and delete customers at any time.
        </li>
        <li>
          You confirm you&apos;re allowed to record your customers&apos; details and that you&apos;ll meet your duties to them
          under India&apos;s data protection law (as the &quot;Data Fiduciary&quot; for their data).
        </li>
        <li>
          &quot;Money back&quot; and other ₹ figures are <strong>estimates</strong> from your own data, to help you decide.
          They aren&apos;t guarantees of income.
        </li>
      </ul>

      <h2>6. Acceptable use</h2>
      <p>
        Don&apos;t misuse Accelio: no attempts to break its security, access other businesses&apos; data, overload it, copy it
        to build a competing product, or use it for anything illegal. We may suspend accounts that do, and will tell you why
        unless the law prevents it.
      </p>

      <h2>7. Availability and support</h2>
      <p>
        We work to keep Accelio running and your data safe, but we can&apos;t promise it will never be interrupted (for
        example during maintenance, internet or provider outages, or WhatsApp downtime). We&apos;re not responsible for
        services we don&apos;t control, such as Meta, Razorpay or your internet connection.
      </p>

      <h2>8. Liability</h2>
      <p>
        To the extent the law allows, Accelio is provided &quot;as is&quot;, and our total liability for any claim is limited
        to the amount you paid us in the 3 months before the claim. We aren&apos;t liable for indirect losses such as lost
        profits or lost customers. Nothing here limits liability that can&apos;t be limited by law.
      </p>

      <h2>9. Ending the agreement</h2>
      <p>
        You can stop using Accelio and delete your account at any time. We may end or suspend the service for serious or
        repeated breaches of these terms. After an account is closed, we delete its data as described in the Privacy Policy.
      </p>

      <h2>10. Changes to these terms</h2>
      <p>
        We may update these terms. For important changes we&apos;ll tell you in the app or by email at least 15 days before
        they apply. Continuing to use Accelio after that means you accept them.
      </p>

      <h2>11. Law and disputes</h2>
      <p>
        These terms are governed by the laws of India. Courts in {SITE.city}, West Bengal, have jurisdiction. Please contact
        us first: most problems can be sorted out quickly.
      </p>

      <h2>12. Contact</h2>
      <p>
        {SITE.companyName && <>{SITE.companyName}, </>}
        {SITE.address && <>{SITE.address}. </>}
        {SITE.contactEmail ? (
          <>
            Email <a className="text-brand-700 underline" href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>, or see our{" "}
          </>
        ) : (
          <>See our </>
        )}
        <Link prefetch={false} className="text-brand-700 underline" href="/contact">
          contact page
        </Link>
        .
      </p>
    </LegalPage>
  );
}
