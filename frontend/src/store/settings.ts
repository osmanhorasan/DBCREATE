import { create } from "zustand";
import { persist } from "zustand/middleware";

type SettingsState = {
  baseUrl: string;
  apiKey: string;
  setBaseUrl: (v: string) => void;
  setApiKey: (v: string) => void;
};

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      baseUrl: "http://127.0.0.1:3000",
      apiKey: "nocode-api-key-2026",
      setBaseUrl: (v) => set({ baseUrl: v }),
      setApiKey: (v) => set({ apiKey: v }),
    }),
    { name: "dbcreate.settings" },
  ),
);
