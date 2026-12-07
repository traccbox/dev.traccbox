import { test } from "node:test";
import assert from "node:assert/strict";
import { gpsText } from "./gps";

test("shows the address, then coordinates, and never an object", () => {
  assert.equal(gpsText({ lat: 6.5, lng: 3.4, address: "Broad St", accuracy_m: 5 }), "Broad St");
  assert.equal(gpsText({ lat: 6.5, lng: 3.4, address: null }), "6.500000, 3.400000");
  assert.equal(gpsText("6.5,3.4"), "6.5,3.4");
  assert.equal(gpsText({ lat: null, lng: null }), null);
  assert.equal(gpsText(null), null);
});
