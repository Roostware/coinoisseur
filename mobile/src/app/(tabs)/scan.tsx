import { router } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Text, View } from "react-native";
import { useSWRConfig } from "swr";
import { Button, ErrorText, Muted } from "@/components/ui";
import { ApiRequestError } from "@/lib/api";
import { uploadReceipt } from "@/lib/upload";
import { colors } from "@/theme";

export default function Scan() {
  const { mutate } = useSWRConfig();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pick(source: "camera" | "library") {
    setError(null);
    try {
      if (source === "camera") {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          setError("Camera access is turned off. Allow it in Settings, or choose a photo instead.");
          return;
        }
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 1, allowsEditing: false };
      const result = source === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      const asset = result.canceled ? null : result.assets[0];
      if (!asset) return;
      setBusy(true);
      const id = await uploadReceipt(asset.uri, asset.width, asset.height);
      // Lists and totals change as soon as the receipt exists.
      void mutate((key) => typeof key === "string" && key.startsWith("/api/"));
      router.push({ pathname: "/receipt/[id]", params: { id } });
    } catch (err) {
      setError(err instanceof ApiRequestError || err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ flex: 1, padding: 24, justifyContent: "center", gap: 16 }}>
      <Text style={{ color: colors.ink, fontSize: 22, fontWeight: "600", textAlign: "center" }}>Scan a receipt</Text>
      <Muted style={{ textAlign: "center" }}>Lay it flat in good light. We&apos;ll read the details for you.</Muted>
      <Button label="Take a photo" onPress={() => void pick("camera")} busy={busy} />
      <Button label="Choose from gallery" variant="secondary" onPress={() => void pick("library")} disabled={busy} />
      {busy && <Muted style={{ textAlign: "center" }}>Uploading…</Muted>}
      {error && <ErrorText>{error}</ErrorText>}
    </View>
  );
}
