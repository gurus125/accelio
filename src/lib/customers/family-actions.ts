"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireStaffOrOwner } from "@/lib/auth/access";
import { assertCanAddCustomer } from "@/lib/billing/limits";
import { requiresGender } from "@/lib/counter/presets";
import { cleanMemberName } from "./family";

type Gender = "female" | "male" | "other";

/**
 * Adds a family member on an existing customer's number (staff or owner).
 * `customerId` can be the main customer or another family member; the new
 * person is always linked to the main one.
 */
export async function addFamilyMember(input: {
  customerId: string;
  name: string;
  gender?: Gender | null;
}): Promise<{ error?: string; customer?: { id: string; name: string; phone: string; updated_at: string } }> {
  let business;
  try {
    business = (await requireStaffOrOwner()).business;
  } catch {
    return { error: "You need to be part of a business to do that." };
  }
  const name = cleanMemberName(input.name);
  if (!name) return { error: "Enter the family member's name." };
  if (requiresGender(business.salon_type) && !input.gender) return { error: "Choose their gender." };
  if (input.gender && !["female", "male", "other"].includes(input.gender)) return { error: "Choose their gender." };

  const supabase = createClient();
  const { data: who } = await supabase.from("customers").select("id, family_of").eq("business_id", business.id).eq("id", input.customerId).maybeSingle();
  if (!who) return { error: "Customer not found." };
  const mainId = ((who as { family_of: string | null }).family_of ?? (who as { id: string }).id) as string;
  const { data: main } = await supabase.from("customers").select("phone").eq("business_id", business.id).eq("id", mainId).maybeSingle();
  if (!main) return { error: "Customer not found." };

  try {
    await assertCanAddCustomer(business.id);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "You've reached your plan's customer limit." };
  }

  // The database also copies the main customer's phone and consent (0045).
  const { data, error } = await supabase
    .from("customers")
    .insert({ business_id: business.id, name, phone: (main as { phone: string }).phone, gender: input.gender ?? null, family_of: mainId })
    .select("id, name, phone, updated_at")
    .single();
  if (error) {
    if (error.code === "23505") return { error: `${name} is already on this number.` };
    return { error: "Couldn't add the family member (is migration 0045 applied?)." };
  }
  revalidatePath(`/customers/${mainId}`);
  return { customer: data as { id: string; name: string; phone: string; updated_at: string } };
}
