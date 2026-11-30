import type * as React from "react";
import { BillScene, BILL_SCENE_LENGTH } from "./bill-scene";
import { CustomerChatScene, CUSTOMER_CHAT_SCENE_LENGTH } from "./customer-chat-scene";
import { OwnerScene, OWNER_SCENE_LENGTH } from "./owner-scene";
import { GuideScene } from "./guide-scene";
import { STEP_MS, getGuide, guideLengthMs, type Guide, type GuideId } from "@/lib/help/guides";

export interface SceneDefinition {
  Component: React.ComponentType<{ t: number }>;
  /** One loop, in ms. */
  length: number;
  /** Frame used as the video's poster image (ms). */
  posterAt: number;
}

/**
 * The homepage demo scenes. Recorded into public/marketing/videos by
 * `npm run record:marketing` (scripts/record-marketing-media.ts).
 */
export const SCENES = {
  bill: { Component: BillScene, length: BILL_SCENE_LENGTH, posterAt: 6000 },
  "customer-chat": { Component: CustomerChatScene, length: CUSTOMER_CHAT_SCENE_LENGTH, posterAt: 5200 },
  owner: { Component: OwnerScene, length: OWNER_SCENE_LENGTH, posterAt: 5600 },
} satisfies Record<string, SceneDefinition>;

export type SceneId = keyof typeof SCENES | `guide-${GuideId}`;

export function isSceneId(value: string): value is SceneId {
  if (value.startsWith("guide-")) return getGuide(value.slice(6)) !== null;
  return Object.prototype.hasOwnProperty.call(SCENES, value);
}

/** A homepage scene, or a how-to guide recorded from /studio/guide-<id>. */
export function getScene(id: SceneId): SceneDefinition {
  if (id.startsWith("guide-")) {
    const guide = getGuide(id.slice(6)) as Guide;
    const Component = ({ t }: { t: number }) => <GuideScene guide={guide} t={t} />;
    return { Component, length: guideLengthMs(guide), posterAt: Math.min(guideLengthMs(guide) - 100, STEP_MS + 2600) };
  }
  return SCENES[id as keyof typeof SCENES];
}
