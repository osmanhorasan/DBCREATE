import { useMemo, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { buildResourceFields } from "@dbcreate/admin-core";
import { fetchManifest } from "@/lib/studioClient";
import { createRow, RuntimeError } from "@/lib/runtimeClient";
import { useRelationOptions } from "@/lib/useRelationOptions";
import { Shell } from "@/components/Shell";
import { RequireAuth } from "@/components/RequireAuth";
import { FieldInput } from "@/components/FieldInput";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/lib/toast";

const ResourceCreateInner = () => {
  const { slug = "", tableName = "" } = useParams<{
    slug: string;
    tableName: string;
  }>();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, unknown>>({});

  const manifestQ = useQuery({
    queryKey: ["manifest", slug],
    queryFn: () => fetchManifest(slug),
    enabled: Boolean(slug),
  });

  const resource = manifestQ.data?.resources.find((r) => r.tableName === tableName);

  const fields = useMemo(() => {
    if (!resource) return [];
    return buildResourceFields(
      resource,
      resource.columns,
      resource.fieldOverrides,
      manifestQ.data?.relations ?? [],
    );
  }, [resource, manifestQ.data?.relations]);

  const formFields = fields.filter((f) => {
    if (!f.visibleInForm || f.autoFilledOnCreate || f.isPrimary) return false;
    const name = f.columnName;
    if (
      name === "id" ||
      name === "created_at" ||
      name === "updated_at" ||
      name === "createdAt" ||
      name === "updatedAt"
    ) {
      return false;
    }
    return true;
  });

  const optionsByColumnId = useRelationOptions(slug, formFields, manifestQ.data);

  if (!resource) return <p className="text-sm text-muted-foreground">Kaynak bulunamadı.</p>;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const data: Record<string, unknown> = {};
      for (const f of formFields) {
        const v = values[f.columnName];
        if (v === undefined) continue;
        data[f.columnName] = v;
      }
      await createRow(slug, tableName, data);
      toast.success("Kayıt oluşturuldu");
      navigate(`/a/${slug}/resources/${tableName}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Kaydedilemedi.";
      setError(message);
      if (!(err instanceof RuntimeError) || (err.status !== 401 && err.status !== 403)) {
        toast.error("Kaydedilemedi", message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="max-w-2xl">
      <Card>
        <CardHeader>
          <CardTitle>Yeni {resource.label}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {error && (
            <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          )}
          {formFields.map((f) => (
            <div key={f.columnId} className="space-y-2">
              <Label>
                {f.label}
                {f.required && <span className="ml-1 text-destructive">*</span>}
              </Label>
              <FieldInput
                field={f}
                value={values[f.columnName]}
                onChange={(v) => setValues((prev) => ({ ...prev, [f.columnName]: v }))}
                options={optionsByColumnId.get(f.columnId)}
              />
              {f.helpText && <p className="text-xs text-muted-foreground">{f.helpText}</p>}
            </div>
          ))}
        </CardContent>
        <CardFooter className="gap-2">
          <Button type="submit" disabled={submitting}>
            {submitting ? "Kaydediliyor…" : "Kaydet"}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate(`/a/${slug}/resources/${tableName}`)}
          >
            Vazgeç
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
};

export const ResourceCreatePage = () => (
  <RequireAuth>
    <Shell>
      <ResourceCreateInner />
    </Shell>
  </RequireAuth>
);
