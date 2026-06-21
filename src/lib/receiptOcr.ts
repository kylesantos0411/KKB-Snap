import * as ImageManipulator from "expo-image-manipulator";
import { ReceiptDraft } from "@/types/domain";
import { demoReceiptDraft } from "./sampleData";
import { supabase } from "./supabase";

export async function compressReceiptImage(uri: string) {
  return ImageManipulator.manipulateAsync(
    uri,
    [
      {
        resize: {
          width: 1600,
        },
      },
    ],
    {
      base64: true,
      compress: 0.78,
      format: ImageManipulator.SaveFormat.JPEG,
    },
  );
}

export async function parseReceiptImage(uri: string): Promise<ReceiptDraft> {
  if (!supabase) {
    return demoReceiptDraft;
  }

  const compressed = await compressReceiptImage(uri);
  const response = await supabase.functions.invoke<ReceiptDraft>("parse-receipt", {
    body: {
      fileName: "receipt.jpg",
      imageBase64: compressed.base64,
      mimeType: "image/jpeg",
    },
  });

  if (response.error) {
    console.warn("Receipt OCR function unavailable, using demo receipt.", response.error.message);
    return demoReceiptDraft;
  }

  return response.data ?? demoReceiptDraft;
}
