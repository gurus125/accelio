/** Add to home screen: manifest and icons. `npm test`. */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import manifest from "../src/app/manifest";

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
const root = path.resolve(__dirname, process.env.TEST_BUILD_DIR ? "../.." : "..");

test("manifest opens full-screen at the counter, with real icons", () => {
  const m = manifest();
  assert.equal(m.display, "standalone");
  assert.ok(String(m.start_url).startsWith("/counter"));
  const icons = m.icons ?? [];
  assert.ok(icons.some((i) => i.sizes === "192x192"));
  assert.ok(icons.some((i) => i.sizes === "512x512" && i.purpose === "maskable"));
  for (const i of icons) assert.ok(existsSync(path.join(root, "public", i.src)), i.src);
  assert.ok(existsSync(path.join(root, "public/icons/apple-touch-icon.png")));
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
