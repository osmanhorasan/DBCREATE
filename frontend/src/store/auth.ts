import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AuthUser } from "@dbcreate/client";

type AuthState = {
  token: string | null;
  user: AuthUser | null;
  expiresAt: string | null;
  setSession: (s: { token: string; user: AuthUser; expiresAt: string }) => void;
  clear: () => void;
};

export const useAuth = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      expiresAt: null,
      setSession: (s) => set({ token: s.token, user: s.user, expiresAt: s.expiresAt }),
      clear: () => set({ token: null, user: null, expiresAt: null }),
    }),
    { name: "dbcreate.auth" },
  ),
);
