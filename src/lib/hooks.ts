"use client";

import useSWR from "swr";
import type { User } from "../../shared/types";
import { ApiRequestError, fetcher } from "./api";

/** The signed-in user; `user` is null when signed out. */
export function useMe() {
  const { data, error, isLoading } = useSWR<{ user: User }, ApiRequestError>("/auth/me", fetcher, {
    shouldRetryOnError: false,
    revalidateOnFocus: false,
  });
  const signedOut = error?.status === 401;
  return {
    user: data?.user ?? null,
    isLoading,
    signedOut,
    error: signedOut ? undefined : error,
  };
}
