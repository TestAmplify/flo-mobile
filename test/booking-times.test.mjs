import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";

process.env.TZ = "America/Chicago";
const source = fs.readFileSync(
  new URL("../src/bookingTimes.ts", import.meta.url),
  "utf8",
);
const { outputText } = ts.transpileModule(source, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
  },
});
const { canAddTime, timesForDay, timeLabel } = await import(
  "data:text/javascript;base64," + Buffer.from(outputText).toString("base64")
);

test("half-hour notice and sixty-day cutoff include their exact boundaries", () => {
  const now = Date.parse("2026-11-26T10:00:00Z");
  assert.ok(canAddTime(now + 1800000, now, []));
  assert.ok(!canAddTime(now + 1799999, now, []));
  assert.ok(canAddTime(now + 60 * 86400000, now, []));
  assert.ok(!canAddTime(now + 60 * 86400000 + 1, now, []));
});

test("occupied times exclude overlaps and allow adjacent half-hours", () => {
  const t = Date.parse("2026-11-26T10:00:00Z");
  const slots = [new Date(t).toISOString()];
  for (const delta of [-1, 0, 1, 1799999])
    assert.ok(!canAddTime(t + delta, t - 86400000, slots));
  for (const delta of [-1800000, 1800000])
    assert.ok(canAddTime(t + delta, t - 86400000, slots));
});

test("spring-forward skips two choices and fall-back labels both repeated hours distinctly", () => {
  const spring = new Date(2026, 2, 8),
    fall = new Date(2026, 10, 1);
  const choices = (day) => timesForDay(day, +day - 86400000, []);
  assert.equal(choices(spring).length, 46);
  assert.ok(choices(spring).every((time) => new Date(time).getHours() !== 2));
  const extra = choices(fall);
  assert.equal(extra.length, 50);
  assert.equal(new Set(extra.map(timeLabel)).size, 50);
});
