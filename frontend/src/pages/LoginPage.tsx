import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useNavigate, Link } from "react-router-dom";
import { Client } from "@dbcreate/client";
import { useApi } from "@/lib/api";
import { useAuth } from "@/store/auth";
import { useSettings } from "@/store/settings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { useT } from "@/i18n/useT";
import type { MessageKey } from "@/i18n/messages";

type FormValues = { email: string; password: string };

const OAUTH_BUTTONS: Record<string, string> = {
  google: "auth.oauth.google",
  github: "auth.oauth.github",
};

export function LoginPage() {
  const api = useApi();
  const setSession = useAuth((s) => s.setSession);
  const navigate = useNavigate();
  const t = useT();
  const [error, setError] = useState<string | null>(null);
  const [oauthProviders, setOauthProviders] = useState<string[]>([]);
  const [oauthRedirecting, setOauthRedirecting] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const token = params.get("token");
    const expiresAt = params.get("expiresAt");
    if (token && expiresAt) {
      const baseUrl = useSettings.getState().baseUrl;
      const client = new Client({ baseUrl, apiKey: "" });
      client.setToken(token);
      client.auth.me().then(({ user }) => {
        setSession({ token, user, expiresAt });
        const next = params.get("next") || "/projects";
        navigate(next, { replace: true });
      });
    }
  }, [navigate, setSession]);

  useEffect(() => {
    api.auth.oauthProviders().then((r) => setOauthProviders(r.providers)).catch(() => {});
  }, [api]);

  const schema = useMemo(
    () =>
      z.object({
        email: z.string().email(t("auth.login.invalidEmail")),
        password: z.string().min(1, t("auth.login.passwordRequired")),
      }),
    [t],
  );

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      const res = await api.auth.login(values);
      setSession({ token: res.token, user: res.user, expiresAt: res.expiresAt });
      navigate("/projects");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("auth.login.error"));
    }
  });

  return (
    <div className="flex min-h-full items-center justify-center bg-background p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{t("auth.login.title")}</CardTitle>
          <CardDescription>{t("auth.login.description")}</CardDescription>
        </CardHeader>
        <form onSubmit={onSubmit}>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">{t("auth.login.email")}</Label>
              <Input id="email" type="email" {...register("email")} />
              {errors.email && (
                <p className="text-xs text-destructive">{errors.email.message}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">{t("auth.login.password")}</Label>
              <Input id="password" type="password" {...register("password")} />
              {errors.password && (
                <p className="text-xs text-destructive">{errors.password.message}</p>
              )}
            </div>
            {error && (
              <div className="rounded-md border border-destructive bg-destructive/10 p-3 text-sm text-destructive">
                {error}
              </div>
            )}
          </CardContent>
          <CardFooter className="flex flex-col gap-3">
            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? t("auth.login.submitting") : t("auth.login.submit")}
            </Button>
            {oauthProviders.length > 0 && (
              <div className="flex w-full items-center gap-2 py-1">
                <span className="h-px flex-1 bg-border" />
                <span className="text-xs text-muted-foreground">{t("auth.oauth.separator")}</span>
                <span className="h-px flex-1 bg-border" />
              </div>
            )}
            {oauthProviders.map((provider) => {
              const label = OAUTH_BUTTONS[provider] || provider;
              const redirecting = oauthRedirecting === provider;
              return (
                <Button
                  key={provider}
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={redirecting}
                  onClick={() => {
                    setOauthRedirecting(provider);
                    window.location.href = api.auth.oauthUrl(provider);
                  }}
                >
                  {redirecting ? t("auth.oauth.redirecting") : t(label as MessageKey)}
                </Button>
              );
            })}
            <div className="flex w-full justify-between text-xs text-muted-foreground">
              <Link to="/register" className="hover:underline">
                {t("auth.login.createAccount")}
              </Link>
              <Link to="/projects" className="hover:underline">
                {t("auth.login.continueAnon")}
              </Link>
            </div>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
