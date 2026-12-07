import assert from "node:assert/strict";
import test from "node:test";
import { csvCell, escapeHtml, spreadsheetSafe } from "./safe";

test("html is escaped", () => {
  assert.equal(escapeHtml('<img src=x onerror="a()">'), "&lt;img src=x onerror=&quot;a()&quot;&gt;");
  assert.equal(escapeHtml(null), "");
});

test("formula-looking cells stay text, numbers stay numbers", () => {
  assert.equal(spreadsheetSafe("=HYPERLINK(1)"), "'=HYPERLINK(1)");
  assert.equal(spreadsheetSafe("+234 801"), "'+234 801");
  assert.equal(spreadsheetSafe("@cmd"), "'@cmd");
  assert.equal(spreadsheetSafe(-5.5), "-5.5");
  assert.equal(spreadsheetSafe("-12"), "-12");
  assert.equal(spreadsheetSafe("Ada Obi"), "Ada Obi");
  assert.equal(csvCell('say "hi", =1'), '"say ""hi"", =1"');
});
