import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type RowSelectionState,
  type VisibilityState,
} from "@tanstack/react-table";
import { useApi } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Column, FilterCondition, FilterGroup, Row, SortSpec } from "@dbcreate/client";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Copy,
  FileUp,
  Filter,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100, 200] as const;
const DEFAULT_PAGE_SIZE = 25;
const CSV_PREVIEW_LIMIT = 5;
const EMPTY_ROWS: Row[] = [];

type ParsedCsv = {
  headers: string[];
  rows: string[][];
};

function parseCsv(text: string): ParsedCsv {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];

    if (char === '"' && inQuotes && next === '"') {
      cell += '"';
      i += 1;
      continue;
    }
    if (char === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (char === "," && !inQuotes) {
      row.push(cell.trim());
      cell = "";
      continue;
    }
    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") i += 1;
      row.push(cell.trim());
      cell = "";
      if (row.some((value) => value.length > 0)) rows.push(row);
      row = [];
      continue;
    }
    cell += char;
  }

  row.push(cell.trim());
  if (row.some((value) => value.length > 0)) rows.push(row);

  if (rows.length === 0) return { headers: [], rows: [] };
  const [headers, ...dataRows] = rows;
  return { headers: headers.map((h) => h.trim()), rows: dataRows };
}

function coerceCsvValue(column: Column, raw: string): unknown {
  const value = raw.trim();
  if (value === "") return column.nullable ? null : undefined;
  if (column.type === "int" || column.type === "bigint" || column.type === "decimal") {
    const numberValue = Number(value);
    if (Number.isNaN(numberValue)) {
      throw new Error(`${column.name} sayisal olmali: ${value}`);
    }
    return numberValue;
  }
  if (column.type === "bool") {
    const normalized = value.toLowerCase();
    if (["true", "1", "yes", "evet"].includes(normalized)) return true;
    if (["false", "0", "no", "hayir", "hayır"].includes(normalized)) return false;
    throw new Error(`${column.name} boolean olmali: ${value}`);
  }
  if (column.type === "json") return JSON.parse(value);
  return value;
}

function csvToRows(parsed: ParsedCsv, columns: Column[]): Array<Record<string, unknown>> {
  const columnByName = new Map(columns.map((column) => [column.name, column]));
  const matchedHeaders = parsed.headers.filter((header) => columnByName.has(header));
  if (matchedHeaders.length === 0) {
    throw new Error("CSV basliklari tablo kolonlariyla eslesmiyor.");
  }

  return parsed.rows.map((csvRow, rowIndex) => {
    const data: Record<string, unknown> = {};
    for (const header of matchedHeaders) {
      const column = columnByName.get(header);
      if (!column) continue;
      const rawValue = csvRow[parsed.headers.indexOf(header)] ?? "";
      try {
        const value = coerceCsvValue(column, rawValue);
        if (value !== undefined) data[column.name] = value;
      } catch (err) {
        const message = err instanceof Error ? err.message : "Bilinmeyen parse hatasi";
        throw new Error(`Satir ${rowIndex + 2}: ${message}`);
      }
    }
    return data;
  });
}

export function RowsPage() {
  const { projectId = "", tableId = "" } = useParams<{ projectId: string; tableId: string }>();
  const api = useApi();
  const qc = useQueryClient();
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [filter, setFilter] = useState<FilterGroup | null>(null);
  const [sort, setSort] = useState<SortSpec>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<Row | null>(null);
  const [duplicatingRow, setDuplicatingRow] = useState<Row | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [csvImportOpen, setCsvImportOpen] = useState(false);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});

  const visibilityKey = `dbcreate.cols.${projectId}.${tableId}`;
  const pageSizeKey = `dbcreate.pageSize.${projectId}.${tableId}`;

  useEffect(() => {
    try {
      const stored = localStorage.getItem(visibilityKey);
      if (stored) setColumnVisibility(JSON.parse(stored));
      const sizeStored = localStorage.getItem(pageSizeKey);
      if (sizeStored) {
        const n = Number(sizeStored);
        if ((PAGE_SIZE_OPTIONS as readonly number[]).includes(n)) setPageSize(n);
      }
    } catch {
      // ignore localStorage parse errors
    }
  }, [visibilityKey, pageSizeKey]);

  useEffect(() => {
    try {
      localStorage.setItem(visibilityKey, JSON.stringify(columnVisibility));
    } catch {
      // ignore quota errors
    }
  }, [columnVisibility, visibilityKey]);

  useEffect(() => {
    try {
      localStorage.setItem(pageSizeKey, String(pageSize));
    } catch {
      // ignore quota errors
    }
  }, [pageSize, pageSizeKey]);

  const tableQ = useQuery({
    queryKey: ["table", projectId, tableId],
    queryFn: () => api.tables.get(projectId, tableId),
  });
  const columnsQ = useQuery({
    queryKey: ["columns", projectId, tableId],
    queryFn: () => api.columns.list(projectId, tableId),
  });

  const rowsQ = useQuery({
    queryKey: ["rows", projectId, tableId, page, pageSize, filter, sort],
    queryFn: async () => {
      return api.rows.search(projectId, tableId, {
        limit: pageSize,
        offset: page * pageSize,
        ...(sort.length > 0 ? { sort } : {}),
        ...(filter ? { filter } : {}),
      });
    },
    enabled: !!columnsQ.data,
  });

  useEffect(() => {
    setRowSelection({});
  }, [page, pageSize, filter, sort, projectId, tableId]);

  const createRow = useMutation({
    mutationFn: (data: Record<string, unknown>) => api.rows.create(projectId, tableId, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rows", projectId, tableId] });
      toast.success("Satir kaydedildi");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Satir kaydedilemedi"),
  });
  const updateRow = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) =>
      api.rows.update(projectId, tableId, id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rows", projectId, tableId] });
      toast.success("Satir guncellendi");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Satir guncellenemedi"),
  });
  const deleteRow = useMutation({
    mutationFn: (id: string) => api.rows.delete(projectId, tableId, id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rows", projectId, tableId] });
      toast.success("Satir silindi");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Satir silinemedi"),
  });
  const bulkInsert = useMutation({
    mutationFn: (rows: Array<Record<string, unknown>>) =>
      api.rows.bulk(projectId, tableId, rows, true),
    onSuccess: (result) => {
      qc.invalidateQueries({ queryKey: ["rows", projectId, tableId] });
      const failed = result.failed.length;
      const inserted = result.inserted.length;
      if (failed > 0) {
        toast.warning(`${inserted} satir eklendi, ${failed} satir hata verdi`);
      } else {
        toast.success(`${inserted} satir import edildi`);
      }
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "CSV import edilemedi"),
  });
  const bulkDelete = useMutation({
    mutationFn: (ids: string[]) => api.rows.bulkDelete(projectId, tableId, ids),
    onSuccess: (result) => {
      qc.invalidateQueries({ queryKey: ["rows", projectId, tableId] });
      setRowSelection({});
      toast.success(`${result.deleted} satir silindi`);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Toplu silme basarisiz"),
  });

  const sortRef = useRef(sort);
  sortRef.current = sort;
  const deleteRowMutateRef = useRef(deleteRow.mutate);
  deleteRowMutateRef.current = deleteRow.mutate;

  const handleSort = useCallback((field: string, additive: boolean) => {
    setPage(0);
    setSort((current) => {
      const idx = current.findIndex((spec) => spec.field === field);
      if (additive) {
        if (idx < 0) return [...current, { field, dir: "asc" }];
        const dir = current[idx]!.dir;
        if (dir === "asc") {
          const next = [...current];
          next[idx] = { field, dir: "desc" };
          return next;
        }
        return current.filter((_, i) => i !== idx);
      }
      if (idx >= 0 && current.length === 1) {
        return current[0]!.dir === "asc" ? [{ field, dir: "desc" }] : [];
      }
      return [{ field, dir: "asc" }];
    });
  }, []);

  const clearSort = useCallback(() => {
    setPage(0);
    setSort([]);
  }, []);

  const tanstackColumns = useMemo<ColumnDef<Row>[]>(() => {
    if (!columnsQ.data) return [];
    const selectColumn: ColumnDef<Row> = {
      id: "_select",
      enableHiding: false,
      header: ({ table }) => (
        <input
          type="checkbox"
          aria-label="Tumunu sec"
          className="h-4 w-4 cursor-pointer accent-primary"
          checked={table.getIsAllRowsSelected()}
          ref={(el) => {
            if (el) el.indeterminate = table.getIsSomeRowsSelected();
          }}
          onChange={table.getToggleAllRowsSelectedHandler()}
        />
      ),
      cell: ({ row }) => (
        <input
          type="checkbox"
          aria-label="Satiri sec"
          className="h-4 w-4 cursor-pointer accent-primary"
          checked={row.getIsSelected()}
          onChange={row.getToggleSelectedHandler()}
          onClick={(e) => e.stopPropagation()}
        />
      ),
    };
    return [
      selectColumn,
      ...columnsQ.data.map<ColumnDef<Row>>((col: Column) => ({
        id: col.name,
        accessorKey: `data.${col.name}`,
        header: () => {
          const idx = sortRef.current.findIndex((spec) => spec.field === col.name);
          const active = idx >= 0 ? sortRef.current[idx]! : null;
          return (
            <button
              type="button"
              className="flex items-center gap-1 text-left hover:text-foreground"
              title="Tikla: bu kolona gore sirala. Shift+tikla: ek sirala / kaldir."
              onClick={(e) => handleSort(col.name, e.shiftKey)}
            >
              {col.name}
              {active && (
                <span className="flex items-center gap-0.5 text-primary">
                  <span>{active.dir === "asc" ? "▲" : "▼"}</span>
                  {sortRef.current.length > 1 && (
                    <span className="rounded bg-primary/15 px-1 text-[9px] font-semibold">
                      {idx + 1}
                    </span>
                  )}
                </span>
              )}
            </button>
          );
        },
        cell: (info: { getValue: () => unknown }) => {
          const v = info.getValue();
          if (v === null || v === undefined) {
            return <span className="text-muted-foreground">null</span>;
          }
          if (typeof v === "boolean") return v ? "true" : "false";
          if (typeof v === "object") return JSON.stringify(v);
          return String(v);
        },
      })),
      {
        id: "_actions",
        enableHiding: false,
        header: "",
        cell: ({ row }) => (
          <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
            <Button variant="ghost" size="sm" onClick={() => setEditingRow(row.original)}>
              Duzenle
            </Button>
            <Button variant="ghost" size="icon" onClick={() => setDuplicatingRow(row.original)}>
              <Copy className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                if (confirm("Satir silinsin mi?")) deleteRowMutateRef.current(row.original.id);
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        ),
      },
    ];
  }, [columnsQ.data, handleSort]);

  const tableData = rowsQ.data?.data ?? EMPTY_ROWS;

  const tbl = useReactTable({
    data: tableData,
    columns: tanstackColumns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.id,
    enableRowSelection: true,
    state: { rowSelection, columnVisibility },
    onRowSelectionChange: setRowSelection,
    onColumnVisibilityChange: setColumnVisibility,
  });

  const selectedIds = useMemo(
    () => Object.keys(rowSelection).filter((id) => rowSelection[id]),
    [rowSelection],
  );

  const meta = rowsQ.data?.meta;

  return (
    <div className="p-6">
      <Link
        to={`/projects/${projectId}`}
        className="mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3 w-3" />
        Tablolara don
      </Link>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">{tableQ.data?.name}</h2>
          <p className="text-xs text-muted-foreground">
            {meta ? `${meta.total} kayit` : "Yukleniyor..."}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setFilterOpen(true)}>
            <Filter className="h-4 w-4" />
            Filtre {filter && <span className="ml-1 text-[10px] text-primary">●</span>}
          </Button>
          <Button variant="outline" onClick={() => setColumnsOpen(true)}>
            <Columns3 className="h-4 w-4" />
            Kolonlar
          </Button>
          <Button variant="outline" onClick={() => setCsvImportOpen(true)}>
            <FileUp className="h-4 w-4" />
            CSV import
          </Button>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Yeni satir
          </Button>
        </div>
      </div>

      {sort.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-md border bg-muted/30 px-3 py-1.5 text-xs">
          <span className="text-muted-foreground">Siralama:</span>
          {sort.map((spec, i) => (
            <span
              key={spec.field}
              className="inline-flex items-center gap-1 rounded bg-card px-1.5 py-0.5"
            >
              <span className="text-[10px] text-muted-foreground">{i + 1}.</span>
              <span className="font-medium">{spec.field}</span>
              <span className="text-primary">{spec.dir === "asc" ? "▲" : "▼"}</span>
            </span>
          ))}
          <Button variant="ghost" size="sm" onClick={clearSort} className="ml-auto h-6 px-2">
            Sıralamayı temizle
          </Button>
        </div>
      )}

      {selectedIds.length > 0 && (
        <div className="mb-3 flex items-center justify-between rounded-md border bg-accent/40 px-3 py-2 text-sm">
          <span>
            <strong>{selectedIds.length}</strong> satir secili
          </span>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={() => setRowSelection({})}>
              Secimi temizle
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={bulkDelete.isPending}
              onClick={() => {
                if (
                  confirm(
                    `${selectedIds.length} satir silinecek. Bu islem geri alinamaz. Emin misin?`,
                  )
                ) {
                  bulkDelete.mutate(selectedIds);
                }
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {bulkDelete.isPending ? "Siliniyor..." : `${selectedIds.length} satiri sil`}
            </Button>
          </div>
        </div>
      )}

      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-border bg-muted/30 text-xs uppercase tracking-wide text-muted-foreground">
            {tbl.getHeaderGroups().map((g) => (
              <tr key={g.id}>
                {g.headers.map((h) => (
                  <th key={h.id} className="px-4 py-2 text-left">
                    {flexRender(h.column.columnDef.header, h.getContext())}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {tbl.getRowModel().rows.length === 0 && (
              <tr>
                <td
                  colSpan={tanstackColumns.length}
                  className="px-4 py-8 text-center text-muted-foreground"
                >
                  Kayit bulunamadi.
                </td>
              </tr>
            )}
            {tbl.getRowModel().rows.map((row) => (
              <tr
                key={row.id}
                className="cursor-pointer border-b border-border last:border-0 hover:bg-accent/40"
                onDoubleClick={() => setEditingRow(row.original)}
                title="Duzenlemek icin cift tikla"
              >
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id} className="px-4 py-2 align-top">
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
        <div className="flex items-center gap-2">
          <span>Sayfa boyutu:</span>
          <Select
            value={String(pageSize)}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(0);
            }}
            className="h-8 w-20"
          >
            {PAGE_SIZE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </Select>
        </div>
        <span>
          Sayfa {page + 1}
          {meta ? ` / ${Math.max(1, Math.ceil(meta.total / pageSize))}` : ""}
        </span>
        <div className="flex gap-1">
          <Button variant="ghost" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={!meta?.hasNext}
            onClick={() => setPage(page + 1)}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {createOpen && columnsQ.data && (
        <RowFormDialog
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          columns={columnsQ.data}
          title="Yeni satir"
          onSubmit={async (data) => {
            await createRow.mutateAsync(data);
            setCreateOpen(false);
          }}
        />
      )}
      {editingRow && columnsQ.data && (
        <RowFormDialog
          open={!!editingRow}
          onClose={() => setEditingRow(null)}
          columns={columnsQ.data}
          title="Satiri duzenle"
          initial={editingRow.data}
          onSubmit={async (data) => {
            await updateRow.mutateAsync({ id: editingRow.id, data });
            setEditingRow(null);
          }}
        />
      )}
      {duplicatingRow && columnsQ.data && (
        <RowFormDialog
          open={!!duplicatingRow}
          onClose={() => setDuplicatingRow(null)}
          columns={columnsQ.data}
          title="Satiri kopyala"
          initial={duplicatingRow.data}
          onSubmit={async (data) => {
            await createRow.mutateAsync(data);
            setDuplicatingRow(null);
          }}
        />
      )}
      {filterOpen && columnsQ.data && (
        <FilterDialog
          open={filterOpen}
          onClose={() => setFilterOpen(false)}
          columns={columnsQ.data}
          initial={filter}
          onApply={(g) => {
            setFilter(g);
            setPage(0);
            setFilterOpen(false);
          }}
        />
      )}
      {csvImportOpen && columnsQ.data && (
        <CsvImportDialog
          open={csvImportOpen}
          columns={columnsQ.data}
          importing={bulkInsert.isPending}
          onClose={() => setCsvImportOpen(false)}
          onImport={async (rows) => {
            await bulkInsert.mutateAsync(rows);
            setCsvImportOpen(false);
            setPage(0);
          }}
        />
      )}

      <Dialog
        open={columnsOpen}
        onOpenChange={setColumnsOpen}
        title="Kolon gorunurlugu"
        description="Tabloda gorunecek kolonlari sec. Tercihler kalici olarak saklanir."
      >
        <div className="space-y-2">
          <div className="flex justify-between">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => tbl.toggleAllColumnsVisible(true)}
            >
              Hepsini goster
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setColumnVisibility({})}
            >
              Sifirla
            </Button>
          </div>
          <div className="max-h-72 space-y-1 overflow-auto rounded-md border p-2">
            {tbl
              .getAllLeafColumns()
              .filter((c) => c.id !== "_select" && c.id !== "_actions")
              .map((column) => (
                <label
                  key={column.id}
                  className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 hover:bg-accent/40"
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4 cursor-pointer accent-primary"
                    checked={column.getIsVisible()}
                    onChange={column.getToggleVisibilityHandler()}
                  />
                  <span className="text-sm">{column.id}</span>
                </label>
              ))}
          </div>
        </div>
        <div className="mt-4 flex justify-end">
          <Button onClick={() => setColumnsOpen(false)}>Tamam</Button>
        </div>
      </Dialog>
    </div>
  );
}

function RowFormDialog({
  open,
  onClose,
  columns,
  title,
  initial,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  columns: Column[];
  title: string;
  initial?: Record<string, unknown>;
  onSubmit: (data: Record<string, unknown>) => Promise<void>;
}) {
  const [values, setValues] = useState<Record<string, string>>(() => {
    const initVals: Record<string, string> = {};
    for (const c of columns) {
      const v = initial?.[c.name];
      if (v === undefined || v === null) initVals[c.name] = "";
      else if (typeof v === "object") initVals[c.name] = JSON.stringify(v);
      else initVals[c.name] = String(v);
    }
    return initVals;
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <Dialog open={open} onOpenChange={onClose} title={title}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          setSubmitting(true);
          try {
            const data: Record<string, unknown> = {};
            for (const c of columns) {
              const raw = values[c.name];
              if (raw === undefined || raw === "") {
                if (c.nullable) data[c.name] = null;
                continue;
              }
              if (c.type === "int" || c.type === "bigint" || c.type === "decimal") {
                const n = Number(raw);
                if (Number.isNaN(n)) throw new Error(`${c.name} sayisal olmali`);
                data[c.name] = n;
              } else if (c.type === "bool") {
                data[c.name] = raw === "true" || raw === "1";
              } else if (c.type === "json") {
                data[c.name] = JSON.parse(raw);
              } else {
                data[c.name] = raw;
              }
            }
            await onSubmit(data);
          } catch (err) {
            setError(err instanceof Error ? err.message : "Hata");
          } finally {
            setSubmitting(false);
          }
        }}
        className="space-y-3"
      >
        <div className="max-h-[60vh] space-y-3 overflow-auto pr-1">
          {columns.map((c) => (
            <div key={c.id} className="space-y-1">
              <Label>
                {c.name}
                <span className="ml-1 text-xs text-muted-foreground">
                  ({c.type}
                  {c.nullable ? "" : ", required"})
                </span>
              </Label>
              {c.type === "bool" ? (
                <Select
                  value={values[c.name] ?? ""}
                  onChange={(e) => setValues({ ...values, [c.name]: e.target.value })}
                >
                  <option value="">(null)</option>
                  <option value="true">true</option>
                  <option value="false">false</option>
                </Select>
              ) : c.type === "text" || c.type === "json" ? (
                <Textarea
                  value={values[c.name] ?? ""}
                  onChange={(e) => setValues({ ...values, [c.name]: e.target.value })}
                />
              ) : (
                <Input
                  value={values[c.name] ?? ""}
                  onChange={(e) => setValues({ ...values, [c.name]: e.target.value })}
                />
              )}
            </div>
          ))}
        </div>
        {error && (
          <div className="text-sm text-destructive">{error}</div>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Iptal
          </Button>
          <Button type="submit" disabled={submitting}>
            Kaydet
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function CsvImportDialog({
  open,
  columns,
  importing,
  onClose,
  onImport,
}: {
  open: boolean;
  columns: Column[];
  importing: boolean;
  onClose: () => void;
  onImport: (rows: Array<Record<string, unknown>>) => Promise<void>;
}) {
  const [fileName, setFileName] = useState("");
  const [csvText, setCsvText] = useState("");

  const parsedState = useMemo((): { parsed: ParsedCsv; error: string | null } => {
    if (!csvText.trim()) return { parsed: { headers: [], rows: [] }, error: null };
    try {
      return { parsed: parseCsv(csvText), error: null };
    } catch (err) {
      return {
        parsed: { headers: [], rows: [] },
        error: err instanceof Error ? err.message : "CSV okunamadi",
      };
    }
  }, [csvText]);
  const parsed = parsedState.parsed;

  const preparedState = useMemo((): {
    rows: Array<Record<string, unknown>>;
    error: string | null;
  } => {
    if (parsed.headers.length === 0) return { rows: [], error: null };
    try {
      return { rows: csvToRows(parsed, columns), error: null };
    } catch (err) {
      return {
        rows: [],
        error: err instanceof Error ? err.message : "CSV donusturulemedi",
      };
    }
  }, [parsed, columns]);
  const preparedRows = preparedState.rows;
  const parseError = parsedState.error ?? preparedState.error;

  const matchedHeaders = parsed.headers.filter((header) =>
    columns.some((column) => column.name === header),
  );
  const missingRequiredColumns = columns
    .filter((column) => !column.nullable && !column.defaultValue && !parsed.headers.includes(column.name))
    .map((column) => column.name);

  return (
    <Dialog
      open={open}
      onOpenChange={onClose}
      title="CSV import"
      description="Ilk satir baslik kabul edilir. Basliklar tablo kolon adlariyla eslesmelidir."
      className="max-w-3xl"
    >
      <div className="space-y-4">
        <div className="space-y-2">
          <Label>CSV dosyasi</Label>
          <Input
            type="file"
            accept=".csv,text/csv"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              setFileName(file.name);
              setCsvText(await file.text());
            }}
          />
          {fileName && (
            <p className="text-xs text-muted-foreground">{fileName}</p>
          )}
        </div>

        {parsed.headers.length > 0 && (
          <div className="rounded-md border border-border p-3 text-sm">
            <div className="mb-2 font-medium">Eslesen kolonlar</div>
            <div className="flex flex-wrap gap-2">
              {parsed.headers.map((header) => {
                const matched = matchedHeaders.includes(header);
                return (
                  <span
                    key={header}
                    className={
                      matched
                        ? "rounded bg-accent px-2 py-1 text-xs"
                        : "rounded border border-border px-2 py-1 text-xs text-muted-foreground"
                    }
                  >
                    {header}
                    {!matched ? " (atlanacak)" : ""}
                  </span>
                );
              })}
            </div>
            {missingRequiredColumns.length > 0 && (
              <p className="mt-2 text-xs text-destructive">
                Eksik zorunlu kolonlar: {missingRequiredColumns.join(", ")}
              </p>
            )}
          </div>
        )}

        {preparedRows.length > 0 && (
          <div className="overflow-auto rounded-md border border-border">
            <table className="w-full text-xs">
              <thead className="bg-muted/30 text-muted-foreground">
                <tr>
                  {matchedHeaders.map((header) => (
                    <th key={header} className="px-3 py-2 text-left">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {preparedRows.slice(0, CSV_PREVIEW_LIMIT).map((row, index) => (
                  <tr key={index} className="border-t border-border">
                    {matchedHeaders.map((header) => (
                      <td key={header} className="px-3 py-2">
                        {row[header] === null || row[header] === undefined
                          ? "null"
                          : typeof row[header] === "object"
                            ? JSON.stringify(row[header])
                            : String(row[header])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {preparedRows.length > CSV_PREVIEW_LIMIT && (
          <p className="text-xs text-muted-foreground">
            Ilk {CSV_PREVIEW_LIMIT} satir gosteriliyor. Toplam {preparedRows.length} satir import edilecek.
          </p>
        )}

        {parseError && (
          <div className="rounded-md border border-destructive bg-destructive/10 p-3 text-sm text-destructive">
            {parseError}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Iptal
          </Button>
          <Button
            type="button"
            disabled={importing || preparedRows.length === 0 || !!parseError}
            onClick={() => onImport(preparedRows)}
          >
            {importing ? "Import ediliyor..." : `${preparedRows.length} satiri import et`}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

function FilterDialog({
  open,
  onClose,
  columns,
  initial,
  onApply,
}: {
  open: boolean;
  onClose: () => void;
  columns: Column[];
  initial: FilterGroup | null;
  onApply: (g: FilterGroup | null) => void;
}) {
  const [logic, setLogic] = useState<"and" | "or">(initial?.logic ?? "and");
  type Cond = { field: string; op: string; value: string };
  const [conditions, setConditions] = useState<Cond[]>(() => {
    if (initial && initial.conditions.length > 0) {
      return initial.conditions
        .filter((c): c is FilterCondition => "field" in c)
        .map((c) => ({
          field: c.field,
          op: c.op,
          value: c.value !== undefined && c.value !== null ? String(c.value) : "",
        }));
    }
    return [{ field: columns[0]?.name ?? "", op: "contains", value: "" }];
  });

  return (
    <Dialog open={open} onOpenChange={onClose} title="Filtre" description="Cok kosullu arama">
      <div className="space-y-3">
        <div className="flex items-center gap-3 text-sm">
          <span>Mantik:</span>
          <Select value={logic} onChange={(e) => setLogic(e.target.value as "and" | "or")} className="w-32">
            <option value="and">AND</option>
            <option value="or">OR</option>
          </Select>
        </div>
        <div className="space-y-2">
          {conditions.map((cond, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <Select
                value={cond.field}
                onChange={(e) =>
                  setConditions(conditions.map((c, idx) => (idx === i ? { ...c, field: e.target.value } : c)))
                }
                className="w-40"
              >
                {columns.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </Select>
              <Select
                value={cond.op}
                onChange={(e) =>
                  setConditions(conditions.map((c, idx) => (idx === i ? { ...c, op: e.target.value } : c)))
                }
                className="w-32"
              >
                <option value="eq">=</option>
                <option value="ne">≠</option>
                <option value="contains">contains</option>
                <option value="startsWith">startsWith</option>
                <option value="endsWith">endsWith</option>
                <option value="gt">{">"}</option>
                <option value="gte">{">="}</option>
                <option value="lt">{"<"}</option>
                <option value="lte">{"<="}</option>
                <option value="isNull">isNull</option>
                <option value="isNotNull">isNotNull</option>
              </Select>
              {cond.op !== "isNull" && cond.op !== "isNotNull" && (
                <Input
                  className="flex-1 min-w-32"
                  placeholder="deger"
                  value={cond.value}
                  onChange={(e) =>
                    setConditions(
                      conditions.map((c, idx) =>
                        idx === i ? { ...c, value: e.target.value } : c,
                      ),
                    )
                  }
                />
              )}
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setConditions(conditions.filter((_, idx) => idx !== i))}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            setConditions([
              ...conditions,
              { field: columns[0]?.name ?? "", op: "contains", value: "" },
            ])
          }
        >
          <Plus className="h-3 w-3" />
          Kosul ekle
        </Button>
      </div>
      <div className="mt-4 flex justify-between gap-2">
        <Button variant="ghost" onClick={() => onApply(null)}>
          Filtreyi temizle
        </Button>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onClose}>
            Iptal
          </Button>
          <Button
            onClick={() =>
              onApply({
                logic,
                conditions: conditions
                  .filter((c) => c.field)
                  .map((c) => {
                    const isNullOp = c.op === "isNull" || c.op === "isNotNull";
                    const condition: { field: string; op: string; value?: unknown } = {
                      field: c.field,
                      op: c.op,
                    };
                    if (!isNullOp) condition.value = c.value;
                    return condition as { field: string; op: typeof c.op extends string ? "eq" : never };
                  }) as unknown as FilterGroup["conditions"],
              })
            }
          >
            Uygula
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
