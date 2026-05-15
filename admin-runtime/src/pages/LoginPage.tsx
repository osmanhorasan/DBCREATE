import { useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { fetchManifest } from "../lib/studioClient";
import { login, RuntimeError } from "../lib/runtimeClient";
import { setAuthState } from "../lib/auth";
import { toast } from "../lib/toast";

export const LoginPage = () => {
  const { slug = "" } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      toast.success("Giris basarili", res.user.email);
      navigate(`/a/${slug}`, { replace: true });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Giris yapilamadi.";
      setError(message);
      if (err instanceof RuntimeError && err.status === 401) {
        toast.error("Hatali e-posta veya sifre");
      } else {
        toast.error("Giris yapilamadi", message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 px-4">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-sm bg-white border border-slate-200 rounded-lg shadow-sm p-6 space-y-4"
      >
        <div className="space-y-1 text-center">
          <h1 className="text-xl font-semibold">
            {manifest?.project.title ?? "Admin Panel"}
          </h1>
          <p className="text-sm text-slate-500">Hesabinizla giris yapin.</p>
        </div>

        {error && (
          <div className="text-sm rounded-md bg-red-50 border border-red-200 text-red-700 px-3 py-2">
            {error}
          </div>
        )}

        <div className="space-y-1">
          <label className="text-xs font-medium uppercase text-slate-500">
            E-posta
          </label>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/10"
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium uppercase text-slate-500">
            Sifre
          </label>
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/10"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-md bg-slate-900 text-white text-sm font-medium px-3 py-2 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-800"
        >
          {submitting ? "Giris yapiliyor…" : "Giris yap"}
        </button>
      </form>
    </div>
  );
};
