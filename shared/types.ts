// Types shared by the frontend (src/) and the backend (backend/).
// Money is always integer minor units (cents) to avoid floating-point errors.

export type ReceiptStatus = "PENDING" | "PROCESSING" | "PROCESSED" | "FAILED";

/** Cognito identity provider names, as passed to /auth/login?provider=... */
export const IDENTITY_PROVIDERS = ["Google", "SignInWithApple", "Microsoft"] as const;
export type IdentityProvider = (typeof IDENTITY_PROVIDERS)[number];

export interface User {
  id: string;
  email: string | null;
  name: string | null;
}

export interface Category {
  id: string;
  name: string;
  color: string;
  /** Monthly budget limit in cents, or null when no budget is set. */
  monthlyLimitCents: number | null;
}

export interface ReceiptItem {
  id: string;
  description: string;
  quantity: number | null;
  amountCents: number;
}

export interface ReceiptSummary {
  id: string;
  status: ReceiptStatus;
  merchant: string | null;
  purchaseDate: string | null; // YYYY-MM-DD
  totalCents: number | null;
  currency: string;
  categoryId: string | null;
  createdAt: string; // ISO timestamp
}

export interface Receipt extends ReceiptSummary {
  taxCents: number | null;
  notes: string | null;
  error: string | null;
  items: ReceiptItem[];
  /** Short-lived signed URL for viewing the image. */
  imageUrl: string | null;
}

export interface ReceiptUpdate {
  merchant?: string | null;
  purchaseDate?: string | null;
  totalCents?: number | null;
  taxCents?: number | null;
  currency?: string;
  categoryId?: string | null;
  notes?: string | null;
  items?: Array<Omit<ReceiptItem, "id">>;
}

export interface UploadTicket {
  receiptId: string;
  /** Presigned POST: send a multipart form with `fields`, then the file as `file`. */
  url: string;
  fields: Record<string, string>;
  maxBytes: number;
}

export interface CategorySpend {
  categoryId: string | null;
  name: string;
  color: string;
  spentCents: number;
  monthlyLimitCents: number | null;
}

export interface MonthSummary {
  month: string; // YYYY-MM
  totalSpentCents: number;
  categories: CategorySpend[];
}

export interface ApiError {
  error: string;
  message: string;
}

/** What the sign-in and sign-up pages need to know about this deployment (GET /auth/config). */
export interface AuthConfig {
  /** Social providers that are set up, e.g. ["Google"]. */
  providers: IdentityProvider[];
  /**
   * Public Cloudflare Turnstile site key. Null means Turnstile is not set up, in which case
   * email sign-up is turned off (the API refuses it) and only existing accounts can sign in.
   */
  turnstileSiteKey: string | null;
}

/** Result of a sign-in step: either signed in, or another step is needed. */
export type SignInResult =
  /** `token` is present only for the Android app (header `x-client: app`), which sends it as a bearer token. */
  | { status: "signed_in"; token?: string }
  /** The account has an authenticator app set up; send the 6-digit code to /auth/signin/mfa. */
  | { status: "mfa"; challengeId: string }
  /** The email was never verified; a new code has just been sent. */
  | { status: "verify"; email: string; destination: string | null };

export interface SignUpResult {
  email: string;
  /** Masked address the code was sent to, e.g. "a***@e***.com". */
  destination: string | null;
}

export const ALLOWED_UPLOAD_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type UploadContentType = (typeof ALLOWED_UPLOAD_TYPES)[number];
/** Anthropic's per-image limit is 5 MB; the browser shrinks images well below this. */
export const MAX_UPLOAD_BYTES = 3_500_000;
