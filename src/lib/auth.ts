import useSWR from "swr";
import type { AuthConfig, SignInResult, SignUpResult } from "../../shared/types";
import { api } from "./api";

/** Calls for the email and password pages. Errors are ApiRequestError with a message fit to show. */

export const getAuthConfig = () => api<AuthConfig>("/auth/config");

/** Which sign-in options this deployment offers. */
export function useAuthConfig() {
  const { data, error } = useSWR<AuthConfig>("/auth/config", getAuthConfig, {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  });
  return { config: data ?? null, failed: !!error };
}

export const signUp = (body: { email: string; password: string; name?: string; turnstileToken: string }) =>
  api<SignUpResult>("/auth/signup", { method: "POST", body });

export const confirmSignUp = (body: { email: string; code: string }) =>
  api<{ ok: true }>("/auth/signup/confirm", { method: "POST", body });

export const resendCode = (email: string) =>
  api<{ destination: string | null }>("/auth/signup/resend", { method: "POST", body: { email } });

export const signIn = (body: { email: string; password: string }) =>
  api<SignInResult>("/auth/signin", { method: "POST", body });

export const signInMfa = (body: { challengeId: string; code: string }) =>
  api<SignInResult>("/auth/signin/mfa", { method: "POST", body });

export const forgotPassword = (email: string) =>
  api<{ ok: true }>("/auth/password/forgot", { method: "POST", body: { email } });

export const resetPassword = (body: { email: string; code: string; password: string }) =>
  api<{ ok: true }>("/auth/password/reset", { method: "POST", body });

/**
 * Credentials carried from the sign-up page to the verification page so the person is signed in
 * as soon as the code is confirmed. Held only in this module's memory (never in storage or the
 * URL), so a reload forgets it and they simply sign in.
 */
let pending: { email: string; password: string } | null = null;
export const rememberCredentials = (email: string, password: string) => {
  pending = { email, password };
};
export const takeCredentials = (email: string) => {
  const found = pending && pending.email === email ? pending : null;
  pending = null;
  return found;
};
