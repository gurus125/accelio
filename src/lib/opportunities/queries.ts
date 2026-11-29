import { getBusinessForCurrentUser } from "@/lib/business/queries";
import { getBusinessInsight, refreshCustomerInsight } from "@/lib/intelligence/queries";
import { opportunitiesFromInsights, opportunityFromInsight } from "./calculate";
import type { Opportunity } from "./types";

/**
 * All opportunities for the signed-in user's business, ranked highest
 * priority first, straight from Accelio Intelligence (stored answers when
 * fresh). RLS scopes everything to the member's business.
 */
export async function getOpportunitiesForCurrentBusiness(): Promise<Opportunity[]> {
  const business = await getBusinessForCurrentUser();
  if (!business) return [];
  const insight = await getBusinessInsight(business);
  return opportunitiesFromInsights(insight.customers);
}

/** The single opportunity (if any) for one customer, freshly analysed. */
export async function getOpportunityForCustomer(customerId: string): Promise<Opportunity | null> {
  const business = await getBusinessForCurrentUser();
  if (!business) return null;
  const insight = await refreshCustomerInsight(business, customerId);
  return insight ? opportunityFromInsight(insight) : null;
}
