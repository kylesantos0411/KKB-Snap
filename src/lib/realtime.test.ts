import assert from "node:assert/strict";
import test from "node:test";
import { realtimeTables } from "./realtimeConfig";

test("subscribes to every mutable tab table", () => {
  assert.deepEqual(realtimeTables, ["tabs", "participants", "receipt_items", "item_claims", "payment_requests"]);
});
