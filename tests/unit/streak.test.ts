import { test } from "node:test";
import assert from "node:assert/strict";
import { istDate, nextStreak } from "../../src/lib/streak";

test("IST date rolls over at 18:30 UTC", () => {
  assert.equal(istDate(0, new Date("2026-12-24T18:29:00Z")), "2026-12-24");
  assert.equal(istDate(0, new Date("2026-12-24T18:31:00Z")), "2026-12-25");
});

test("streak continues, holds or restarts", () => {
  assert.equal(nextStreak(3, "2026-12-23", "2026-12-24", "2026-12-23"), 4);
  assert.equal(nextStreak(4, "2026-12-24", "2026-12-24", "2026-12-23"), 4);
  assert.equal(nextStreak(9, "2026-12-20", "2026-12-24", "2026-12-23"), 1);
});
