import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { UI_TRANSLATIONS, isScreenLanguage, translateLabel, withSecondLanguage } from "../src/lib/i18n/ui-labels";

let passed = 0;
let failed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
  } catch (err) {
    failed++;
    console.error(`FAIL ${name}`, err);
  }
}

test("English only by default; second language when chosen", () => {
  assert.equal(withSecondLanguage("New bill", "en"), "New bill");
  assert.equal(withSecondLanguage("New bill", "hi"), "New bill / नया बिल");
  assert.equal(withSecondLanguage("New bill", "bn"), "New bill / নতুন বিল");
  assert.equal(withSecondLanguage("Not in dictionary", "bn"), "Not in dictionary");
  assert.equal(translateLabel("New bill", "en"), null);
  assert.ok(isScreenLanguage("bn") && !isScreenLanguage("hinglish"));
});

test("every label has Hindi and Bengali", () => {
  for (const [en, pair] of Object.entries(UI_TRANSLATIONS)) {
    assert.ok(pair.hi.trim() && /[ऀ-ॿ]/.test(pair.hi), `${en}: Hindi`);
    assert.ok(pair.bn.trim() && /[ঀ-৿]/.test(pair.bn), `${en}: Bengali`);
  }
});

test("every <T>…</T>, t(\"…\") and page title used in the app is in the dictionary", () => {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (!p.includes("marketing") && !p.includes("studio")) walk(p);
      } else if (p.endsWith(".tsx")) files.push(p);
    }
  };
  walk(path.join(process.cwd(), "src/app/(app)"));
  walk(path.join(process.cwd(), "src/components"));
  const missing = new Set<string>();
  const patterns = [/<T>([^<{]+)<\/T>/g, /<T>\{"([^"]+)"\}<\/T>/g, /\bt\("([^"]+)"\)/g, /<TopBar\s+title="([^"]+)"/g, /label: "([^"]+)", icon/g];
  for (const f of files) {
    const src = fs.readFileSync(f, "utf8");
    for (const re of patterns) for (const m of src.matchAll(re)) {
      const key = m[1].trim().replace(/&amp;/g, "&");
      if (!UI_TRANSLATIONS[key]) missing.add(`${key}  (${path.relative(process.cwd(), f)})`);
    }
  }
  assert.deepEqual([...missing], []);
});

console.log(`${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
