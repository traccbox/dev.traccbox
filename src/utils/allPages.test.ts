import assert from "node:assert/strict";
import test from "node:test";
import { allPages } from "./allPages";

test("walks every page the server reports", async () => {
  const r = await allPages(async (p) => ({ data: [p], meta: { total_pages: 3 } }));
  assert.deepEqual(r, { rows: [1, 2, 3], truncated: false });
});

test("stops on an empty page when there is no total", async () => {
  const r = await allPages(async (p) => ({ data: p < 3 ? [p] : [] }));
  assert.deepEqual(r.rows, [1, 2]);
});

test("says so when it had to stop early", async () => {
  const r = await allPages(async (p) => ({ data: [p], meta: { total_pages: 99 } }), { maxPages: 2 });
  assert.equal(r.truncated, true);
});
