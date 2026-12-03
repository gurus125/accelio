"use client";

import { useRouter } from "next/navigation";
import { FamilyRow } from "@/components/counter/family-row";

/** Customer page: others on the same number, and adding one. */
export function CustomerFamily({ customerId, family, needsGender }: { customerId: string; family: { id: string; name: string; isMain: boolean }[]; needsGender: boolean }) {
  const router = useRouter();
  return (
    <FamilyRow
      customerId={customerId}
      family={family}
      needsGender={needsGender}
      addLabel="Add"
      onPick={(id) => router.push(`/customers/${id}`)}
      onAdded={(c) => router.push(`/customers/${c.id}`)}
    />
  );
}
