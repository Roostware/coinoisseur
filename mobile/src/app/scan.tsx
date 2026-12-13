import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Image, View } from "react-native";
import DocumentScanner, { ResponseType, ScanDocumentResponseStatus } from "react-native-document-scanner-plugin";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Backdrop, Button, Card, ErrorText, Logo, Text } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { useReceiptUpload } from "@/lib/useUpload";
import { colors } from "@/theme";

const imageSize = (uri: string) =>
  new Promise<{ width: number; height: number }>((resolve, reject) => Image.getSize(uri, (width, height) => resolve({ width, height }), reject));

const close = () => (router.canGoBack() ? router.back() : router.replace("/"));

/**
 * Receipt scanner. Opens Google's document scanner, which does what the website's scanner does: it
 * finds the receipt in the live camera view, waits for the phone to be steady and in focus, takes
 * the shot by itself (Auto mode, on by default) and crops it to the paper. The cropped photo is then
 * uploaded like any other. If the scanner can't run on this phone, plain camera and gallery buttons
 * are shown instead.
 */
export default function Scan() {
  const insets = useSafeAreaInsets();
  const { working, error: uploadError, upload, choosePhoto } = useReceiptUpload();
  const [scannerError, setScannerError] = useState<string | null>(null);
  const [opening, setOpening] = useState(true);
  const started = useRef(false);

  const scan = useCallback(async () => {
    setScannerError(null);
    setOpening(true);
    try {
      const res = await DocumentScanner.scanDocument({ maxNumDocuments: 1, croppedImageQuality: 90, responseType: ResponseType.ImageFilePath });
      const uri = res.status === ScanDocumentResponseStatus.Success ? res.scannedImages?.[0] : undefined;
      if (!uri) return close();
      const { width, height } = await imageSize(uri);
      await upload(uri, width, height);
    } catch (err) {
      setScannerError(errorMessage(err, "The scanner couldn't start on this phone."));
    } finally {
      setOpening(false);
    }
  }, [upload]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void scan();
  }, [scan]);

  async function takePhoto() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setScannerError("Camera access is turned off. Allow it in Settings, or choose a photo instead.");
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 1 });
    const asset = result.canceled ? null : result.assets[0];
    if (asset) await upload(asset.uri, asset.width, asset.height);
  }

  const busy = working;
  const failed = !busy && !opening && (scannerError || uploadError);

  return (
    <Backdrop>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24, gap: 24 }}>
        <Logo height={40} />
        {(busy || opening) && !failed ? (
          <View style={{ alignItems: "center", gap: 16 }}>
            <ActivityIndicator color={colors.gold} size="large" />
            <Text style={{ fontSize: 16, lineHeight: 24, color: colors.inkSecondary }}>{busy ? "Uploading your receipt…" : "Opening the scanner…"}</Text>
          </View>
        ) : (
          <Card style={{ width: "100%", maxWidth: 420, gap: 16 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Ionicons name="scan-outline" size={24} color={colors.gold} />
              <Text style={{ fontSize: 18, lineHeight: 26, fontWeight: "600" }}>Scan a receipt</Text>
            </View>
            {failed ? <ErrorText>{scannerError ?? uploadError ?? ""}</ErrorText> : null}
            <Text style={{ fontSize: 14, lineHeight: 20, color: colors.muted }}>Lay the receipt flat in good light. The scanner takes the photo by itself once it is steady and in focus.</Text>
            <Button label="Open scanner" icon="scan-outline" onPress={() => void scan()} />
            <Button label="Take a photo" icon="camera-outline" variant="ghost" onPress={() => void takePhoto()} />
            <Button label="Choose photo" icon="images-outline" variant="ghost" onPress={() => void choosePhoto()} />
            <Button label="Close" variant="quiet" onPress={close} />
          </Card>
        )}
      </View>
    </Backdrop>
  );
}
