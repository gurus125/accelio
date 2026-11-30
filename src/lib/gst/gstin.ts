/**
 * GSTIN checks and Indian state codes. Pure.
 * A GSTIN is 15 characters: 2-digit state code, 10-character PAN, entity
 * number, "Z", and a check character (base-36 checksum).
 */

export const STATES: Record<string, string> = {
  "01": "Jammu and Kashmir",
  "02": "Himachal Pradesh",
  "03": "Punjab",
  "04": "Chandigarh",
  "05": "Uttarakhand",
  "06": "Haryana",
  "07": "Delhi",
  "08": "Rajasthan",
  "09": "Uttar Pradesh",
  "10": "Bihar",
  "11": "Sikkim",
  "12": "Arunachal Pradesh",
  "13": "Nagaland",
  "14": "Manipur",
  "15": "Mizoram",
  "16": "Tripura",
  "17": "Meghalaya",
  "18": "Assam",
  "19": "West Bengal",
  "20": "Jharkhand",
  "21": "Odisha",
  "22": "Chhattisgarh",
  "23": "Madhya Pradesh",
  "24": "Gujarat",
  "26": "Dadra and Nagar Haveli and Daman and Diu",
  "27": "Maharashtra",
  "29": "Karnataka",
  "30": "Goa",
  "31": "Lakshadweep",
  "32": "Kerala",
  "33": "Tamil Nadu",
  "34": "Puducherry",
  "35": "Andaman and Nicobar Islands",
  "36": "Telangana",
  "37": "Andhra Pradesh",
  "38": "Ladakh",
};

export const DEFAULT_STATE_CODE = "19"; // West Bengal (Kolkata)

const CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** The GSTIN check character for the first 14 characters. */
export function gstinCheckChar(first14: string): string {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const v = CHARS.indexOf(first14[i]);
    const product = v * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return CHARS[(36 - (sum % 36)) % 36];
}

export function normalizeGstin(value: string | null | undefined): string {
  return (value ?? "").replace(/\s+/g, "").toUpperCase();
}

export type GstinProblem = "length" | "format" | "state" | "checksum";

/** null when valid; otherwise what's wrong, so the owner can fix it. */
export function gstinProblem(value: string): GstinProblem | null {
  const g = normalizeGstin(value);
  if (g.length !== 15) return "length";
  if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) return "format";
  if (!STATES[g.slice(0, 2)]) return "state";
  if (gstinCheckChar(g.slice(0, 14)) !== g[14]) return "checksum";
  return null;
}

export function isValidGstin(value: string | null | undefined): boolean {
  return Boolean(value) && gstinProblem(value as string) === null;
}

export const GSTIN_PROBLEM_TEXT: Record<GstinProblem, string> = {
  length: "A GSTIN has 15 letters and numbers.",
  format: "That doesn't look like a GSTIN. Check it on your GST certificate.",
  state: "The first 2 digits (state code) aren't a valid state.",
  checksum: "One character looks mistyped. Check the GSTIN on your certificate.",
};

export function stateOfGstin(gstin: string): string | null {
  const code = normalizeGstin(gstin).slice(0, 2);
  return STATES[code] ? code : null;
}

export function stateName(code: string | null | undefined): string {
  return (code && STATES[code]) || "";
}
