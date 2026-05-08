import { Client } from "@dbcreate/client";
import { useMemo } from "react";
import { useSettings } from "@/store/settings";
import { useAuth } from "@/store/auth";

export function useApi(): Client {
  const baseUrl = useSettings((s) => s.baseUrl);
  const apiKey = useSettings((s) => s.apiKey);
  const token = useAuth((s) => s.token);

  return useMemo(() => {
    const client = new Client({ baseUrl, apiKey });
    if (token) client.setToken(token);
    return client;
  }, [baseUrl, apiKey, token]);
}
