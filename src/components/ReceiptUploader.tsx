"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { UploadTicket } from "../../shared/types";
import { api, ApiRequestError } from "@/lib/api";
import { prepareReceiptImage } from "@/lib/image";

/**
 * Scan flow: shrink the photo in the browser -> ask the API for a presigned upload ->
 * POST the image straight to S3 -> open the receipt page, which shows processing status.
 */
export function ReceiptUploader() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<"idle" | "working">("idle");
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setStatus("working");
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
      setStatus("idle");
    } finally {
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-6 text-center dark:border-zinc-700 dark:bg-zinc-900">
      <p className="font-medium">Scan a receipt</p>
      <p className="mt-1 text-sm text-zinc-500">Take a photo or choose one. We&apos;ll read the details for you.</p>
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void upload(file);
        }}
      />
      <button
        type="button"
        disabled={status === "working"}
        onClick={() => input.current?.click()}
        className="mt-4 rounded-full bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
      >
        {status === "working" ? "Uploading…" : "Choose photo"}
      </button>
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
    </div>
  );
}
