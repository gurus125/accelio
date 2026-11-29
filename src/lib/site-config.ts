/**
 * Company and contact details used by the About, Contact, Privacy and Terms
 * pages. FILL THESE IN before launch. Anything left empty simply isn't
 * shown (nothing here is invented).
 */
export interface SiteConfig {
  brand: string;
  city: string;
  companyName: string;
  address: string;
  contactEmail: string;
  contactPhone: string;
  whatsapp: string;
  grievanceOfficer: { name: string; email: string };
  legalReviewed: boolean;
  legalUpdated: string;
}

export const SITE: SiteConfig = {
  brand: "Accelio",
  city: "Kolkata",
  /** Legal name of the business running Accelio, e.g. "Your Name (proprietor)" or "Accelio Technologies Pvt Ltd". */
  companyName: "",
  /** Registered / postal address. */
  address: "",
  /** Support email, e.g. "hello@accelio.in". */
  contactEmail: "",
  /** Phone for calls, e.g. "+91 98300 00000". */
  contactPhone: "",
  /** WhatsApp number for wa.me links, e.g. "+919830000000". */
  whatsapp: "",
  /** Grievance Officer (required under India's DPDP Act / IT Rules). */
  grievanceOfficer: { name: "", email: "" },
  /** Set to true once a lawyer has reviewed the Privacy Policy and Terms (removes the draft banner). */
  legalReviewed: false,
  /** Date shown as "last updated" on the legal pages. */
  legalUpdated: "29 November 2026",
};

export function contactEmailOr(fallback: string): string {
  return SITE.contactEmail || fallback;
}
