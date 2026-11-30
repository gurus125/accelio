/** The dashboard's "Getting started" checklist. Pure. */

import type { GuideId } from "./guides";

export interface SetupState {
  salonTypeSet: boolean;
  services: number;
  staff: number;
  bills: number;
  whatsappConnected: boolean;
  remindersSent: number;
}

export interface SetupStep {
  key: string;
  label: string;
  hint: string;
  done: boolean;
  href: string;
  guide: GuideId;
}

export function gettingStartedSteps(s: SetupState): SetupStep[] {
  return [
    { key: "type", label: "Choose your shop type", hint: "Men's salon, parlour or unisex", done: s.salonTypeSet, href: "/settings", guide: "services-staff" },
    { key: "prices", label: "Add services and prices", hint: "Load the ready list, edit any price", done: s.services > 0, href: "/settings", guide: "services-staff" },
    { key: "staff", label: "Add your staff", hint: "So each bill line shows who did it", done: s.staff > 0, href: "/settings", guide: "services-staff" },
    { key: "bill", label: "Make your first bill", hint: "Try a practice bill first if you like", done: s.bills > 0, href: "/counter", guide: "first-bill" },
    { key: "whatsapp", label: "Connect WhatsApp", hint: "Bills and reminders from your number", done: s.whatsappConnected, href: "/settings", guide: "connect-whatsapp" },
    { key: "reminder", label: "Send your first reminders", hint: "One tap on the morning message", done: s.remindersSent > 0, href: "/insights", guide: "morning-digest" },
  ];
}

export function setupProgress(steps: SetupStep[]): { done: number; total: number; complete: boolean } {
  const done = steps.filter((s) => s.done).length;
  return { done, total: steps.length, complete: done === steps.length };
}
