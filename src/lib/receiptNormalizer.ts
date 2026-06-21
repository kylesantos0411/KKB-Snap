import { ReceiptDraft, ReceiptDraftItem } from "@/types/domain";
import { cents } from "./money";

type AnyRecord = Record<string, unknown>;

function asRecord(value: unknown): AnyRecord | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as AnyRecord) : undefined;
}

function fieldValue(field: unknown): unknown {
  const record = asRecord(field);

  if (!record) {
    return field;
  }

  if (record.value !== undefined) {
    return record.value;
  }

  if (record.content !== undefined) {
    return record.content;
  }

  if (record.raw_value !== undefined) {
    return record.raw_value;
  }

  return field;
}

function textField(...fields: unknown[]): string | undefined {
  for (const field of fields) {
    const value = fieldValue(field);
    if (typeof value === "string" && value.trim().length > 0) {
      return value.trim();
    }
  }

  return undefined;
}

function numberField(...fields: unknown[]): number | undefined {
  for (const field of fields) {
    const value = fieldValue(field);

    if (typeof value === "number" && Number.isFinite(value)) {
      return value;
    }

    if (typeof value === "string") {
      const parsed = Number.parseFloat(value.replace(/[^\d.-]/g, ""));
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  }

  return undefined;
}

function confidenceField(field: unknown): number | undefined {
  const record = asRecord(field);
  const confidence = record?.confidence;

  return typeof confidence === "number" ? confidence : undefined;
}

function predictionFromResponse(raw: unknown): AnyRecord {
  const root = asRecord(raw) ?? {};
  const document = asRecord(root.document);
  const inference = asRecord(document?.inference);
  const prediction = asRecord(inference?.prediction) ?? asRecord(root.prediction) ?? root;

  return prediction;
}

function lineItemsFromPrediction(prediction: AnyRecord): unknown[] {
  const candidates = [prediction.line_items, prediction.items, prediction.positions];

  for (const candidate of candidates) {
    const value = fieldValue(candidate);
    if (Array.isArray(value)) {
      return value;
    }
  }

  return [];
}

function normalizeLineItem(lineItem: unknown, index: number): ReceiptDraftItem | undefined {
  const item = asRecord(lineItem) ?? {};
  const name =
    textField(item.description, item.name, item.product_name, item.label, item.text) ?? `Receipt item ${index + 1}`;
  const quantity = numberField(item.quantity, item.qty) ?? 1;
  const total = numberField(item.total_price, item.total_amount, item.amount, item.price);
  const unit = numberField(item.unit_price, item.price, total !== undefined ? total / quantity : undefined);
  const totalPriceCents = cents(total ?? (unit ?? 0) * quantity);

  if (totalPriceCents <= 0 && name.startsWith("Receipt item")) {
    return undefined;
  }

  return {
    name,
    quantity,
    unitPriceCents: cents(unit ?? total ?? 0),
    totalPriceCents,
    confidence: confidenceField(item.description) ?? confidenceField(item.total_price),
  };
}

export function normalizeMindeeReceipt(raw: unknown): ReceiptDraft {
  const prediction = predictionFromResponse(raw);
  const taxes = fieldValue(prediction.taxes);
  const taxFromList = Array.isArray(taxes)
    ? taxes.reduce((sum, tax) => sum + (numberField(asRecord(tax)?.amount) ?? 0), 0)
    : undefined;
  const items = lineItemsFromPrediction(prediction)
    .map((lineItem, index) => normalizeLineItem(lineItem, index))
    .filter((item): item is ReceiptDraftItem => Boolean(item));

  return {
    merchantName: textField(prediction.supplier_name, prediction.merchant_name, prediction.store_name),
    receiptDate: textField(prediction.date, prediction.receipt_date),
    subtotalCents: cents(numberField(prediction.total_net, prediction.subtotal)),
    totalCents: cents(numberField(prediction.total_amount, prediction.total, prediction.total_incl)),
    taxCents: cents(numberField(prediction.total_tax, prediction.tax, taxFromList)),
    items,
    raw,
  };
}
