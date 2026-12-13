import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { User } from "../../../shared/types";
import { api, clearToken, loadToken, saveToken, setSessionExpiredHandler, ApiRequestError } from "./api";

type State =
  | { status: "loading" }
  | { status: "signedOut" }
  /** Signed in before, but the server couldn't be reached to confirm it. */
  | { status: "offline"; message: string }
  | { status: "signedIn"; user: User };

interface Session {
  state: State;
  /** Store a freshly issued session token and load the account it belongs to. */
  signIn: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
  retry: () => void;
}

const Ctx = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: "loading" });

  const restore = useCallback(async () => {
    const token = await loadToken();
    if (!token) return setState({ status: "signedOut" });
    try {
      const { user } = await api<{ user: User }>("/auth/me");
      setState({ status: "signedIn", user });
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 401) {
        await clearToken();
        setState({ status: "signedOut" });
      } else {
        setState({ status: "offline", message: err instanceof Error ? err.message : "Can't reach the server." });
      }
    }
  }, []);

  useEffect(() => {
    // restore() only sets state after awaiting storage / the network, never synchronously.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void restore();
  }, [restore]);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      void clearToken();
      setState({ status: "signedOut" });
    });
    return () => setSessionExpiredHandler(null);
  }, []);

  const value = useMemo<Session>(
    () => ({
      state,
      async signIn(token) {
        // Verify the token before keeping it, so a bad one never leaves the app half signed in.
        const { user } = await api<{ user: User }>("/auth/me", { token });
        await saveToken(token);
        setState({ status: "signedIn", user });
      },
      async signOut() {
        // Ends the server-side session; if that fails the token is dropped here regardless.
        await api("/auth/logout", { method: "POST" }).catch(() => undefined);
        await clearToken();
        setState({ status: "signedOut" });
      },
      retry: () => {
        setState({ status: "loading" });
        void restore();
      },
    }),
    [state, restore],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): Session {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useSession must be used inside SessionProvider");
  return ctx;
}

/** The signed-in user. Only call from screens inside the protected group. */
export function useUser(): User {
  const { state } = useSession();
  if (state.status !== "signedIn") throw new Error("No signed-in user");
  return state.user;
}
