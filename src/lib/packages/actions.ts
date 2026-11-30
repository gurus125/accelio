"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";
import { packageProblem, type PackageInput } from "./packages";

type Result = { error?: string };

/** Settings → Packages: add or change one. */
export async function savePackage(input: PackageInput): Promise<Result> {
  let business;
  try {
    business = (await requireOwner()).business;
  } catch {
    return { error: "Only the business owner can change packages." };
  }
  const clean: PackageInput = {
    ...input,
    name: input.name.trim(),
    price: Math.round(Number(input.price) * 100) / 100,
    validityDays: Math.round(Number(input.validityDays)),
    items: input.items
      .filter((i) => i.service_name.trim())
      .map((i) => ({ service_id: i.service_id ?? null, service_name: i.service_name.trim().slice(0, 80), sessions: Math.round(Number(i.sessions)) })),
  };
  const problem = packageProblem(clean);
  if (problem) return { error: problem };
  const row = { name: clean.name, price: clean.price, validity_days: clean.validityDays, items: clean.items, updated_at: new Date().toISOString() };
  const supabase = createClient();
  const { error } = clean.id
    ? await supabase.from("packages").update(row).eq("business_id", business.id).eq("id", clean.id)
    : await supabase.from("packages").insert({ ...row, business_id: business.id });
  if (error) return { error: "Couldn't save the package (is migration 0042 applied?)." };
  revalidatePath("/settings");
  return {};
}

/** Stop (or start again) selling a package. Customers who bought it keep their sessions. */
export async function setPackageActive(id: string, active: boolean): Promise<Result> {
  let business;
  try {
    business = (await requireOwner()).business;
  } catch {
    return { error: "Only the business owner can change packages." };
  }
  const { error } = await createClient().from("packages").update({ active, updated_at: new Date().toISOString() }).eq("business_id", business.id).eq("id", id);
  if (error) return { error: "Couldn't save." };
  revalidatePath("/settings");
  return {};
}
