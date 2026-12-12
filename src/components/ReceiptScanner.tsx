"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CloseIcon, UploadIcon } from "@/components/landing/Icons";
import {
  ANALYSIS_WIDTH,
  detectReceipt,
  motion,
  ShotGate,
  sharpness,
  StabilityTracker,
  toGray,
  type Box,
} from "@/lib/receiptDetect";

/** How often a frame is checked for a receipt. */
const ANALYSIS_INTERVAL_MS = 125;
/** Width of the copy used to judge focus. */
const SHARPNESS_WIDTH = 320;
/** If the receipt is steady but never scores as sharp (e.g. very plain print), shoot anyway after this long. */
const SOFT_CAPTURE_AFTER_MS = 6000;
/** After this long without finding a receipt, suggest what to try. */
const TIP_AFTER_MS = 8000;

type Phase = "starting" | "scanning" | "error";

/** True when this browser can open a camera (it needs a secure context: https or localhost). */
export function cameraSupported(): boolean {
  return typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
}

function cameraErrorMessage(err: unknown): string {
  const name = (err as { name?: string } | null)?.name;
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Camera access is blocked. Allow it in your browser's site settings, or choose a photo instead.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No camera was found on this device.";
  if (name === "NotReadableError") return "The camera is being used by another app. Close it and try again.";
  return "Couldn't start the camera.";
}

/**
 * Full-screen camera for scanning a receipt. It looks for the receipt in the live picture and takes
 * the photo by itself once the receipt is in view, still and in focus. The shutter button always
 * works, and the auto-capture can be switched off, so it is never required.
 */
export function ReceiptScanner({
  onCapture,
  onClose,
  onChoosePhoto,
}: {
  onCapture: (file: File) => void;
  onClose: () => void;
  /** Close the scanner and open the photo picker instead. */
  onChoosePhoto: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackerRef = useRef(new StabilityTracker());
  const analysisCanvas = useRef<HTMLCanvasElement | null>(null);
  const sharpCanvas = useRef<HTMLCanvasElement | null>(null);
  const captured = useRef(false);
  const startedAt = useRef(0);
  const readySince = useRef<number | null>(null);
  const gateRef = useRef(new ShotGate(3));
  const prevGray = useRef<Uint8Array | null>(null);
  const callbacks = useRef({ onCapture, onClose });
  useEffect(() => {
    callbacks.current = { onCapture, onClose };
  });

  const [phase, setPhase] = useState<Phase>("starting");
  const [error, setError] = useState<string | null>(null);
  const [auto, setAuto] = useState(true);
  const [box, setBox] = useState<Box | null>(null);
  const [progress, setProgress] = useState(0);
  const [focusing, setFocusing] = useState(false);
  const [tip, setTip] = useState(false);
  const [flash, setFlash] = useState(false);
  const [videoSize, setVideoSize] = useState({ w: 1280, h: 720 });

  // Open the dialog and the camera; undo both on the way out.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    let cancelled = false;
    void (async () => {
      try {
        // Ask only for resolution, never an aspect ratio: browsers meet a requested shape by
        // cropping the sensor, which shows up as the camera zooming in.
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        // Keep the camera focusing as the receipt moves, where the browser allows it.
        try {
          await stream
            .getVideoTracks()[0]
            ?.applyConstraints({ advanced: [{ focusMode: "continuous" }] } as unknown as MediaTrackConstraints);
        } catch {
          /* not supported on this camera */
        }
        if (cancelled) return;
        setVideoSize({ w: video.videoWidth || 1280, h: video.videoHeight || 720 });
        startedAt.current = Date.now();
        setPhase("scanning");
      } catch (err) {
        if (!cancelled) {
          setError(cameraErrorMessage(err));
          setPhase("error");
        }
      }
    })();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      if (dialog?.open) dialog.close();
    };
  }, []);

  const capture = useCallback(async () => {
    const video = videoRef.current;
    if (captured.current || !video || !video.videoWidth) return;
    captured.current = true;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d")?.drawImage(video, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
    if (!blob) {
      captured.current = false;
      setError("Couldn't take the photo. Please try again.");
      setPhase("error");
      return;
    }
    setFlash(true);
    navigator.vibrate?.(40);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    callbacks.current.onCapture(new File([blob], "receipt.jpg", { type: "image/jpeg" }));
  }, []);

  // Watch the live picture for a receipt, and shoot once it is steady and in focus.
  useEffect(() => {
    if (phase !== "scanning") return;
    const tracker = trackerRef.current;
    tracker.reset();
    gateRef.current.reset();
    prevGray.current = null;
    readySince.current = null;
    if (!auto) {
      return;
    }
    const timer = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || captured.current || video.readyState < 2 || !video.videoWidth) return;

      const aw = ANALYSIS_WIDTH;
      const ah = Math.max(1, Math.round((aw * video.videoHeight) / video.videoWidth));
      const canvas = (analysisCanvas.current ??= document.createElement("canvas"));
      canvas.width = aw;
      canvas.height = ah;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, aw, ah);
      const detection = detectReceipt(ctx.getImageData(0, 0, aw, ah).data, aw, ah);

      tracker.push(detection);
      setBox(detection?.box ?? null);
      setProgress(tracker.progress);
      setTip(!detection && Date.now() - startedAt.current > TIP_AFTER_MS);

      if (!detection) {
        readySince.current = null;
        prevGray.current = null;
        gateRef.current.reset();
        setFocusing(false);
        return;
      }

      // Compare consecutive frames inside the receipt: the box can hold still while the picture
      // is still shaking or the lens is still focusing, so also measure real movement and focus.
      const sw = SHARPNESS_WIDTH;
      const sh = Math.max(1, Math.round((sw * video.videoHeight) / video.videoWidth));
      const sc = (sharpCanvas.current ??= document.createElement("canvas"));
      sc.width = sw;
      sc.height = sh;
      const sctx = sc.getContext("2d", { willReadFrequently: true });
      if (!sctx) return;
      sctx.drawImage(video, 0, 0, sw, sh);
      const gray = toGray(sctx.getImageData(0, 0, sw, sh).data, sw, sh);
      const prev = prevGray.current;
      prevGray.current = gray;
      const moved = prev && prev.length === gray.length ? motion(prev, gray, sw, sh, detection.box) : Infinity;
      const gate = gateRef.current;
      const settled = gate.push(moved, sharpness(gray, sw, sh, detection.box));

      if (!tracker.ready) {
        readySince.current = null;
        setFocusing(false);
        return;
      }
      readySince.current ??= Date.now();
      // Never shoot while moving. If it is steady but the focus never settles (very plain print),
      // shoot after a while rather than wait forever.
      const gaveUp = Date.now() - readySince.current > SOFT_CAPTURE_AFTER_MS && gate.still(moved);
      if (settled || gaveUp) {
        window.clearInterval(timer);
        void capture();
      } else {
        setFocusing(true);
      }
    }, ANALYSIS_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [phase, auto, capture]);

  // The overlay and status only mean something while auto-capture is on.
  const showBox = auto && phase === "scanning" ? box : null;
  const status =
    phase === "starting"
      ? "Starting the camera…"
      : !auto
        ? "Frame the receipt, then tap the shutter."
        : focusing
          ? "Hold steady, focusing…"
          : box && progress > 0
            ? "Hold steady…"
            : tip
              ? "Can't find it? Lay the receipt flat on a darker surface with good light, or tap the shutter."
              : "Point the camera at your receipt.";

  return (
    <dialog
      ref={dialogRef}
      aria-label="Scan a receipt"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-dvw max-w-none overflow-hidden border-0 bg-black p-0 text-white backdrop:bg-black"
    >
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        aria-hidden="true"
        className="absolute inset-0 size-full object-contain"
      />

      {showBox && (
        <svg
          viewBox={`0 0 ${videoSize.w} ${videoSize.h}`}
          preserveAspectRatio="xMidYMid meet"
          className="pointer-events-none absolute inset-0 size-full text-mg-gold"
          aria-hidden="true"
        >
          <rect
            x={showBox.x * videoSize.w}
            y={showBox.y * videoSize.h}
            width={showBox.w * videoSize.w}
            height={showBox.h * videoSize.h}
            rx={videoSize.w * 0.012}
            fill="currentColor"
            fillOpacity={0.06 + progress * 0.12}
            stroke="currentColor"
            strokeWidth={2 + progress * 3}
            strokeOpacity={0.55 + progress * 0.45}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}

      {flash && <div className="absolute inset-0 bg-white" aria-hidden="true" />}

      {phase === "error" && (
        <div className="absolute inset-0 grid place-items-center bg-black/85 p-6">
          <div className="max-w-sm text-center">
            <p role="alert" className="text-[15px] leading-6">
              {error}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button type="button" onClick={onChoosePhoto} className="mg-btn mg-btn-primary">
                <UploadIcon size={18} />
                Choose a photo
              </button>
              <button type="button" onClick={onClose} className="mg-btn mg-btn-ghost">
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-3 bg-gradient-to-b from-black/70 to-transparent p-4">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close scanner"
          className="mg-focus grid size-11 place-items-center rounded-full bg-black/40 text-white"
        >
          <CloseIcon size={20} />
        </button>
        {phase !== "error" && (
          <button
            type="button"
            role="switch"
            aria-checked={auto}
            onClick={() => setAuto((a) => !a)}
            className="mg-focus flex min-h-11 items-center gap-2 rounded-full bg-black/40 px-4 text-[13px] font-medium"
          >
            <span
              aria-hidden="true"
              className={`size-2.5 rounded-full ${auto ? "bg-mg-gold" : "border border-white/60"}`}
            />
            Auto-capture {auto ? "on" : "off"}
          </button>
        )}
      </div>

      {phase !== "error" && (
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-10">
          <p role="status" aria-live="polite" className="mx-auto min-h-5 max-w-sm text-center text-[14px] leading-5">
            {status}
          </p>
          <div
            className="mx-auto mt-2 h-1 w-40 overflow-hidden rounded-full bg-white/25"
            aria-hidden="true"
            style={{ visibility: auto && phase === "scanning" ? "visible" : "hidden" }}
          >
            <div className="h-full bg-mg-gold transition-[width] duration-100" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
          <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center">
            <button
              type="button"
              onClick={onChoosePhoto}
              className="mg-focus flex min-h-11 items-center gap-2 justify-self-start rounded-full bg-black/40 px-4 text-[13px] font-medium"
            >
              <UploadIcon size={16} />
              Choose photo
            </button>
            <button
              type="button"
              onClick={() => void capture()}
              disabled={phase !== "scanning"}
              aria-label="Take photo"
              className="mg-focus grid size-[72px] place-items-center rounded-full border-4 border-white disabled:opacity-40"
            >
              <span className="size-[56px] rounded-full bg-white" aria-hidden="true" />
            </button>
            <span />
          </div>
        </div>
      )}
    </dialog>
  );
}
