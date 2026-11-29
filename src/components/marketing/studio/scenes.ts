import type * as React from "react";
import { BillScene, BILL_SCENE_LENGTH } from "./bill-scene";
import { CustomerChatScene, CUSTOMER_CHAT_SCENE_LENGTH } from "./customer-chat-scene";
import { OwnerScene, OWNER_SCENE_LENGTH } from "./owner-scene";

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

export type SceneId = keyof typeof SCENES;

export function isSceneId(value: string): value is SceneId {
  return Object.prototype.hasOwnProperty.call(SCENES, value);
}
