/**
 * The backend sends people back from Google sign-in to `coinoisseur://auth?code=...`. That URL is for
 * the sign-in code (`lib/google.ts` reads it from the browser result), not a screen, so without this
 * Expo Router tries to open an `/auth` route and shows its "not found" page. Send it to the root
 * instead, which resolves to the dashboard or the sign-in screen depending on the session.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  if (/^(?:[a-z][a-z0-9+.-]*:\/\/)?\/?auth(?:[/?#]|$)/i.test(path)) return "/";
  return path;
}
