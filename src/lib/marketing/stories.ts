/**
 * Success stories from real salons, shown on the homepage once there is at
 * least one. Add one only with the owner's written permission, and use the
 * salon's own money-back report numbers (they are estimates; say so).
 * Never invent a story, a quote or a number.
 */

export interface SalonStory {
  salon: string;
  area: string;
  kind: "Men's salon" | "Unisex salon" | "Beauty parlour";
  /** The owner's own words. */
  quote: string;
  owner: string;
  /** From the Money back report, e.g. "₹14,300 back in 90 days (estimated)". */
  result: string;
  /** Optional photo in public/marketing/photos (with permission). */
  photo?: string;
}

export const STORIES: SalonStory[] = [];
