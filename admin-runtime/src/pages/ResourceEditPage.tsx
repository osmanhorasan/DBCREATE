import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { buildResourceFields } from "@dbcreate/admin-core";
import { fetchManifest } from "@/lib/studioClient";
import { getRow, updateRow, RuntimeError } from "@/lib/runtimeClient";
import { useRelationOptions } from "@/lib/useRelationOptions";
import { Shell } from "@/components/Shell";
import { RequireAuth } from "@/components/RequireAuth";
import { FieldInput } from "@/components/FieldInput";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/lib/toast";

const ResourceEditInner = () => {
  const { slug = "", tableName = "", rowId = "" } = useParams<{
    slug: string;
    tableName: string;
    rowId: string;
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

  const rowQ = useQuery({
    queryKey: ["row", slug, tableName, rowId],
    queryFn: () => getRow(slug, tableName, rowId),
    enabled: Boolean(slug && tableName && rowId),
  });

  useEffect(() => {
    if (rowQ.data) {
      setValues(rowQ.data as Record<string, unknown>);
    }
  }, [rowQ.data]);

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

  const formFields = fields.filter(
    (f) =>
      f.visibleInForm &&
      f.columnName !== "updated_at" &&
      f.columnName !== "updatedAt",
  );

  const optionsByColumnId = useRelationOptions(slug, formFields, manifestQ.data);

  if (manifestQ.isLoading || rowQ.isLoading) {
    return <p className="text-sm text-muted-foreground">Yükleniyor…</p>;
  }
  if (rowQ.error) {
    return (
      <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
        {rowQ.error instanceof Error ? rowQ.error.message : "Hata."}
      </div>
    );
  }
  if (!resource) return <p className="text-sm text-muted-foreground">Kaynak bulunamadı.</p>;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const data: Record<string, unknown> = {};
      for (const f of formFields) {
        if (f.isPrimary || f.readonly) continue;
        const v = values[f.columnName];
        if (v === undefined) continue;
        data[f.columnName] = v;
      }
      await updateRow(slug, tableName, rowId, data);
      toast.success("Değişiklikler kaydedildi");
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
          <CardTitle>{resource.label} düzenle</CardTitle>
          <CardDescription className="font-mono text-xs">{rowId}</CardDescription>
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

export const ResourceEditPage = () => (
  <RequireAuth>
    <Shell>
      <ResourceEditInner />
    </Shell>
  </RequireAuth>
);
