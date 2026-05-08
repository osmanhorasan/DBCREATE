import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useApi } from "@/lib/api";
import { useSettings } from "@/store/settings";
import { useTheme, type ThemeMode } from "@/store/theme";
import { useAuth } from "@/store/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sun, Moon, Monitor, CheckCircle2, AlertCircle, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const THEME_OPTIONS: { mode: ThemeMode; label: string; icon: typeof Sun }[] = [
  { mode: "light", label: "Acik", icon: Sun },
  { mode: "dark", label: "Koyu", icon: Moon },
  { mode: "system", label: "Sistem", icon: Monitor },
];

type PingResult =
  | { kind: "ok"; ok: boolean; db: string }
  | { kind: "err"; message: string };

export function SettingsPage() {
  const baseUrl = useSettings((s) => s.baseUrl);
  const apiKey = useSettings((s) => s.apiKey);
  const setBaseUrl = useSettings((s) => s.setBaseUrl);
  const setApiKey = useSettings((s) => s.setApiKey);
  const themeMode = useTheme((s) => s.mode);
  const setThemeMode = useTheme((s) => s.setMode);
  const user = useAuth((s) => s.user);
  const setSession = useAuth((s) => s.setSession);
  const api = useApi();
  const [pingResult, setPingResult] = useState<PingResult | null>(null);
  const [pinging, setPinging] = useState(false);
  const [currentPwd, setCurrentPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [pwdError, setPwdError] = useState<string | null>(null);

  const changePwdMut = useMutation({
    mutationFn: (input: { currentPassword: string; newPassword: string }) =>
      api.auth.changePassword(input),
    onSuccess: (data) => {
      setSession({ token: data.token, user: data.user, expiresAt: data.expiresAt });
      setCurrentPwd("");
      setNewPwd("");
      setConfirmPwd("");
      setPwdError(null);
      toast.success("Sifre guncellendi. Yeni token alindi.");
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : "Sifre degistirilemedi";
      setPwdError(msg);
      toast.error(msg);
    },
  });

  return (
    <div className="space-y-6 p-6">
      <h1 className="text-2xl font-semibold">Ayarlar</h1>

      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>API baglantisi</CardTitle>
          <CardDescription>
            Lokal API'nin URL'i ve x-api-key degeri. Bunlar tarayicida yerel olarak saklanir.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Base URL</Label>
            <Input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>API Key</Label>
            <Input value={apiKey} onChange={(e) => setApiKey(e.target.value)} />
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Button
              variant="outline"
              disabled={pinging}
              onClick={async () => {
                setPinging(true);
                setPingResult(null);
                try {
                  const h = await api.health();
                  const result: PingResult = {
                    kind: "ok",
                    ok: h.ok,
                    db: h.db,
                  };
                  setPingResult(result);
                  toast.success(`Baglanti OK (db: ${h.db})`);
                } catch (err) {
                  const msg = err instanceof Error ? err.message : "Hata";
                  setPingResult({ kind: "err", message: msg });
                  toast.error(`Baglanti hatasi: ${msg}`);
                } finally {
                  setPinging(false);
                }
              }}
            >
              {pinging ? "Kontrol ediliyor..." : "Baglantiyi test et"}
            </Button>
            {pingResult?.kind === "ok" && (
              <span className="flex items-center gap-2 text-sm text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                {pingResult.ok ? "ok" : "down"} / db: {pingResult.db}
              </span>
            )}
            {pingResult?.kind === "err" && (
              <span className="flex items-center gap-2 text-sm text-destructive">
                <AlertCircle className="h-4 w-4" />
                {pingResult.message}
              </span>
            )}
          </div>
        </CardContent>
      </Card>

      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>Gorunum</CardTitle>
          <CardDescription>Acik / koyu / sistem temasi arasinda gec.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-2">
            {THEME_OPTIONS.map(({ mode, label, icon: Icon }) => {
              const active = themeMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setThemeMode(mode)}
                  className={cn(
                    "flex flex-col items-center gap-2 rounded-md border p-4 text-sm transition-colors",
                    active
                      ? "border-primary bg-accent text-accent-foreground"
                      : "hover:bg-accent hover:text-accent-foreground",
                  )}
                >
                  <Icon className="h-5 w-5" />
                  {label}
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {user && (
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle>Hesap</CardTitle>
            <CardDescription>
              Oturum: <span className="font-mono">{user.email}</span>. Sifreni degistirebilir,
              tum eski tokenlari iptal edebilirsin.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setPwdError(null);
                if (newPwd.length < 8) {
                  setPwdError("Yeni sifre en az 8 karakter olmali.");
                  return;
                }
                if (newPwd !== confirmPwd) {
                  setPwdError("Yeni sifreler eslesmiyor.");
                  return;
                }
                if (newPwd === currentPwd) {
                  setPwdError("Yeni sifre mevcut sifre ile ayni olamaz.");
                  return;
                }
                changePwdMut.mutate({ currentPassword: currentPwd, newPassword: newPwd });
              }}
              className="space-y-3"
            >
              <div className="space-y-2">
                <Label>Mevcut sifre</Label>
                <Input
                  type="password"
                  autoComplete="current-password"
                  value={currentPwd}
                  onChange={(e) => setCurrentPwd(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Yeni sifre</Label>
                  <Input
                    type="password"
                    autoComplete="new-password"
                    value={newPwd}
                    onChange={(e) => setNewPwd(e.target.value)}
                    placeholder="En az 8 karakter"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Yeni sifre (tekrar)</Label>
                  <Input
                    type="password"
                    autoComplete="new-password"
                    value={confirmPwd}
                    onChange={(e) => setConfirmPwd(e.target.value)}
                  />
                </div>
              </div>
              {pwdError && (
                <div className="rounded-md border border-destructive bg-destructive/10 p-2 text-sm text-destructive">
                  {pwdError}
                </div>
              )}
              <div className="flex justify-end">
                <Button
                  type="submit"
                  disabled={
                    changePwdMut.isPending ||
                    currentPwd.length === 0 ||
                    newPwd.length < 8 ||
                    confirmPwd.length === 0
                  }
                >
                  <KeyRound className="h-4 w-4" />
                  {changePwdMut.isPending ? "Kaydediliyor..." : "Sifreyi degistir"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
