import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Database } from "lucide-react";
import { fetchManifest } from "@/lib/studioClient";
import { login, RuntimeError } from "@/lib/runtimeClient";
import { setAuthState } from "@/lib/auth";
import { STUDIO_BASE_URL } from "@/lib/config";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

const OAUTH_LABELS: Record<string, string> = {
  google: "Google ile giriş yap",
  github: "GitHub ile giriş yap",
};

export const LoginPage = () => {
  const { slug = "" } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [oauthProviders, setOauthProviders] = useState<string[]>([]);

  useEffect(() => {
    if (!slug) return;
    fetch(`${STUDIO_BASE_URL}/api/oauth`)
      .then((r) => r.json())
      .then((body: { ok: boolean; data: { providers: string[] } }) => {
        if (body.ok) setOauthProviders(body.data.providers);
      })
      .catch(() => {});
  }, [slug]);

  const { data: manifest } = useQuery({
    queryKey: ["manifest", slug],
    queryFn: () => fetchManifest(slug),
    enabled: Boolean(slug),
  });

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!slug) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await login(slug, email, password);
      setAuthState(slug, { token: res.accessToken, email: res.user.email });
      toast.success("Giriş başarılı", res.user.email);
      navigate(`/a/${slug}`, { replace: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Giriş yapılamadı.";
      setError(message);
      if (err instanceof RuntimeError && err.status === 401) {
        toast.error("Hatalı e-posta veya şifre");
      } else {
        toast.error("Giriş yapılamadı", message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-full items-center justify-center bg-background p-6">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-3 text-center">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-md border bg-muted">
            <Database className="h-5 w-5 text-primary" />
          </div>
          <CardTitle>{manifest?.project.title ?? "Admin Panel"}</CardTitle>
          <CardDescription>Hesabınızla giriş yapın.</CardDescription>
        </CardHeader>
        <form onSubmit={onSubmit}>
          <CardContent className="space-y-4">
            {error && (
              <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="email">E-posta</Label>
              <Input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Şifre</Label>
              <Input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          </CardContent>
          <CardFooter className="flex flex-col gap-3">
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? "Giriş yapılıyor…" : "Giriş yap"}
            </Button>
            {oauthProviders.length > 0 && (
              <>
                <div className="flex w-full items-center gap-2 py-1">
                  <span className="h-px flex-1 bg-border" />
                  <span className="text-xs text-muted-foreground">veya</span>
                  <span className="h-px flex-1 bg-border" />
                </div>
                {oauthProviders.map((provider) => (
                  <a
                    key={provider}
                    href={`${STUDIO_BASE_URL}/api/oauth/${provider}`}
                    className="inline-flex h-9 w-full items-center justify-center rounded-md border border-border text-sm hover:bg-accent"
                  >
                    {OAUTH_LABELS[provider] ?? provider}
                  </a>
                ))}
              </>
            )}
          </CardFooter>
        </form>
      </Card>
    </div>
  );
};
