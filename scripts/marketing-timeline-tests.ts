import assert from "node:assert/strict";
import { appear, clamp, easeOut, loopTime, progress, stopwatch, typed } from "../src/lib/marketing/timeline";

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

test("clamp", () => {
  assert.equal(clamp(-1), 0);
  assert.equal(clamp(2), 1);
  assert.equal(clamp(5, 0, 10), 5);
});

test("progress before, during, after", () => {
  assert.equal(progress(0, 100, 200), 0);
  assert.equal(progress(200, 100, 200), 0.5);
  assert.equal(progress(400, 100, 200), 1);
  assert.equal(progress(100, 100, 0), 1);
  assert.equal(progress(99, 100, 0), 0);
});

test("easeOut endpoints and monotonic", () => {
  assert.equal(easeOut(0), 0);
  assert.equal(easeOut(1), 1);
  assert.ok(easeOut(0.5) > 0.5);
  assert.equal(appear(0, 100), 0);
  assert.equal(appear(1000, 100), 1);
});

test("typed types one character per step", () => {
  assert.equal(typed("9903", 0, 100, 300), "");
  assert.equal(typed("9903", 100, 100, 300), "9");
  assert.equal(typed("9903", 450, 100, 300), "99");
  assert.equal(typed("9903", 5000, 100, 300), "9903");
});

test("loopTime wraps", () => {
  assert.equal(loopTime(12500, 12000), 500);
  assert.equal(loopTime(-500, 12000), 11500);
  assert.equal(loopTime(5, 0), 0);
});

test("stopwatch counts then freezes", () => {
  assert.equal(stopwatch(0, 500, 8000), "0.0");
  assert.equal(stopwatch(2000, 500, 8000), "1.5");
  assert.equal(stopwatch(20000, 500, 8000), "7.5");
});

console.log(`${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
