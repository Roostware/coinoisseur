import * as Crypto from "expo-crypto";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { api } from "./api";
import { API_ORIGIN, APP_REDIRECT } from "./config";

const toBase64Url = (base64: string) => base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const toHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

/**
 * Google sign-in through the same Cognito login the website uses, in a Chrome Custom Tab.
 * PKCE ties the one-time code the backend hands back to this app instance, so another app that
 * intercepts the `coinoisseur://` redirect cannot use it. Resolves to a session token, or null if
 * the person closed the browser.
 */
export async function signInWithGoogle(): Promise<string | null> {
  const verifier = toHex(Crypto.getRandomBytes(48));
  const challenge = toBase64Url(
    await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, {
      encoding: Crypto.CryptoEncoding.BASE64,
    }),
  );
  const url = `${API_ORIGIN}/auth/login?provider=Google&app_challenge=${challenge}`;
  const result = await WebBrowser.openAuthSessionAsync(url, APP_REDIRECT);
  if (result.type !== "success") return null;

  const params = Linking.parse(result.url).queryParams ?? {};
  if (typeof params.error === "string") throw new Error("Google sign-in didn't complete. Please try again.");
  if (typeof params.code !== "string") throw new Error("Google sign-in didn't complete. Please try again.");
  const { token } = await api<{ token: string }>("/auth/app/token", {
    method: "POST",
    body: { code: params.code, codeVerifier: verifier },
  });
  return token;
}
