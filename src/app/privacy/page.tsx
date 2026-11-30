import Link from "next/link";
import { LegalPage } from "@/components/legal/legal-page";
import { SITE } from "@/lib/site-config";

export const metadata = { title: "Privacy Policy — Accelio" };

const who = SITE.companyName ? `${SITE.companyName} ("Accelio", "we")` : `Accelio ("we")`;
const email = SITE.contactEmail;
const grievance = SITE.grievanceOfficer;

/**
 * Privacy Policy, written for India's Digital Personal Data Protection Act,
 * 2023 (DPDP) and how Accelio actually works. DRAFT until a lawyer reviews
 * it (SITE.legalReviewed shows/hides the banner). Company and contact
 * details come from src/lib/site-config.ts.
 */
export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <p>
        {who} runs a billing counter and customer-reminder service for salons and beauty parlours. This policy explains what
        personal data we handle, why, and the choices you have. It covers two groups of people:
      </p>
      <ul>
        <li>
          <strong>Salon owners and staff</strong> who use Accelio (for this data, we decide how it&apos;s used).
        </li>
        <li>
          <strong>Customers of those salons</strong>, whose details a salon records in Accelio. For this data the{" "}
          <strong>salon decides why and how it&apos;s used</strong> (under the DPDP Act the salon is the &quot;Data
          Fiduciary&quot;); we handle it only on the salon&apos;s behalf and instructions (as its &quot;Data Processor&quot;).
        </li>
      </ul>

      <h2>1. What we collect</h2>
      <p>
        <strong>From salon owners and staff:</strong> name, email, phone number, business name, address and settings, login
        details, the plan you&apos;re on, and payment records (payments are handled by Razorpay; we never see or store your
        card or UPI details).
      </p>
      <p>
        <strong>About a salon&apos;s customers (entered by the salon):</strong> name, mobile number, optionally gender,
        visits and services, bill amounts, staff who served them, wallet cashback and stamp-card balances, notes the salon
        adds (for example a hair colour shade), whether they agreed to receive WhatsApp messages and when, and the WhatsApp
        messages exchanged with the salon through Accelio.
      </p>
      <p>
        <strong>Technical data:</strong> basic logs (time, page, errors) to keep the service working and secure. If error
        monitoring is switched on, error reports are stripped of cookies, request contents and login details.
      </p>

      <h2>2. Why we use it</h2>
      <ul>
        <li>To run the service: billing, reports, customer history, reminders and the owner&apos;s WhatsApp updates.</li>
        <li>
          To work out when customers are likely to return and who to remind (&quot;Accelio Intelligence&quot;). This is done
          only within each salon&apos;s own data. We never combine one salon&apos;s customers with another&apos;s.
        </li>
        <li>To send WhatsApp messages the salon asks for (bills, reminders, offers), and the owner&apos;s own updates.</li>
        <li>To bill paid plans and top-ups, keep accounts and meet legal and tax duties.</li>
        <li>To keep the service secure, fix problems and improve it.</li>
      </ul>
      <p>We do not sell personal data, and we don&apos;t use salons&apos; customer lists for our own marketing.</p>

      <h2>3. WhatsApp messages and consent</h2>
      <ul>
        <li>
          A salon can send reminders and offers through Accelio only to customers who have <strong>agreed</strong> (at the
          counter, or by tapping &quot;Yes&quot; on a WhatsApp bill), and who haven&apos;t opted out.
        </li>
        <li>
          Anyone can stop these messages at any time by replying <strong>STOP</strong>. Accelio records the opt-out and stops
          messaging them.
        </li>
        <li>Bills and replies to a customer&apos;s own message may be sent without marketing consent, as WhatsApp allows.</li>
        <li>Messages are sent through Meta&apos;s WhatsApp Business Platform and are also subject to Meta&apos;s policies.</li>
      </ul>

      <h2>4. Who we share it with</h2>
      <p>Only the service providers we need to run Accelio, under contracts that limit their use of the data:</p>
      <ul>
        <li>Supabase (database and login) and Vercel (hosting).</li>
        <li>Meta / WhatsApp (to deliver WhatsApp messages).</li>
        <li>Razorpay (payments for paid plans and top-ups).</li>
        <li>Email delivery for account emails (signup and password).</li>
        <li>If switched on: Sentry (error reports, without customer data) and OpenAI (to help word an offer; no customer phone numbers are sent).</li>
      </ul>
      <p>We may also disclose data where the law requires it, for example to a court or government authority.</p>

      <h2>5. Where it&apos;s stored and for how long</h2>
      <p>
        Data is stored with our cloud providers, primarily in India (Mumbai region) where they offer it. Some providers may
        process limited technical data outside India. We keep data while the salon&apos;s account is active. When a salon
        deletes a customer or closes its account, we delete the related data from the live system, and from backups as they
        expire (usually within 90 days), unless the law requires us to keep it longer (for example, payment records).
      </p>

      <h2>6. Security</h2>
      <p>
        Each salon&apos;s data is kept separate at the database level: only that salon&apos;s owner and the staff they add
        can see it. Connections are encrypted, secrets are kept out of the app code, and access to production systems is
        limited. No system is perfectly secure; if a breach affects your data, we will inform you and the authorities as
        the law requires.
      </p>

      <h2>7. Your rights</h2>
      <p>Under the DPDP Act you can ask to:</p>
      <ul>
        <li>know what personal data is held about you and how it&apos;s used;</li>
        <li>correct or update it, or have it erased;</li>
        <li>withdraw consent (for WhatsApp messages, reply STOP);</li>
        <li>nominate someone to act for you, and have a grievance addressed.</li>
      </ul>
      <p>
        <strong>If you&apos;re a salon&apos;s customer</strong>, please contact the salon first: it controls your data. We
        will help the salon respond, and you can also write to us.
      </p>

      <h2>8. Grievance Officer</h2>
      <p>
        {grievance.name || grievance.email ? (
          <>
            {grievance.name && <>{grievance.name}. </>}
            {grievance.email && (
              <>
                Email: <a className="text-brand-700 underline" href={`mailto:${grievance.email}`}>{grievance.email}</a>.
              </>
            )}
          </>
        ) : email ? (
          <>
            Email: <a className="text-brand-700 underline" href={`mailto:${email}`}>{email}</a>.
          </>
        ) : (
          <>Contact details will be published here.</>
        )}{" "}
        We aim to respond within 7 days. If you&apos;re not satisfied, you may complain to the Data Protection Board of India.
      </p>

      <h2>9. Children</h2>
      <p>
        Accelio is for businesses. Salons should not record children&apos;s details for marketing, and should get a
        parent&apos;s consent where the law requires it.
      </p>

      <h2>10. Changes</h2>
      <p>
        We may update this policy. We&apos;ll change the date above and tell salon owners about important changes in the app
        or by email.
      </p>

      <h2>11. Contact</h2>
      <p>
        {SITE.companyName && <>{SITE.companyName}, </>}
        {SITE.address && <>{SITE.address}. </>}
        {email ? (
          <>
            Email <a className="text-brand-700 underline" href={`mailto:${email}`}>{email}</a>, or see our{" "}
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
