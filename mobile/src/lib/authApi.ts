import type { AuthConfig, SignInResult, SignUpResult } from "../../../shared/types";
import { api } from "./api";

export const getAuthConfig = () => api<AuthConfig>("/auth/config");

export const signUp = (body: { email: string; password: string; name?: string }) =>
  api<SignUpResult>("/auth/signup", { method: "POST", body });

export const signInWithPassword = (body: { email: string; password: string }) =>
  api<SignInResult>("/auth/signin", { method: "POST", body });

export const signInMfa = (body: { challengeId: string; code: string }) =>
  api<SignInResult>("/auth/signin/mfa", { method: "POST", body });

export const confirmSignUp = (body: { email: string; code: string }) =>
  api<{ ok: true }>("/auth/signup/confirm", { method: "POST", body });

export const resendCode = (email: string) =>
  api<{ destination: string | null }>("/auth/signup/resend", { method: "POST", body: { email } });

export const forgotPassword = (email: string) =>
  api<{ ok: true }>("/auth/password/forgot", { method: "POST", body: { email } });

export const resetPassword = (body: { email: string; code: string; password: string }) =>
  api<{ ok: true }>("/auth/password/reset", { method: "POST", body });
