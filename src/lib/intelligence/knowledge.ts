/**
 * Accelio Intelligence: what Accelio knows about salon and parlour services
 * before it has seen a single bill. Every number here is a starting point;
 * `cycle.ts` blends it with what each salon and each customer actually do.
 *
 * Cycles are in days: `min` = earliest a regular usually comes back,
 * `typical` = the usual gap, `max` = still normal, beyond it they are late.
 * Pure (no Supabase import) so it can be unit-tested.
 */

export type ServiceCategory =
  | "hair"
  | "beard"
  | "colour"
  | "treatment"
  | "skin"
  | "hair_removal"
  | "nails"
  | "occasion";

export type Audience = "men" | "women" | "all";

export interface ServiceKnowledge {
  key: string;
  label: string;
  category: ServiceCategory;
  audience: Audience;
  /** null for one-off services (bridal make-up, mehendi): no return cycle. */
  cycle: { min: number; typical: number; max: number } | null;
  /** Private services: reminders should never name them (parlour discreet mode). */
  discreet: boolean;
  /** Lower-case phrases staff type for this service (English, Hinglish, Bengali). */
  aliases: string[];
  /** Services commonly done in the same visit. */
  pairsWith: string[];
}

export const SERVICE_KNOWLEDGE: ServiceKnowledge[] = [
  {
    key: "haircut_men",
    label: "Haircut",
    category: "hair",
    audience: "men",
    cycle: { min: 18, typical: 28, max: 45 },
    discreet: false,
    aliases: ["haircut", "hair cut", "cutting", "hair cutting", "baal katna", "chul kata", "chul kaata", "gents cut", "men cut", "mens cut", "trim and style", "fade", "crew cut"],
    pairsWith: ["beard_trim", "head_massage", "hair_wash"],
  },
  {
    key: "haircut_women",
    label: "Haircut (women)",
    category: "hair",
    audience: "women",
    cycle: { min: 30, typical: 50, max: 90 },
    discreet: false,
    aliases: ["haircut women", "ladies cut", "ladies haircut", "layer cut", "step cut", "feather cut", "u cut", "v cut", "bob cut", "fringe", "bangs", "haircut (women)", "women haircut"],
    pairsWith: ["hair_spa", "hair_wash", "hair_colour"],
  },
  {
    key: "kids_haircut",
    label: "Kids haircut",
    category: "hair",
    audience: "all",
    cycle: { min: 21, typical: 30, max: 60 },
    discreet: false,
    aliases: ["kids haircut", "kid haircut", "child haircut", "baby haircut", "kids cut", "children cut"],
    pairsWith: [],
  },
  {
    key: "beard_trim",
    label: "Beard trim",
    category: "beard",
    audience: "men",
    cycle: { min: 5, typical: 10, max: 21 },
    discreet: false,
    aliases: ["beard", "beard trim", "beard styling", "beard shape", "dadhi", "dadi", "dari", "daadi", "moustache", "mustache", "mooch", "goatee"],
    pairsWith: ["haircut_men"],
  },
  {
    key: "shave",
    label: "Shave",
    category: "beard",
    audience: "men",
    cycle: { min: 3, typical: 7, max: 14 },
    discreet: false,
    aliases: ["shave", "shaving", "clean shave", "dadhi banana", "kamano", "daari kamano"],
    pairsWith: ["haircut_men", "facial"],
  },
  {
    key: "hair_colour",
    label: "Hair colour",
    category: "colour",
    audience: "all",
    cycle: { min: 25, typical: 40, max: 70 },
    discreet: false,
    aliases: ["hair colour", "hair color", "colour", "color", "hair dye", "dye", "mehndi colour", "henna", "black colour", "grey coverage", "beard colour", "beard color"],
    pairsWith: ["hair_spa", "haircut_men", "haircut_women"],
  },
  {
    key: "root_touchup",
    label: "Root touch-up",
    category: "colour",
    audience: "all",
    cycle: { min: 21, typical: 30, max: 45 },
    discreet: false,
    aliases: ["root touch up", "root touchup", "root touch-up", "touch up", "touchup", "roots"],
    pairsWith: ["hair_spa"],
  },
  {
    key: "highlights",
    label: "Highlights / global colour",
    category: "colour",
    audience: "all",
    cycle: { min: 45, typical: 75, max: 120 },
    discreet: false,
    aliases: ["highlights", "highlight", "global colour", "global color", "balayage", "streaks", "ombre", "fashion colour", "fashion color"],
    pairsWith: ["hair_spa", "haircut_women"],
  },
  {
    key: "hair_spa",
    label: "Hair spa",
    category: "treatment",
    audience: "all",
    cycle: { min: 15, typical: 30, max: 60 },
    discreet: false,
    aliases: ["hair spa", "spa", "hair treatment", "deep conditioning", "protein treatment", "anti dandruff", "dandruff treatment", "hair mask"],
    pairsWith: ["haircut_women", "hair_colour", "head_massage"],
  },
  {
    key: "head_massage",
    label: "Head massage",
    category: "treatment",
    audience: "all",
    cycle: { min: 7, typical: 21, max: 45 },
    discreet: false,
    aliases: ["head massage", "champi", "oil massage", "hair oil massage", "malish", "massage"],
    pairsWith: ["haircut_men", "hair_spa"],
  },
  {
    key: "smoothening",
    label: "Smoothening / keratin",
    category: "treatment",
    audience: "all",
    cycle: { min: 90, typical: 150, max: 240 },
    discreet: false,
    aliases: ["smoothening", "smoothing", "keratin", "rebonding", "straightening", "hair botox", "botox", "nanoplastia", "perming", "perm"],
    pairsWith: ["hair_spa"],
  },
  {
    key: "hair_wash",
    label: "Hair wash / blow-dry",
    category: "hair",
    audience: "all",
    cycle: { min: 5, typical: 10, max: 21 },
    discreet: false,
    aliases: ["hair wash", "wash", "shampoo", "blow dry", "blowdry", "blow-dry", "ironing", "styling", "curls", "hair styling"],
    pairsWith: ["haircut_women", "hair_spa"],
  },
  {
    key: "facial",
    label: "Facial",
    category: "skin",
    audience: "all",
    cycle: { min: 21, typical: 30, max: 60 },
    discreet: false,
    aliases: ["facial", "fesiyal", "fashial", "gold facial", "fruit facial", "diamond facial", "hydra facial", "hydrafacial", "o3 facial", "face treatment"],
    pairsWith: ["threading_eyebrows", "bleach", "cleanup"],
  },
  {
    key: "cleanup",
    label: "Clean-up",
    category: "skin",
    audience: "all",
    cycle: { min: 14, typical: 21, max: 40 },
    discreet: false,
    aliases: ["clean up", "cleanup", "clean-up", "face clean", "face cleanup"],
    pairsWith: ["threading_eyebrows", "bleach"],
  },
  {
    key: "bleach",
    label: "Bleach",
    category: "skin",
    audience: "all",
    cycle: { min: 21, typical: 30, max: 45 },
    discreet: true,
    aliases: ["bleach", "face bleach", "oxy bleach"],
    pairsWith: ["facial", "cleanup", "threading_eyebrows"],
  },
  {
    key: "detan",
    label: "De-tan",
    category: "skin",
    audience: "all",
    cycle: { min: 14, typical: 25, max: 45 },
    discreet: false,
    aliases: ["detan", "de tan", "de-tan", "d tan", "d-tan", "tan removal", "raaga"],
    pairsWith: ["facial", "cleanup"],
  },
  {
    key: "threading_eyebrows",
    label: "Threading (eyebrows)",
    category: "hair_removal",
    audience: "women",
    cycle: { min: 12, typical: 18, max: 28 },
    discreet: true,
    aliases: ["threading", "eyebrow", "eyebrows", "eye brow", "brows", "bhuru", "bhuru plucking", "bhaun", "bhau", "threading (eyebrows)", "eyebrow threading"],
    pairsWith: ["upper_lip", "facial", "cleanup"],
  },
  {
    key: "upper_lip",
    label: "Upper lip / face threading",
    category: "hair_removal",
    audience: "women",
    cycle: { min: 12, typical: 18, max: 28 },
    discreet: true,
    aliases: ["upper lip", "upperlip", "lip", "chin", "forehead", "full face threading", "face threading", "side locks", "sidelocks"],
    pairsWith: ["threading_eyebrows"],
  },
  {
    key: "waxing",
    label: "Waxing",
    category: "hair_removal",
    audience: "all",
    cycle: { min: 18, typical: 25, max: 40 },
    discreet: true,
    aliases: ["wax", "waxing", "full arms", "full legs", "half arms", "half legs", "arms wax", "legs wax", "hand wax", "leg wax", "rica", "rica wax", "chocolate wax", "underarms", "underarm", "full body wax", "bikini", "back wax", "stomach wax"],
    pairsWith: ["threading_eyebrows", "manicure", "pedicure"],
  },
  {
    key: "manicure",
    label: "Manicure",
    category: "nails",
    audience: "all",
    cycle: { min: 14, typical: 21, max: 40 },
    discreet: false,
    aliases: ["manicure", "mani", "hand spa", "nail cut", "nail paint", "nail polish"],
    pairsWith: ["pedicure"],
  },
  {
    key: "pedicure",
    label: "Pedicure",
    category: "nails",
    audience: "all",
    cycle: { min: 14, typical: 21, max: 40 },
    discreet: false,
    aliases: ["pedicure", "pedi", "foot spa", "feet spa"],
    pairsWith: ["manicure"],
  },
  {
    key: "nail_art",
    label: "Nail art / extensions",
    category: "nails",
    audience: "women",
    cycle: { min: 14, typical: 21, max: 30 },
    discreet: false,
    aliases: ["nail art", "nail extension", "nail extensions", "gel nails", "gel polish", "acrylic nails", "refill"],
    pairsWith: ["manicure"],
  },
  {
    key: "makeup",
    label: "Make-up / bridal",
    category: "occasion",
    audience: "all",
    cycle: null,
    discreet: false,
    aliases: ["makeup", "make up", "make-up", "bridal", "bride", "party makeup", "engagement makeup", "reception makeup", "groom", "saree draping", "saree", "draping", "hairdo", "bun", "juda"],
    pairsWith: ["hair_wash", "manicure"],
  },
  {
    key: "mehendi",
    label: "Mehendi",
    category: "occasion",
    audience: "women",
    cycle: null,
    discreet: false,
    aliases: ["mehendi", "mehndi design", "mehandi", "henna design", "alta"],
    pairsWith: ["makeup"],
  },
];

const BY_KEY = new Map(SERVICE_KNOWLEDGE.map((s) => [s.key, s]));

export function getServiceKnowledge(key: string): ServiceKnowledge | null {
  return BY_KEY.get(key) ?? null;
}

/** Lower-case, punctuation to spaces, collapsed. "Waxing (Full-Legs)" -> "waxing full legs". */
export function normalizeServiceName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9ऀ-ॿঀ-৿]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function containsPhrase(haystack: string, phrase: string): boolean {
  return ` ${haystack} `.includes(` ${phrase} `);
}

export interface MatchContext {
  gender?: "female" | "male" | "other" | null;
  salonType?: "salon" | "parlour" | "unisex" | null;
}

/**
 * Maps whatever staff typed ("Cutting", "dari trim", "Rica full legs") to a
 * known service, or null. The longest alias found in the name wins, so
 * "root touch up" beats "touch up" and "hair colour" beats "colour".
 * Haircuts are split by who the customer is (gender, else salon type).
 */
/** Every alias, normalized once, longest first. */
const ALIAS_INDEX: { phrase: string; service: ServiceKnowledge }[] = SERVICE_KNOWLEDGE.flatMap((service) =>
  service.aliases.map((alias) => ({ phrase: normalizeServiceName(alias), service }))
).sort((a, b) => b.phrase.length - a.phrase.length);

const matchCache = new Map<string, ServiceKnowledge | null>();

export function matchService(name: string | null | undefined, context: MatchContext = {}): ServiceKnowledge | null {
  if (!name) return null;
  const cacheKey = `${name}\u0000${context.gender ?? ""}\u0000${context.salonType ?? ""}`;
  const cached = matchCache.get(cacheKey);
  if (cached !== undefined) return cached;
  const result = matchServiceUncached(name, context);
  if (matchCache.size > 20000) matchCache.clear();
  matchCache.set(cacheKey, result);
  return result;
}

function matchServiceUncached(name: string, context: MatchContext): ServiceKnowledge | null {
  const text = normalizeServiceName(name);
  if (!text) return null;

  // Longest alias first, so the first hit is the most specific one.
  let best: ServiceKnowledge | null = null;
  for (const { phrase, service } of ALIAS_INDEX) {
    if (containsPhrase(text, phrase)) {
      best = service;
      break;
    }
  }
  if (!best) return null;

  // "Haircut" alone: decide men's vs women's by the customer, then the shop.
  if (best.key === "haircut_men" && !/\b(gents|men|mens|fade|crew)\b/.test(text)) {
    const female = context.gender === "female" || (context.gender == null && context.salonType === "parlour");
    if (female) return BY_KEY.get("haircut_women") ?? best;
  }
  return best;
}

/** The services worth suggesting for a customer in this kind of shop. */
export function servicesFor(audience: "men" | "women" | null): ServiceKnowledge[] {
  return SERVICE_KNOWLEDGE.filter((s) => !audience || s.audience === "all" || s.audience === audience);
}
