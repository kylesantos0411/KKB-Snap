import assert from "node:assert/strict";
import test from "node:test";
import { normalizeMindeeReceipt } from "./receiptNormalizer";

test("normalizes Mindee receipt fields into KKB Snap draft data", () => {
  const draft = normalizeMindeeReceipt({
    document: {
      inference: {
        prediction: {
          supplier_name: { value: "Cafe Mabuhay" },
          date: { value: "2026-06-15" },
          total_tax: { value: 12.5 },
          total_amount: { value: 162.5 },
          line_items: [
            {
              description: { value: "Halo-halo", confidence: 0.98 },
              quantity: { value: 1 },
              unit_price: { value: 95 },
              total_price: { value: 95 },
            },
            {
              description: { value: "Turon" },
              quantity: { value: 2 },
              unit_price: { value: 27.5 },
              total_price: { value: 55 },
            },
          ],
        },
      },
    },
  });

  assert.equal(draft.merchantName, "Cafe Mabuhay");
  assert.equal(draft.receiptDate, "2026-06-15");
  assert.equal(draft.taxCents, 1250);
  assert.equal(draft.totalCents, 16250);
  assert.deepEqual(
    draft.items.map((item) => [item.name, item.quantity, item.totalPriceCents]),
    [
      ["Halo-halo", 1, 9500],
      ["Turon", 2, 5500],
    ],
  );
});
