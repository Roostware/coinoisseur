"use client";

import { useRouter } from "next/navigation";
import { useCallback, useRef, useState, useSyncExternalStore, type DragEvent } from "react";
import type { UploadTicket } from "../../shared/types";
import { api, ApiRequestError } from "@/lib/api";
import { prepareReceiptImage } from "@/lib/image";
import { CameraIcon, UploadIcon } from "@/components/landing/Icons";
import { cameraSupported, ReceiptScanner } from "@/components/ReceiptScanner";

/**
 * Scan flow: shrink the photo in the browser -> ask the API for a presigned upload ->
 * POST the image straight to S3 -> open the receipt page, which shows processing status.
 */
export function useReceiptUpload() {
  const router = useRouter();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const upload = useCallback(
    async (file: File) => {
      setWorking(true);
      setError(null);
      try {
        const image = await prepareReceiptImage(file);
        const ticket = await api<UploadTicket>("/api/receipts/uploads", {
          method: "POST",
          body: { contentType: "image/jpeg", size: image.size },
        });
        const form = new FormData();
        for (const [k, v] of Object.entries(ticket.fields)) form.append(k, v);
        form.append("file", image, "receipt.jpg"); // must be the last field
        const res = await fetch(ticket.url, { method: "POST", body: form });
        if (!res.ok) throw new Error(`Upload failed (${res.status})`);
        router.push(`/receipts/view/?id=${ticket.receiptId}`);
      } catch (err) {
        setError(err instanceof ApiRequestError || err instanceof Error ? err.message : "Upload failed.");
        setWorking(false);
      }
    },
    [router],
  );

  return { working, error, clearError: () => setError(null), upload };
}

/** A hidden file input plus an `open()` that clears the previous selection so the same photo can be re-picked. */
function useFilePicker(onFile: (file: File) => void) {
  const ref = useRef<HTMLInputElement>(null);
  const input = (
    <input
      ref={ref}
      type="file"
      accept="image/*"
      className="hidden"
      tabIndex={-1}
      aria-hidden="true"
      onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file) onFile(file);
      }}
    />
  );
  return { input, open: () => ref.current?.click() };
}

const noSubscribe = () => () => undefined;

/**
 * Opens the live camera scanner, or the photo picker where the browser has no camera access
 * (an insecure page, an old browser). Render `ui` once; call `scan()` from a click.
 */
function useScanLauncher(onFile: (file: File) => void) {
  const picker = useFilePicker(onFile);
  const [scanning, setScanning] = useState(false);
  // false while rendering on the server and during hydration, then the real answer.
  const camera = useSyncExternalStore(noSubscribe, cameraSupported, () => false);
  const ui = (
    <>
      {picker.input}
      {scanning && (
        <ReceiptScanner
          onClose={() => setScanning(false)}
          onCapture={(file) => {
            setScanning(false);
            onFile(file);
          }}
          onChoosePhoto={() => {
            setScanning(false);
            picker.open();
          }}
        />
      )}
    </>
  );
  return { ui, camera, scan: () => (cameraSupported() ? setScanning(true) : picker.open()), choosePhoto: picker.open };
}

/** Primary gold button that opens the camera scanner (or the photo picker if there is no camera access). */
export function ScanButton({
  onUpload,
  working,
  className = "",
  children,
  ...rest
}: {
  onUpload: (file: File) => void;
  working: boolean;
  className?: string;
  children?: React.ReactNode;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "type">) {
  const launcher = useScanLauncher(onUpload);
  return (
    <>
      {launcher.ui}
      <button
        type="button"
        disabled={working}
        onClick={launcher.scan}
        className={`mg-btn mg-btn-primary disabled:opacity-60 ${className}`}
        {...rest}
      >
        {children ?? (
          <>
            <CameraIcon size={18} />
            {working ? "Uploading…" : "Scan receipt"}
          </>
        )}
      </button>
    </>
  );
}

/** Drop zone card: drag a photo onto it, scan with the camera, or choose a photo. */
export function UploadZone({ compact = false }: { compact?: boolean }) {
  const { working, error, upload } = useReceiptUpload();
  const [over, setOver] = useState(false);
  const launcher = useScanLauncher((f) => void upload(f));

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setOver(false);
    const file = Array.from(e.dataTransfer.files).find((f) => f.type.startsWith("image/"));
    if (file) void upload(file);
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      className={`rounded-mg-md border border-dashed text-center transition-colors ${
        over ? "border-mg-ring bg-mg-wash" : "border-mg-control bg-mg-bg/40"
      } ${compact ? "px-4 py-5" : "px-6 py-8"}`}
    >
      {launcher.ui}
      <span className="mx-auto grid size-9 place-items-center rounded-mg-sm border border-mg-gold/25 bg-mg-wash text-mg-gold">
        <UploadIcon size={18} />
      </span>
      <p className="mt-3 text-sm font-medium leading-5 text-mg-ink">Scan a receipt</p>
      <p className="mx-auto mt-1 max-w-[260px] text-[13px] leading-[18px] text-mg-muted">
        {over
          ? "Drop the photo to upload it."
          : launcher.camera
            ? "Point your camera at a receipt and it snaps automatically, or drop a photo here."
            : "Drop a photo here, or choose one. We read the details for you."}
      </p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          disabled={working}
          onClick={launcher.scan}
          className="mg-btn mg-btn-primary disabled:opacity-60"
        >
          <CameraIcon size={18} />
          {working ? "Uploading…" : launcher.camera ? "Scan with camera" : "Choose photo"}
        </button>
        {launcher.camera && !working && (
          <button type="button" onClick={launcher.choosePhoto} className="mg-btn mg-btn-ghost">
            <UploadIcon size={18} />
            Choose photo
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-3 text-[13px] leading-[18px] text-mg-ink-2">
          <span className="mr-2 inline-block size-2 rounded-full bg-mg-danger align-baseline" aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  );
}
