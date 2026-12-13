/** Origin of the deployed stack (CloudFront domain). Baked in at build time from .env. */
export const API_ORIGIN = (process.env.EXPO_PUBLIC_API_ORIGIN ?? "").replace(/\/+$/, "");

/** URL scheme the backend sends people back to after Google sign-in (see app.json `scheme`). */
export const APP_REDIRECT = "coinoisseur://auth";
