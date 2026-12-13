import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useState } from "react";
import { useSWRConfig } from "swr";
import { errorMessage } from "./api";
import { uploadReceipt } from "./upload";

/** Uploads a photo and opens the new receipt, which shows the reading progress. */
export function useReceiptUpload() {
  const { mutate } = useSWRConfig();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(uri: string, width: number, height: number) {
    setWorking(true);
    setError(null);
    try {
      const id = await uploadReceipt(uri, width, height);
      // Lists and totals change as soon as the receipt exists.
      void mutate((key) => typeof key === "string" && key.startsWith("/api/"));
      router.replace({ pathname: "/receipt/[id]", params: { id } });
    } catch (err) {
      setError(errorMessage(err));
      setWorking(false);
    }
  }

  async function choosePhoto() {
    setError(null);
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1, allowsEditing: false });
    const asset = result.canceled ? null : result.assets[0];
    if (asset) await upload(asset.uri, asset.width, asset.height);
  }

  return { working, error, upload, choosePhoto };
}
