import { useState, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { useApi } from "@/lib/api";
import { useSettings } from "@/store/settings";
import { useTheme, type ThemeMode } from "@/store/theme";
import { useLocale, SUPPORTED_LOCALES, type Locale } from "@/store/locale";
import { useAuth } from "@/store/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sun,
  Moon,
  Monitor,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  Languages,
  BookOpen,
  Download,
  ExternalLink,
  Copy,
  FileJson,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n/useT";
import { LOCALE_LABEL, type MessageKey } from "@/i18n/messages";
import { ApiKeysCard } from "@/components/ApiKeysCard";

const THEME_OPTIONS: { mode: ThemeMode; labelKey: MessageKey; icon: typeof Sun }[] = [
  { mode: "light", labelKey: "settings.appearance.light", icon: Sun },
  { mode: "dark", labelKey: "settings.appearance.dark", icon: Moon },
  { mode: "system", labelKey: "settings.appearance.system", icon: Monitor },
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
  const locale = useLocale((s) => s.locale);
  const setLocale = useLocale((s) => s.setLocale);
  const t = useT();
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
      toast.success(t("settings.account.success"));
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : t("settings.account.error");
      setPwdError(msg);
      toast.error(msg);
    },
  });

  return (
    <div className="space-y-6 p-6">
      <h1 className="text-2xl font-semibold">{t("settings.title")}</h1>

      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>{t("settings.api.title")}</CardTitle>
          <CardDescription>{t("settings.api.description")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>{t("settings.api.baseUrl")}</Label>
            <Input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>{t("settings.api.apiKey")}</Label>
            <Input value={apiKey} onChange={(e) => setApiKey(e.target.value)} />
            <p className="text-xs text-muted-foreground">{t("settings.api.mustMatchEnv")}</p>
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
                  toast.success(t("settings.api.successToast", { db: h.db }));
                } catch (err) {
                  const msg = err instanceof Error ? err.message : "Error";
                  setPingResult({ kind: "err", message: msg });
                  toast.error(t("settings.api.errorToast", { message: msg }));
                } finally {
                  setPinging(false);
                }
              }}
            >
              {pinging ? t("settings.api.testing") : t("settings.api.test")}
            </Button>
            {pingResult?.kind === "ok" && (
              <span className="flex items-center gap-2 text-sm text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                {pingResult.ok ? t("settings.api.statusOk") : t("settings.api.statusDown")} / db: {pingResult.db}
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
          <CardTitle>{t("settings.appearance.title")}</CardTitle>
          <CardDescription>{t("settings.appearance.description")}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-2">
            {THEME_OPTIONS.map(({ mode, labelKey, icon: Icon }) => {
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
                  {t(labelKey)}
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Languages className="h-4 w-4" />
            {t("settings.language.title")}
          </CardTitle>
          <CardDescription>{t("settings.language.description")}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-2">
            {SUPPORTED_LOCALES.map((code) => {
              const active = locale === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLocale(code as Locale)}
                  className={cn(
                    "flex items-center justify-between rounded-md border p-3 text-sm transition-colors",
                    active
                      ? "border-primary bg-accent text-accent-foreground"
                      : "hover:bg-accent hover:text-accent-foreground",
                  )}
                >
                  <span>
                    {LOCALE_LABEL[code]}
                    {(code === "de" || code === "es") && (
                      <span className="ml-1 text-[10px] uppercase text-muted-foreground">
                        {t("settings.language.partial")}
                      </span>
                    )}
                  </span>
                  <span className="font-mono text-xs uppercase text-muted-foreground">
                    {code}
                  </span>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BookOpen className="h-4 w-4" />
            {t("settings.docs.title")}
          </CardTitle>
          <CardDescription>{t("settings.docs.description")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <DocResourceRow
            icon={<ExternalLink className="h-4 w-4" />}
            title={t("settings.docs.swagger")}
            description={t("settings.docs.swaggerHint")}
            url={`${baseUrl.replace(/\/$/, "")}/api/docs`}
            primaryLabel={t("settings.docs.open")}
            primaryIcon={<ExternalLink className="h-4 w-4" />}
            primaryHref={`${baseUrl.replace(/\/$/, "")}/api/docs`}
            t={t}
          />
          <DocResourceRow
            icon={<FileJson className="h-4 w-4" />}
            title={t("settings.docs.openapi")}
            description={t("settings.docs.openapiHint")}
            url={`${baseUrl.replace(/\/$/, "")}/api/docs/openapi.json`}
            primaryLabel={t("settings.docs.download")}
            primaryIcon={<Download className="h-4 w-4" />}
            primaryHref={`${baseUrl.replace(/\/$/, "")}/api/docs/openapi.json?download=true`}
            primaryDownload="dbcreate-openapi.json"
            t={t}
          />
          <DocResourceRow
            icon={<FileJson className="h-4 w-4" />}
            title={t("settings.docs.postman")}
            description={t("settings.docs.postmanHint")}
            url={`${baseUrl.replace(/\/$/, "")}/api/docs/postman.json`}
            primaryLabel={t("settings.docs.download")}
            primaryIcon={<Download className="h-4 w-4" />}
            primaryHref={`${baseUrl.replace(/\/$/, "")}/api/docs/postman.json?download=true`}
            primaryDownload="dbcreate-postman-collection.json"
            t={t}
          />
        </CardContent>
      </Card>

      {user && <ApiKeysCard />}

      {user && (
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle>{t("settings.account.title")}</CardTitle>
            <CardDescription>
              {t("settings.account.description", { email: user.email })}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setPwdError(null);
                if (newPwd.length < 8) {
                  setPwdError(t("settings.account.errorMin"));
                  return;
                }
                if (newPwd !== confirmPwd) {
                  setPwdError(t("settings.account.errorMatch"));
                  return;
                }
                if (newPwd === currentPwd) {
                  setPwdError(t("settings.account.errorSame"));
                  return;
                }
                changePwdMut.mutate({ currentPassword: currentPwd, newPassword: newPwd });
              }}
              className="space-y-3"
            >
              <div className="space-y-2">
                <Label>{t("settings.account.currentPwd")}</Label>
                <Input
                  type="password"
                  autoComplete="current-password"
                  value={currentPwd}
                  onChange={(e) => setCurrentPwd(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>{t("settings.account.newPwd")}</Label>
                  <Input
                    type="password"
                    autoComplete="new-password"
                    value={newPwd}
                    onChange={(e) => setNewPwd(e.target.value)}
                    placeholder={t("settings.account.newPwdPlaceholder")}
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t("settings.account.confirmPwd")}</Label>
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
                  {changePwdMut.isPending
                    ? t("common.saving")
                    : t("settings.account.submit")}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

type DocResourceRowProps = {
  icon: ReactNode;
  title: string;
  description: string;
  url: string;
  primaryLabel: string;
  primaryIcon: ReactNode;
  primaryHref: string;
  primaryDownload?: string;
  t: ReturnType<typeof useT>;
};

function DocResourceRow({
  icon,
  title,
  description,
  url,
  primaryLabel,
  primaryIcon,
  primaryHref,
  primaryDownload,
  t,
}: DocResourceRowProps) {
  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success(t("settings.docs.copied"));
    } catch {
      toast.error(t("settings.docs.copyError"));
    }
  };

  const onPrimary = () => {
    if (primaryDownload) {
      const a = document.createElement("a");
      a.href = primaryHref;
      a.download = primaryDownload;
      a.rel = "noreferrer";
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast.success(t("settings.docs.downloadStarted"));
    } else {
      window.open(primaryHref, "_blank", "noreferrer");
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-md border p-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 text-muted-foreground">{icon}</span>
        <div className="space-y-1">
          <div className="text-sm font-medium">{title}</div>
          <div className="text-xs text-muted-foreground">{description}</div>
          <div className="font-mono text-[11px] text-muted-foreground/80 wrap-break-word">
            {url}
          </div>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onCopy}
          title={t("settings.docs.copy")}
        >
          <Copy className="h-4 w-4" />
        </Button>
        <Button type="button" size="sm" onClick={onPrimary}>
          {primaryIcon}
          {primaryLabel}
        </Button>
      </div>
    </div>
  );
}
