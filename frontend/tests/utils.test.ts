import test from "node:test";
import assert from "node:assert/strict";
import { cn, formatCurrency, formatDateTime } from "../src/lib/utils.ts";

test("cn merges tailwind classes without conflicts", () => {
  assert.equal(cn("px-2 py-1", "px-4"), "py-1 px-4");
  assert.equal(cn("text-sm", false && "hidden", "font-bold"), "text-sm font-bold");
});

test("formatCurrency formats numbers and strings with Taka symbol", () => {
  assert.equal(formatCurrency(1250), "৳1,250.00");
  assert.equal(formatCurrency("380.5"), "৳380.50");
  assert.equal(formatCurrency("not-a-number"), "৳0.00");
});

test("formatDateTime handles empty or invalid dates gracefully", () => {
  assert.equal(formatDateTime(null), "—");
  assert.equal(formatDateTime(undefined), "—");
  assert.equal(formatDateTime("invalid-date"), "—");
  assert.notEqual(formatDateTime("2026-12-01T10:00:00.000Z"), "—");
});
