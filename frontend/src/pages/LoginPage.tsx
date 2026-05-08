import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useNavigate, Link } from "react-router-dom";
import { useApi } from "@/lib/api";
import { useAuth } from "@/store/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

const schema = z.object({
  email: z.string().email("Gecerli e-posta giriniz"),
  password: z.string().min(1, "Parola gerekli"),
});
type FormValues = z.infer<typeof schema>;

export function LoginPage() {
  const api = useApi();
  const setSession = useAuth((s) => s.setSession);
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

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
      setError(err instanceof Error ? err.message : "Giris hatasi");
    }
  });

  return (
    <div className="flex min-h-full items-center justify-center bg-background p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Giris</CardTitle>
          <CardDescription>DBCreate Studio'ya hosgeldin.</CardDescription>
        </CardHeader>
        <form onSubmit={onSubmit}>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">E-posta</Label>
              <Input id="email" type="email" {...register("email")} />
              {errors.email && (
                <p className="text-xs text-destructive">{errors.email.message}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Parola</Label>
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
              {isSubmitting ? "Giris yapiliyor..." : "Giris yap"}
            </Button>
            <div className="flex w-full justify-between text-xs text-muted-foreground">
              <Link to="/register" className="hover:underline">
                Hesap olustur
              </Link>
              <Link to="/projects" className="hover:underline">
                Anonim olarak devam et
              </Link>
            </div>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
