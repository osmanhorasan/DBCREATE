import { useCallback, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { buildResourceFields } from "@dbcreate/admin-core";
import { fetchManifest } from "@/lib/studioClient";
import { deleteRow, fetchFileBlob, listRows } from "@/lib/runtimeClient";
import { formatCell } from "@/lib/format";
import { useRelationOptions } from "@/lib/useRelationOptions";
import { Shell } from "@/components/Shell";
import { RequireAuth } from "@/components/RequireAuth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAskConfirm } from "@/components/ui/confirm-dialog";
import { toast } from "@/lib/toast";
import { MediaField } from "@/components/MediaField";
import { stripHtml } from "@/components/RichTextEditor";

const PAGE_SIZE = 20;

const ResourceListInner = () => {
  const { slug = "", tableName = "" } = useParams<{
    slug: string;
    tableName: string;
  }>();
  const queryClient = useQueryClient();
  const ask = useAskConfirm();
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
      toast.success("Kayıt silindi");
      void queryClient.invalidateQueries({ queryKey: ["rows", slug, tableName] });
    },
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

  const listFields = fields.filter(
    (f) => f.visibleInList && !f.isPrimary && f.columnName !== "id",
  );

  const optionsByColumnId = useRelationOptions(slug, listFields, manifestQ.data);

  const onFetchBlob = useCallback((fileId: string) => fetchFileBlob(slug, fileId), [slug]);
  const noopUpload = useCallback(async (file: File) => {
    void file;
    return { url: "" };
  }, []);

  if (manifestQ.isLoading || rowsQ.isLoading) {
    return <p className="text-sm text-muted-foreground">Yükleniyor…</p>;
  }
  if (manifestQ.error) {
    return (
      <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
        {manifestQ.error instanceof Error ? manifestQ.error.message : "Hata."}
      </div>
    );
  }
  if (!resource) {
    return <p className="text-sm text-muted-foreground">Kaynak bulunamadı.</p>;
  }

  const total = rowsQ.data?.meta?.total ?? 0;
  const items = rowsQ.data?.data ?? [];

  const cellValue = (field: (typeof listFields)[number], row: Record<string, unknown>) => {
    const raw = row[field.columnName];
    if (field.inputType === "relation") {
      const opt = optionsByColumnId.get(field.columnId)?.find((o) => o.value === String(raw ?? ""));
      return opt?.label ?? formatCell(raw);
    }
    if (field.inputType === "boolean") {
      return Boolean(raw) ? "Evet" : "Hayır";
    }
    if (field.inputType === "textarea") {
      return stripHtml(String(raw ?? "")) || formatCell(raw);
    }
    return formatCell(raw);
  };

  return (
    <div className="space-y-5">
      <header className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">{resource.label}</h1>
          <p className="text-sm text-muted-foreground">
            {total === 0 ? "Henüz kayıt yok" : `${total} kayıt`}
          </p>
        </div>
        <Link to={`/a/${slug}/resources/${tableName}/new`}>
          <Button>
            <Plus className="h-4 w-4" />
            Yeni
          </Button>
        </Link>
      </header>

      {rowsQ.error && (
        <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {rowsQ.error instanceof Error ? rowsQ.error.message : "Hata."}
        </div>
      )}

      <div className="overflow-hidden rounded-lg border bg-card">
        <table className="min-w-full text-sm">
          <thead className="bg-muted/40 text-muted-foreground">
            <tr>
              {listFields.map((f) => (
                <th
                  key={f.columnId}
                  className="px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wide"
                >
                  {f.label}
                </th>
              ))}
              <th className="px-4 py-2.5" />
            </tr>
          </thead>
          <tbody>
            {items.map((row) => {
              const r = row as Record<string, unknown>;
              const rowId = String(r.id ?? "");
              return (
                <tr key={rowId} className="border-t transition-colors hover:bg-muted/40">
                  {listFields.map((f) => (
                    <td key={f.columnId} className="px-4 py-2.5">
                      {f.inputType === "media" ? (
                        <MediaField
                          compact
                          value={r[f.columnName] == null ? "" : String(r[f.columnName])}
                          onChange={() => undefined}
                          disabled
                          onUpload={noopUpload}
                          onFetchBlob={onFetchBlob}
                        />
                      ) : f.inputType === "boolean" ? (
                        <Badge variant={Boolean(r[f.columnName]) ? "default" : "secondary"}>
                          {Boolean(r[f.columnName]) ? "Evet" : "Hayır"}
                        </Badge>
                      ) : (
                        <span className="block max-w-[280px] truncate">
                          {cellValue(f, r)}
                        </span>
                      )}
                    </td>
                  ))}
                  <td className="px-4 py-2.5 text-right whitespace-nowrap">
                    <Link
                      to={`/a/${slug}/resources/${tableName}/${rowId}`}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      Düzenle
                    </Link>
                    <button
                      type="button"
                      disabled={del.isPending}
                      onClick={() =>
                        ask({
                          title: "Kayıt silinsin mi?",
                          description:
                            "Bu işlem geri alınamaz. CASCADE ilişkisi varsa bağlı kayıtlar da silinir.",
                          onConfirm: () => del.mutate(rowId),
                        })
                      }
                      className="ml-3 text-xs font-medium text-destructive hover:underline disabled:opacity-50"
                    >
                      Sil
                    </button>
                  </td>
                </tr>
              );
            })}
            {items.length === 0 && (
              <tr>
                <td colSpan={listFields.length + 1} className="px-4 py-16 text-center">
                  <p className="text-sm font-medium">Henüz kayıt yok</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    İlk kaydı ekleyerek başlayın.
                  </p>
                  <Link to={`/a/${slug}/resources/${tableName}/new`} className="mt-4 inline-block">
                    <Button size="sm">
                      <Plus className="h-4 w-4" />
                      Yeni kayıt
                    </Button>
                  </Link>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {total > 0 && (
        <div className="flex items-center justify-between">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={offset === 0}
            onClick={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
          >
            Önceki
          </Button>
          <span className="text-xs text-muted-foreground">
            {offset + 1}–{Math.min(offset + items.length, total)} / {total}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={offset + PAGE_SIZE >= total}
            onClick={() => setOffset((o) => o + PAGE_SIZE)}
          >
            Sonraki
          </Button>
        </div>
      )}
    </div>
  );
};

export const ResourceListPage = () => (
  <RequireAuth>
    <Shell>
      <ResourceListInner />
    </Shell>
  </RequireAuth>
);
