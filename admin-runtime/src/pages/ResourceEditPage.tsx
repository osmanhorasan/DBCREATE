import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueries } from "@tanstack/react-query";
import { buildResourceFields } from "@dbcreate/admin-core";
import { fetchManifest } from "../lib/studioClient";
import { getRow, listRows, updateRow, RuntimeError } from "../lib/runtimeClient";
import { Shell } from "../components/Shell";
import { RequireAuth } from "../components/RequireAuth";
import { FieldInput } from "../components/FieldInput";
import { toast } from "../lib/toast";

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

  const resource = manifestQ.data?.resources.find(
    (r) => r.tableName === tableName,
  );

  const fields = useMemo(() => {
    if (!resource) return [];
    return buildResourceFields(
      resource,
      resource.columns,
      resource.fieldOverrides,
      manifestQ.data?.relations ?? [],
    );
  }, [resource, manifestQ.data?.relations]);

  const formFields = fields.filter((f) => f.visibleInForm || f.isPrimary);

  const relationOptionsQueries = useQueries({
    queries: formFields
      .filter((f) => f.inputType === "relation" && f.relation)
      .map((f) => {
        const targetResource = manifestQ.data?.resources.find(
          (r) => r.tableId === f.relation!.toTableId,
        );
        const targetTableName = targetResource?.tableName ?? "";
        return {
          queryKey: ["relation-options", slug, targetTableName],
          enabled: Boolean(slug && targetTableName),
          queryFn: () => listRows(slug, targetTableName, { limit: 200 }),
        };
      }),
  });

  const optionsByColumnId = useMemo(() => {
    const map = new Map<string, { value: string; label: string }[]>();
    let idx = 0;
    for (const f of formFields) {
      if (f.inputType !== "relation" || !f.relation) continue;
      const q = relationOptionsQueries[idx];
      idx += 1;
      if (!q?.data) continue;
      const targetResource = manifestQ.data?.resources.find(
        (r) => r.tableId === f.relation!.toTableId,
      );
      const targetCol = targetResource?.columns.find(
        (c) => c.id === f.relation!.toColumnId,
      );
      const labelCol = targetResource?.columns.find(
        (c) =>
          !c.isPrimary && (c.type === "string" || c.name === "name" || c.name === "title"),
      );
      const rows = (q.data.data ?? []) as Record<string, unknown>[];
      map.set(
        f.columnId,
        rows.map((item) => ({
          value: String(item[targetCol?.name ?? "id"] ?? ""),
          label: String(item[labelCol?.name ?? targetCol?.name ?? "id"] ?? ""),
        })),
      );
    }
    return map;
  }, [formFields, relationOptionsQueries, manifestQ.data]);

  if (manifestQ.isLoading || rowQ.isLoading)
    return <div className="text-sm text-slate-500">Yukleniyor…</div>;
  if (rowQ.error)
    return (
      <div className="text-sm text-red-700">
        {rowQ.error instanceof Error ? rowQ.error.message : "Hata."}
      </div>
    );
  if (!resource)
    return <div className="text-sm text-slate-600">Kaynak bulunamadi.</div>;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const data: Record<string, unknown> = {};
      for (const f of formFields) {
        if (f.isPrimary) continue;
        const v = values[f.columnName];
        if (v === undefined) continue;
        data[f.columnName] = v;
      }
      await updateRow(slug, tableName, rowId, data);
      toast.success("Degisiklikler kaydedildi");
      navigate(`/a/${slug}/resources/${tableName}`);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Kaydedilemedi.";
      setError(message);
      if (!(err instanceof RuntimeError) || (err.status !== 401 && err.status !== 403)) {
        toast.error("Kaydedilemedi", message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="space-y-4 max-w-2xl">
      <header>
        <h1 className="text-2xl font-semibold">
          {resource.label} duzenle
        </h1>
        <p className="text-xs text-slate-500">id: {rowId}</p>
      </header>

      {error && (
        <div className="text-sm rounded-md bg-red-50 border border-red-200 text-red-700 px-3 py-2">
          {error}
        </div>
      )}

      {formFields.map((f) => (
        <div key={f.columnId} className="space-y-1">
          <label className="text-xs font-medium uppercase text-slate-500">
            {f.label}
            {f.required && <span className="text-red-600 ml-1">*</span>}
          </label>
          <FieldInput
            field={f}
            value={values[f.columnName]}
            onChange={(v) =>
              setValues((prev) => ({ ...prev, [f.columnName]: v }))
            }
            options={optionsByColumnId.get(f.columnId)}
          />
          {f.helpText && (
            <p className="text-xs text-slate-500">{f.helpText}</p>
          )}
        </div>
      ))}

      <div className="flex gap-3 pt-2">
        <button
          type="submit"
          disabled={submitting}
          className="rounded-md bg-slate-900 text-white text-sm px-3 py-1.5 hover:bg-slate-800 disabled:opacity-50"
        >
          {submitting ? "Kaydediliyor…" : "Kaydet"}
        </button>
        <button
          type="button"
          onClick={() => navigate(`/a/${slug}/resources/${tableName}`)}
          className="rounded-md border border-slate-300 text-sm px-3 py-1.5 hover:bg-slate-50"
        >
          Vazgec
        </button>
      </div>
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
