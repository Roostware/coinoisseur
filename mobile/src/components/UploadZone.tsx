import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { View } from "react-native";
import { Button, ErrorText, Text } from "@/components/ui";
import { useReceiptUpload } from "@/lib/useUpload";
import { colors, radius } from "@/theme";

/** The web's drop-zone card: scan with the camera, or choose a photo. */
export function UploadZone({ compact = false }: { compact?: boolean }) {
  const { working, error, choosePhoto } = useReceiptUpload();
  return (
    <View style={{ borderRadius: radius.md, borderWidth: 1, borderStyle: "dashed", borderColor: colors.control, backgroundColor: "rgba(29,32,39,0.4)", alignItems: "center", paddingHorizontal: 16, paddingVertical: compact ? 20 : 28 }}>
      <View style={{ width: 36, height: 36, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.goldFaint, backgroundColor: colors.goldWash, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name="cloud-upload-outline" size={18} color={colors.gold} />
      </View>
      <Text style={{ marginTop: 12, fontSize: 14, lineHeight: 20, fontWeight: "500" }}>Scan a receipt</Text>
      <Text style={{ marginTop: 4, maxWidth: 260, textAlign: "center", fontSize: 13, lineHeight: 18, color: colors.muted }}>
        Point your camera at a receipt and it snaps automatically, or choose a photo from your gallery.
      </Text>
      <View style={{ marginTop: 16, flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
        <Button label="Scan with camera" icon="camera-outline" onPress={() => router.push("/scan")} disabled={working} />
        <Button label={working ? "Uploading…" : "Choose photo"} icon="images-outline" variant="ghost" onPress={() => void choosePhoto()} busy={working} />
      </View>
      {error && (
        <View style={{ marginTop: 12 }}>
          <ErrorText>{error}</ErrorText>
        </View>
      )}
    </View>
  );
}
