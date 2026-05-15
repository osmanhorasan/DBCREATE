import { Link, useParams } from "react-router-dom";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { buildResourceFields } from "@dbcreate/admin-core";
import { fetchManifest } from "../lib/studioClient";
import { deleteRow, listRows } from "../lib/runtimeClient";
import { Shell } from "../components/Shell";
import { RequireAuth } from "../components/RequireAuth";
import { toast } from "../lib/toast";

const PAGE_SIZE = 20;

const ResourceListInner = () => {
  const { slug = "", tableName = "" } = useParams<{
    slug: string;
    tableName: string;
  }>();
  const queryClient = useQueryClient();
  const [offset, setOffset] = useState(0);

  const manifestQ = useQuery({
    queryKey: ["manifest", slug],
    queryFn: () => fetchManifest(slug),
    enabled: Boolean(slug),
  });

  const rowsQ = useQuery({
    queryKey: ["rows", slug, tableName, offset],
    queryFn: () => listRows(slug, tableName, { limit: PAGE_SIZE, offset }),
    enabled: Boolean(slug && tableName),
  });

  const del = useMutation({
    mutationFn: (rowId: string) => deleteRow(slug, tableName, rowId),
    onSuccess: () => {
      toast.success("Kayit silindi");
      void queryClient.invalidateQueries({
        queryKey: ["rows", slug, tableName],
      });
    },
  });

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

  const listFields = fields.filter((f) => f.visibleInList);

  if (manifestQ.isLoading || rowsQ.isLoading)
    return <div className="text-sm text-slate-500">Yukleniyor…</div>;
  if (manifestQ.error)
    return (
      <div className="text-sm text-red-700">
        {manifestQ.error instanceof Error ? manifestQ.error.message : "Hata."}
      </div>
    );
  if (!resource)
    return <div className="text-sm text-slate-600">Kaynak bulunamadi.</div>;

  const total = rowsQ.data?.meta?.total ?? 0;
  const items = rowsQ.data?.data ?? [];

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{resource.label}</h1>
          <p className="text-xs text-slate-500">
            {total} kayit · /a/{slug}/resources/{tableName}
          </p>
        </div>
        <Link
          to={`/a/${slug}/resources/${tableName}/new`}
          className="inline-flex items-center rounded-md bg-slate-900 text-white text-sm px-3 py-1.5 hover:bg-slate-800"
        >
          + Yeni
        </Link>
      </header>

      {rowsQ.error && (
        <div className="text-sm rounded-md bg-red-50 border border-red-200 text-red-700 px-3 py-2">
          {rowsQ.error instanceof Error ? rowsQ.error.message : "Hata."}
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              {listFields.map((f) => (
                <th
                  key={f.columnId}
                  className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide"
                >
                  {f.label}
                </th>
              ))}
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {items.map((row) => {
              const r = row as Record<string, unknown>;
              const rowId = String(r.id ?? "");
              return (
                <tr key={rowId} className="hover:bg-slate-50">
                  {listFields.map((f) => (
                    <td key={f.columnId} className="px-3 py-2">
                      <span className="block max-w-[260px] truncate">
                        {formatCell(r[f.columnName])}
                      </span>
                    </td>
                  ))}
                  <td className="px-3 py-2 text-right whitespace-nowrap space-x-2">
                    <Link
                      to={`/a/${slug}/resources/${tableName}/${rowId}`}
                      className="text-xs text-slate-700 hover:underline"
                    >
                      Duzenle
                    </Link>
                    <button
                      type="button"
                      disabled={del.isPending}
                      onClick={() => {
                        if (confirm("Bu kaydi silmek istediginize emin misiniz?")) {
                          del.mutate(rowId);
                        }
                      }}
                      className="text-xs text-red-600 hover:underline disabled:opacity-50"
                    >
                      Sil
                    </button>
                  </td>
                </tr>
              );
            })}
            {items.length === 0 && (
              <tr>
                <td
                  colSpan={listFields.length + 1}
                  className="px-3 py-6 text-center text-slate-500 text-sm"
                >
                  Henuz kayit yok.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-sm">
        <button
          type="button"
          disabled={offset === 0}
          onClick={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
          className="rounded-md border border-slate-300 px-3 py-1.5 disabled:opacity-50"
        >
          Onceki
        </button>
        <span className="text-slate-500 text-xs">
          {offset + 1}–{Math.min(offset + items.length, total)} / {total}
        </span>
        <button
          type="button"
          disabled={offset + PAGE_SIZE >= total}
          onClick={() => setOffset((o) => o + PAGE_SIZE)}
          className="rounded-md border border-slate-300 px-3 py-1.5 disabled:opacity-50"
        >
          Sonraki
        </button>
      </div>
    </div>
  );
};

const formatCell = (value: unknown): string => {
  if (value == null) return "—";
  if (typeof value === "boolean") return value ? "evet" : "hayir";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

export const ResourceListPage = () => (
  <RequireAuth>
    <Shell>
      <ResourceListInner />
    </Shell>
  </RequireAuth>
);
