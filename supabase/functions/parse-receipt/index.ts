import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

type AnyRecord = Record<string, unknown>;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const mindeeBaseUrl = "https://api-v2.mindee.net/v2";

function asRecord(value: unknown): AnyRecord | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as AnyRecord) : undefined;
}

function fieldValue(field: unknown): unknown {
  const record = asRecord(field);

  if (!record) {
    return field;
  }

  return record.value ?? record.content ?? record.raw_value ?? record.values ?? record.items ?? record.fields ?? field;
}

function field(record: AnyRecord, ...keys: string[]) {
  for (const key of keys) {
    if (record[key] !== undefined) {
      return record[key];
    }
  }

  return undefined;
}

function textField(...fields: unknown[]): string | undefined {
  for (const field of fields) {
    const value = fieldValue(field);
    if (typeof value === "string" && value.trim()) {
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

function cents(value: number | undefined): number {
  return Math.round((value ?? 0) * 100);
}

function confidenceScore(value: unknown): number | undefined {
  const confidence = asRecord(value)?.confidence ?? value;

  if (typeof confidence === "number" && Number.isFinite(confidence)) {
    return confidence > 1 ? confidence / 100 : confidence;
  }

  if (typeof confidence !== "string") {
    return undefined;
  }

  const normalized = confidence.trim().toLowerCase();

  if (normalized === "certain") {
    return 1;
  }
  if (normalized === "high") {
    return 0.85;
  }
  if (normalized === "medium") {
    return 0.6;
  }
  if (normalized === "low") {
    return 0.35;
  }

  return undefined;
}

function predictionFromResponse(raw: unknown): AnyRecord {
  const root = asRecord(raw) ?? {};
  const v2Inference = asRecord(root.inference);
  const v2Result = asRecord(v2Inference?.result);
  const v2Fields = asRecord(v2Result?.fields);
  const document = asRecord(root.document);
  const inference = asRecord(document?.inference);

  return v2Fields ?? asRecord(inference?.prediction) ?? asRecord(root.prediction) ?? root;
}

function lineItemsFrom(prediction: AnyRecord) {
  const value = fieldValue(field(prediction, "line_items", "Line Items", "lineItems"));
  return Array.isArray(value) ? value : [];
}

function normalizeLineItem(lineItem: unknown, index: number) {
  const item = asRecord(fieldValue(lineItem)) ?? asRecord(lineItem) ?? {};
  const quantity = numberField(field(item, "quantity", "Quantity", "qty")) ?? 1;
  const total = numberField(field(item, "total_price", "Total Price", "totalAmount", "amount", "price"));
  const unit = numberField(field(item, "unit_price", "Unit Price"), total !== undefined ? total / quantity : undefined);
  const totalPriceCents = cents(total ?? (unit ?? 0) * quantity);

  if (totalPriceCents <= 0) {
    return undefined;
  }

  return {
    name: textField(field(item, "description", "Description", "name", "product_name")) ?? `Receipt item ${index + 1}`,
    quantity,
    unitPriceCents: cents(unit ?? total ?? 0),
    totalPriceCents,
    confidence: confidenceScore(field(item, "description", "Description")) ??
      confidenceScore(field(item, "total_price", "Total Price")),
  };
}

function normalizeReceipt(raw: unknown) {
  const prediction = predictionFromResponse(raw);
  const items = lineItemsFrom(prediction).map(normalizeLineItem).filter(Boolean);

  return {
    merchantName: textField(field(prediction, "supplier_name", "Supplier Name", "merchant_name", "store_name")),
    receiptDate: textField(field(prediction, "date", "Date", "receipt_date")),
    subtotalCents: cents(numberField(field(prediction, "total_net", "Total Net", "subtotal"))),
    totalCents: cents(numberField(field(prediction, "total_amount", "Total Amount", "total", "total_incl"))),
    taxCents: cents(numberField(field(prediction, "total_tax", "Total Tax", "tax"))),
    tipCents: cents(numberField(field(prediction, "tips_gratuity", "Tips & Gratuity", "tip"))),
    items,
    raw,
  };
}

function base64ToBlob(imageBase64: string, mimeType: string): Blob {
  const binary = atob(imageBase64);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return new Blob([bytes], { type: mimeType });
}

async function readJson(response: Response) {
  const text = await response.text();

  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

async function enqueueMindeeInference(apiKey: string, modelId: string, imageBase64: string, mimeType: string, fileName: string) {
  const form = new FormData();
  form.append("model_id", modelId);
  form.append("file", base64ToBlob(imageBase64, mimeType), fileName);
  form.append("confidence", "true");

  const response = await fetch(`${mindeeBaseUrl}/products/extraction/enqueue`, {
    method: "POST",
    headers: {
      Authorization: apiKey,
    },
    body: form,
  });
  const raw = await readJson(response);

  if (!response.ok) {
    return { error: raw, status: response.status };
  }

  return { raw, status: response.status };
}

async function pollMindeeResult(apiKey: string, enqueueResult: AnyRecord) {
  const job = asRecord(enqueueResult.job);
  const pollingUrl = typeof job?.polling_url === "string" ? job.polling_url : undefined;
  const firstResultUrl = typeof job?.result_url === "string" ? job.result_url : undefined;

  for (let attempt = 0; attempt < 18; attempt += 1) {
    const resultUrl = attempt === 0 ? firstResultUrl : undefined;

    if (resultUrl) {
      const result = await fetch(resultUrl, { headers: { Authorization: apiKey } });
      if (result.ok) {
        return await readJson(result);
      }
    }

    if (!pollingUrl) {
      break;
    }

    const url = new URL(pollingUrl);
    url.searchParams.set("redirect", "false");

    const pollResponse = await fetch(url, { headers: { Authorization: apiKey } });
    const poll = await readJson(pollResponse);
    const pollJob = asRecord(asRecord(poll)?.job);
    const status = String(pollJob?.status ?? "").toLowerCase();
    const polledResultUrl = typeof pollJob?.result_url === "string" ? pollJob.result_url : undefined;

    if (status === "failed") {
      throw new Error("Mindee processing failed");
    }

    if (status === "processed" && polledResultUrl) {
      const result = await fetch(polledResultUrl, { headers: { Authorization: apiKey } });
      if (!result.ok) {
        throw new Error("Mindee result retrieval failed");
      }
      return await readJson(result);
    }

    await new Promise((resolve) => setTimeout(resolve, 1200));
  }

  throw new Error("Mindee processing timed out");
}

serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const apiKey = Deno.env.get("MINDEE_API_KEY");
    const modelId = Deno.env.get("MINDEE_MODEL_ID");

    if (!apiKey) {
      return Response.json({ error: "MINDEE_API_KEY is not configured" }, { status: 500, headers: corsHeaders });
    }

    if (!modelId) {
      return Response.json({ error: "MINDEE_MODEL_ID is not configured" }, { status: 500, headers: corsHeaders });
    }

    const { imageBase64, mimeType = "image/jpeg", fileName = "receipt.jpg" } = await request.json();

    if (!imageBase64 || typeof imageBase64 !== "string") {
      return Response.json({ error: "imageBase64 is required" }, { status: 400, headers: corsHeaders });
    }

    const enqueued = await enqueueMindeeInference(apiKey, modelId, imageBase64, mimeType, fileName);

    if (enqueued.error) {
      return Response.json(
        { error: "Mindee request failed", raw: enqueued.error },
        { status: enqueued.status, headers: corsHeaders },
      );
    }

    const result = await pollMindeeResult(apiKey, enqueued.raw);

    return Response.json(normalizeReceipt(result), { headers: corsHeaders });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Unknown receipt parsing error" },
      { status: 500, headers: corsHeaders },
    );
  }
});
