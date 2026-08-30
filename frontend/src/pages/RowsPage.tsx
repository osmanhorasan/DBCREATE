import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type ColumnSizingState,
  type RowSelectionState,
  type Table as ReactTableInstance,
  type VisibilityState,
} from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useApi } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "@/i18n/useT";
import { useFormatNumber } from "@/i18n/format";
import { DataTableSkeleton } from "@/components/skeletons";
import {
  defaultOpFor,
  findColumnType,
  inputKindFor,
  opsForType,
  OP_LABEL,
  type FilterOp,
} from "@/lib/filterOps";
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

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100, 200, 500, 1000] as const;
const DEFAULT_PAGE_SIZE = 25;
const CSV_PREVIEW_LIMIT = 5;
const EMPTY_ROWS: Row[] = [];
const ROW_HEIGHT_PX = 36;
const VIRTUAL_THRESHOLD = 50;
const VIRTUAL_VIEWPORT_HEIGHT = 560;

type ParsedCsv = {
  headers: string[];
  rows: string[][];
};

type EditingCell = {
  rowId: string;
  columnName: string;
} | null;

function detectDelimiter(text: string): "," | "\t" | ";" {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const tabs = (firstLine.match(/\t/g) ?? []).length;
  const semis = (firstLine.match(/;/g) ?? []).length;
  const commas = (firstLine.match(/,/g) ?? []).length;
  if (tabs >= commas && tabs >= semis && tabs > 0) return "\t";
  if (semis > commas && semis > 0) return ";";
  return ",";
}

function parseCsv(text: string, delimiter: string = ","): ParsedCsv {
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
    if (char === delimiter && !inQuotes) {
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

function isInlineEditableColumn(column: Column): boolean {
  return column.type !== "json";
}

function formatCellValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function coerceInlineValue(column: Column, raw: string): unknown {
  if (raw === "") {
    if (column.nullable) return null;
    throw new Error(`${column.name} bos olamaz`);
  }
  if (column.type === "int" || column.type === "bigint" || column.type === "decimal") {
    const numberValue = Number(raw);
    if (Number.isNaN(numberValue)) throw new Error(`${column.name} sayisal olmali`);
    return numberValue;
  }
  if (column.type === "bool") {
    if (raw === "true") return true;
    if (raw === "false") return false;
    throw new Error(`${column.name} boolean olmali`);
  }
  return raw;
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
        throw new Error(`Satir ${rowIndex + 2}: ${message}`, { cause: err });
      }
    }
    return data;
  });
}

function detectFormat(
  text: string,
  fileName: string,
): "csv" | "json" {
  if (fileName.toLowerCase().endsWith(".json")) return "json";
  const trimmed = text.trim();
  if (trimmed.length === 0) return "csv";
  const first = trimmed[0];
  if (first === "[" || first === "{") return "json";
  return "csv";
}

function parseJsonItems(text: string): Array<Record<string, unknown>> {
  const data = JSON.parse(text);
  if (Array.isArray(data)) {
    return data
      .filter((item): item is Record<string, unknown> => item != null && typeof item === "object" && !Array.isArray(item));
  }
  if (data && typeof data === "object" && !Array.isArray(data)) {
    return [data as Record<string, unknown>];
  }
  throw new Error("JSON bir nesne ya da nesne dizisi olmali.");
}

function getJsonHeaders(items: Array<Record<string, unknown>>): string[] {
  const set = new Set<string>();
  for (const item of items) {
    for (const key of Object.keys(item)) set.add(key);
  }
  return [...set];
}

function coerceJsonValue(column: Column, raw: unknown): unknown {
  if (raw === undefined) return undefined;
  if (raw === null) return column.nullable ? null : undefined;
  if (column.type === "int" || column.type === "bigint" || column.type === "decimal") {
    if (typeof raw === "number") return raw;
    const numberValue = Number(String(raw).trim());
    if (Number.isNaN(numberValue)) {
      throw new Error(`${column.name} sayisal olmali: ${String(raw)}`);
    }
    return numberValue;
  }
  if (column.type === "bool") {
    if (typeof raw === "boolean") return raw;
    const normalized = String(raw).toLowerCase().trim();
    if (["true", "1", "yes", "evet"].includes(normalized)) return true;
    if (["false", "0", "no", "hayir", "hayır"].includes(normalized)) return false;
    throw new Error(`${column.name} boolean olmali: ${String(raw)}`);
  }
  if (column.type === "json") {
    if (typeof raw === "string") {
      try {
        return JSON.parse(raw);
      } catch {
        return raw;
      }
    }
    return raw;
  }
  if (typeof raw === "object") return JSON.stringify(raw);
  return String(raw);
}

function jsonToRows(
  items: Array<Record<string, unknown>>,
  columns: Column[],
): { headers: string[]; rows: Array<Record<string, unknown>> } {
  const columnByName = new Map(columns.map((column) => [column.name, column]));
  const headers = getJsonHeaders(items);
  const matchedHeaders = headers.filter((header) => columnByName.has(header));
  if (matchedHeaders.length === 0) {
    throw new Error("JSON anahtarlari tablo kolonlariyla eslesmiyor.");
  }

  const rows = items.map((item, index) => {
    const data: Record<string, unknown> = {};
    for (const header of matchedHeaders) {
      const column = columnByName.get(header);
      if (!column) continue;
      try {
        const value = coerceJsonValue(column, item[header]);
        if (value !== undefined) data[column.name] = value;
      } catch (err) {
        const message = err instanceof Error ? err.message : "Bilinmeyen parse hatasi";
        throw new Error(`Kayit ${index + 1}: ${message}`, { cause: err });
      }
    }
    return data;
  });

  return { headers, rows };
}

export function RowsPage() {
  const { projectId = "", tableId = "" } = useParams<{ projectId: string; tableId: string }>();
  const api = useApi();
  const qc = useQueryClient();
  const t = useT();
  const formatNumber = useFormatNumber();
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [filter, setFilter] = useState<FilterGroup | null>(null);
  const [sort, setSort] = useState<SortSpec>([]);
  const [cursors, setCursors] = useState<Record<number, string>>({});
  const [createOpen, setCreateOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<Row | null>(null);
  const [duplicatingRow, setDuplicatingRow] = useState<Row | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [csvImportOpen, setCsvImportOpen] = useState(false);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [editingCell, setEditingCell] = useState<EditingCell>(null);
  const [inlineSaving, setInlineSaving] = useState(false);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const [columnSizing, setColumnSizing] = useState<ColumnSizingState>({});

  useEffect(() => {
    try {
      localStorage.setItem(`dbcreate.firstHour.rows.${projectId}`, "1");
    } catch {
      // ignore
    }
  }, [projectId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key.toLowerCase() !== "n") return;
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName?.toLowerCase();
      if (
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        el?.isContentEditable
      ) {
        return;
      }
      e.preventDefault();
      setCreateOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const visibilityKey = `dbcreate.cols.${projectId}.${tableId}`;
  const pageSizeKey = `dbcreate.pageSize.${projectId}.${tableId}`;
  const sizingKey = `dbcreate.colSize.${projectId}.${tableId}`;

  useEffect(() => {
    try {
      const stored = localStorage.getItem(visibilityKey);
      if (stored) setColumnVisibility(JSON.parse(stored));
      const sizeStored = localStorage.getItem(pageSizeKey);
      if (sizeStored) {
        const n = Number(sizeStored);
        if ((PAGE_SIZE_OPTIONS as readonly number[]).includes(n)) setPageSize(n);
      }
      const sizingStored = localStorage.getItem(sizingKey);
      if (sizingStored) setColumnSizing(JSON.parse(sizingStored));
    } catch {
      // ignore localStorage parse errors
    }
  }, [visibilityKey, pageSizeKey, sizingKey]);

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

  useEffect(() => {
    try {
      localStorage.setItem(sizingKey, JSON.stringify(columnSizing));
    } catch {
      // ignore quota errors
    }
  }, [columnSizing, sizingKey]);

  const tableQ = useQuery({
    queryKey: ["table", projectId, tableId],
    queryFn: () => api.tables.get(projectId, tableId),
  });
  const columnsQ = useQuery({
    queryKey: ["columns", projectId, tableId],
    queryFn: () => api.columns.list(projectId, tableId),
  });

  const cursor = page > 0 ? cursors[page - 1] : undefined;

  const rowsQ = useQuery({
    queryKey: ["rows", projectId, tableId, page, pageSize, filter, sort, cursor],
    queryFn: async () => {
      const result = await api.rows.search(projectId, tableId, {
        limit: pageSize,
        offset: cursor ? 0 : page * pageSize,
        cursor,
        ...(sort.length > 0 ? { sort } : {}),
        ...(filter ? { filter } : {}),
      });
      return result;
    },
    enabled: !!columnsQ.data,
  });

  useEffect(() => {
    setRowSelection({});
  }, [page, pageSize, filter, sort, projectId, tableId]);

  useEffect(() => {
    const nextCursor = rowsQ.data?.meta?.nextCursor;
    if (nextCursor) {
      setCursors((prev) => ({ ...prev, [page]: nextCursor }));
    }
  }, [rowsQ.data?.meta?.nextCursor, page]);

  useEffect(() => {
    setPage(0);
    setCursors({});
  }, [filter, sort, pageSize]);

  const createRow = useMutation({
    mutationFn: (data: Record<string, unknown>) => api.rows.create(projectId, tableId, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rows", projectId, tableId] });
      toast.success(t("rows.toast.created"));
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : t("rows.toast.createError")),
  });
  const updateRow = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) =>
      api.rows.update(projectId, tableId, id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rows", projectId, tableId] });
      toast.success(t("rows.toast.updated"));
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : t("rows.toast.updateError")),
  });
  const deleteRow = useMutation({
    mutationFn: (id: string) => api.rows.delete(projectId, tableId, id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rows", projectId, tableId] });
      toast.success(t("rows.toast.deleted"));
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : t("rows.toast.deleteError")),
  });
  const bulkInsert = useMutation({
    mutationFn: (rows: Array<Record<string, unknown>>) =>
      api.rows.bulk(projectId, tableId, rows, true),
    onSuccess: (result) => {
      qc.invalidateQueries({ queryKey: ["rows", projectId, tableId] });
      const failed = result.failed.length;
      const inserted = result.inserted.length;
      if (failed > 0) {
        toast.warning(t("rows.toast.bulkPartial", { inserted, failed }));
      } else {
        toast.success(t("rows.toast.bulkInserted", { inserted }));
      }
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : t("rows.toast.bulkImportError")),
  });
  const bulkDelete = useMutation({
    mutationFn: (ids: string[]) => api.rows.bulkDelete(projectId, tableId, ids),
    onSuccess: (result) => {
      qc.invalidateQueries({ queryKey: ["rows", projectId, tableId] });
      setRowSelection({});
      toast.success(t("rows.toast.bulkDeleted", { count: result.deleted }));
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : t("rows.toast.bulkDeleteError")),
  });

  const sortRef = useRef(sort);
  sortRef.current = sort;
  const editingCellRef = useRef(editingCell);
  editingCellRef.current = editingCell;
  const inlineSavingRef = useRef(inlineSaving);
  inlineSavingRef.current = inlineSaving;
  const updateRowMutateRef = useRef(updateRow.mutateAsync);
  updateRowMutateRef.current = updateRow.mutateAsync;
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

  const saveInlineCell = useCallback(async (row: Row, column: Column, raw: string) => {
    setInlineSaving(true);
    try {
      const value = coerceInlineValue(column, raw);
      await updateRowMutateRef.current({ id: row.id, data: { [column.name]: value } });
      setEditingCell(null);
    } finally {
      setInlineSaving(false);
    }
  }, []);

  const tanstackColumns = useMemo<ColumnDef<Row>[]>(() => {
    if (!columnsQ.data) return [];
    const selectColumn: ColumnDef<Row> = {
      id: "_select",
      enableHiding: false,
      enableResizing: false,
      size: 36,
      minSize: 36,
      maxSize: 36,
      header: ({ table }) => (
        <input
          type="checkbox"
          aria-label={t("rows.selectAll")}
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
          aria-label={t("rows.selectRow")}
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
              title={t("rows.sortTitle")}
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
        cell: ({ row, getValue }) => {
          const active =
            editingCellRef.current?.rowId === row.original.id &&
            editingCellRef.current.columnName === col.name;
          if (active) {
            return (
              <InlineCellEditor
                column={col}
                initialValue={row.original.data[col.name]}
                saving={inlineSavingRef.current}
                onCancel={() => setEditingCell(null)}
                onSave={(raw) => saveInlineCell(row.original, col, raw)}
              />
            );
          }

          const v = getValue();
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
        enableResizing: false,
        size: 140,
        minSize: 120,
        maxSize: 200,
        header: "",
        cell: ({ row }) => (
          <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
            <Button variant="ghost" size="sm" onClick={() => setEditingRow(row.original)}>
              {t("rows.row.edit")}
            </Button>
            <Button variant="ghost" size="icon" onClick={() => setDuplicatingRow(row.original)}>
              <Copy className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                if (confirm(t("rows.row.deleteConfirm"))) deleteRowMutateRef.current(row.original.id);
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        ),
      },
    ];
  }, [columnsQ.data, handleSort, t, saveInlineCell]);

  const tableData = rowsQ.data?.data ?? EMPTY_ROWS;

  // TanStack table hooks are not yet React Compiler compatible.
  // eslint-disable-next-line react-hooks/incompatible-library
  const tbl = useReactTable({
    data: tableData,
    columns: tanstackColumns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.id,
    enableRowSelection: true,
    enableColumnResizing: true,
    columnResizeMode: "onChange",
    defaultColumn: { size: 180, minSize: 80, maxSize: 720 },
    state: { rowSelection, columnVisibility, columnSizing },
    onRowSelectionChange: setRowSelection,
    onColumnVisibilityChange: setColumnVisibility,
    onColumnSizingChange: setColumnSizing,
  });

  const resetColumnSizing = useCallback(() => setColumnSizing({}), []);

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
        {t("rows.back")}
      </Link>
      <div className="sticky top-0 z-10 mb-4 flex items-center justify-between bg-background/95 py-2 backdrop-blur-sm">
        <div>
          <h2 className="text-xl font-semibold">{tableQ.data?.name}</h2>
          <p className="text-xs text-muted-foreground">
            {meta ? t("rows.recordCount", { count: formatNumber(meta.total ?? 0) }) : t("common.loading")}
          </p>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={() => setFilterOpen(true)}>
            <Filter className="h-4 w-4" />
            {t("rows.filter")} {filter && <span className="ml-1 text-[10px] text-primary">●</span>}
          </Button>
          {filter && (
            <Button variant="ghost" size="sm" onClick={() => setFilter(null)}>
              {t("rows.filter.clear")}
            </Button>
          )}
          <Button variant="outline" onClick={() => setColumnsOpen(true)}>
            <Columns3 className="h-4 w-4" />
            {t("rows.columns")}
          </Button>
          <Button variant="outline" onClick={() => setCsvImportOpen(true)}>
            <FileUp className="h-4 w-4" />
            {t("rows.bulkAdd")}
          </Button>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            {t("rows.newRow")}
          </Button>
        </div>
      </div>

      {sort.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-md border bg-muted/30 px-3 py-1.5 text-xs">
          <span className="text-muted-foreground">{t("rows.sort.label")}</span>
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
            {t("rows.sort.clear")}
          </Button>
        </div>
      )}

      {selectedIds.length > 0 && (
        <div className="mb-3 flex items-center justify-between rounded-md border bg-accent/40 px-3 py-2 text-sm">
          <span>
            {t("rows.selected", { count: selectedIds.length })}
          </span>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={() => setRowSelection({})}>
              {t("rows.selection.clear")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={bulkDelete.isPending}
              onClick={() => {
                if (
                  confirm(
                    t("rows.bulkDelete.confirm", { count: selectedIds.length }),
                  )
                ) {
                  bulkDelete.mutate(selectedIds);
                }
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {bulkDelete.isPending
                ? t("rows.bulkDelete.deleting")
                : t("rows.bulkDelete.button", { count: selectedIds.length })}
            </Button>
          </div>
        </div>
      )}

      {(rowsQ.isLoading || columnsQ.isLoading) && (
        <DataTableSkeleton rows={Math.max(6, pageSize / 4)} columns={6} />
      )}

      {!(rowsQ.isLoading || columnsQ.isLoading) && (
        <DataTableBody
          table={tbl}
          columns={columnsQ.data ?? []}
          columnCount={tanstackColumns.length}
          emptyLabel={t("rows.noRows")}
          emptyAction={
            <Button className="mt-3" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              {t("rows.empty.add")}
            </Button>
          }
          editHint={t("rows.editHint")}
          resizeTitle={t("rows.resizeTitle")}
          onRowEdit={(row) => setEditingRow(row)}
          onCellEdit={(rowId, columnName) => setEditingCell({ rowId, columnName })}
        />
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
        <div className="flex items-center gap-2">
          <span>{t("rows.pageSize")}</span>
          <Select
            value={String(pageSize)}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(0);
              setCursors({});
            }}
            className="h-8 w-20"
          >
            {PAGE_SIZE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </Select>
          {Object.keys(columnSizing).length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-8 px-2 text-xs"
              onClick={resetColumnSizing}
              title={t("rows.resetWidths")}
            >
              {t("rows.resetWidths")}
            </Button>
          )}
        </div>
        <span>
          {t("rows.page", { page: formatNumber(page + 1) })}
          {meta && meta.total != null ? ` / ${formatNumber(Math.max(1, Math.ceil(meta.total / pageSize)))}` : ""}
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
          title={t("rows.dialog.create")}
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
          title={t("rows.dialog.edit")}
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
          title={t("rows.dialog.copy")}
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
        title={t("rows.visibility.title")}
        description={t("rows.visibility.description")}
      >
        <div className="space-y-2">
          <div className="flex justify-between">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => tbl.toggleAllColumnsVisible(true)}
            >
              {t("rows.visibility.showAll")}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setColumnVisibility({})}
            >
              {t("rows.visibility.reset")}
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
          <Button onClick={() => setColumnsOpen(false)}>{t("rows.visibility.done")}</Button>
        </div>
      </Dialog>
    </div>
  );
}

type DataTableBodyProps = {
  table: ReactTableInstance<Row>;
  columns: Column[];
  columnCount: number;
  emptyLabel: string;
  emptyAction?: ReactNode;
  editHint: string;
  resizeTitle: string;
  onRowEdit: (row: Row) => void;
  onCellEdit: (rowId: string, columnName: string) => void;
};

function DataTableBody({
  table,
  columns,
  columnCount,
  emptyLabel,
  emptyAction,
  editHint,
  resizeTitle,
  onRowEdit,
  onCellEdit,
}: DataTableBodyProps) {
  const tableRows = table.getRowModel().rows;
  const headerGroups = table.getHeaderGroups();
  const tableWidth = table.getCenterTotalSize();
  const useVirtual = tableRows.length > VIRTUAL_THRESHOLD;
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // TanStack virtualizer hook is intentionally used outside compiler memoization.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: useVirtual ? tableRows.length : 0,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT_PX,
    overscan: 12,
  });

  const renderHeader = (
    <thead
      className={
        "border-b border-border bg-muted/30 text-xs uppercase tracking-wide text-muted-foreground " +
        (useVirtual ? "sticky top-0 z-10" : "")
      }
    >
      {headerGroups.map((g) => (
        <tr key={g.id}>
          {g.headers.map((h) => (
            <th
              key={h.id}
              className="group relative bg-muted/30 px-4 py-2 text-left"
              style={{ width: h.getSize() }}
            >
              <div className="truncate">
                {flexRender(h.column.columnDef.header, h.getContext())}
              </div>
              {h.column.getCanResize() && (
                <div
                  onMouseDown={h.getResizeHandler()}
                  onTouchStart={h.getResizeHandler()}
                  onDoubleClick={() => h.column.resetSize()}
                  title={resizeTitle}
                  className={
                    "absolute right-0 top-0 z-10 h-full w-1.5 cursor-col-resize touch-none select-none bg-transparent transition-colors group-hover:bg-border " +
                    (h.column.getIsResizing() ? "bg-primary" : "")
                  }
                />
              )}
            </th>
          ))}
        </tr>
      ))}
    </thead>
  );

  const renderCell = (
    row: ReturnType<typeof table.getRowModel>["rows"][number],
  ) => (
    <tr
      key={row.id}
      className="cursor-pointer border-b border-border last:border-0 hover:bg-accent/40"
      onDoubleClick={() => onRowEdit(row.original)}
      title={editHint}
      style={useVirtual ? { height: ROW_HEIGHT_PX } : undefined}
    >
      {row.getVisibleCells().map((cell) => (
        <td
          key={cell.id}
          className="overflow-hidden truncate px-4 py-2 align-top"
          style={{ width: cell.column.getSize() }}
          onDoubleClick={(e) => {
            const column = columns.find((c) => c.name === cell.column.id);
            if (!column || !isInlineEditableColumn(column)) return;
            e.stopPropagation();
            onCellEdit(row.original.id, column.name);
          }}
          title={(() => {
            const v = cell.getValue();
            if (v === null || v === undefined) return "";
            if (typeof v === "object") return JSON.stringify(v);
            return String(v);
          })()}
        >
          {flexRender(cell.column.columnDef.cell, cell.getContext())}
        </td>
      ))}
    </tr>
  );

  if (!useVirtual) {
    return (
      <Card className="overflow-x-auto">
        <table
          className="text-sm"
          style={{ tableLayout: "fixed", width: tableWidth }}
        >
          {renderHeader}
          <tbody>
            {tableRows.length === 0 && (
              <tr>
                <td
                  colSpan={columnCount}
                  className="px-4 py-8 text-center text-muted-foreground"
                >
                  <p>{emptyLabel}</p>
                  {emptyAction}
                </td>
              </tr>
            )}
            {tableRows.map((row) => renderCell(row))}
          </tbody>
        </table>
      </Card>
    );
  }

  const virtualItems = virtualizer.getVirtualItems();
  const totalSize = virtualizer.getTotalSize();
  const paddingTop = virtualItems.length > 0 ? virtualItems[0].start : 0;
  const paddingBottom =
    virtualItems.length > 0
      ? totalSize - virtualItems[virtualItems.length - 1].end
      : 0;

  return (
    <Card className="p-0">
      <div
        ref={scrollRef}
        className="overflow-auto"
        style={{ maxHeight: VIRTUAL_VIEWPORT_HEIGHT }}
      >
        <table
          className="text-sm"
          style={{ tableLayout: "fixed", width: tableWidth }}
        >
          {renderHeader}
          <tbody>
            {paddingTop > 0 && (
              <tr style={{ height: paddingTop }} aria-hidden>
                <td colSpan={columnCount} />
              </tr>
            )}
            {virtualItems.map((vRow) => {
              const row = tableRows[vRow.index];
              if (!row) return null;
              return renderCell(row);
            })}
            {paddingBottom > 0 && (
              <tr style={{ height: paddingBottom }} aria-hidden>
                <td colSpan={columnCount} />
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function InlineCellEditor({
  column,
  initialValue,
  saving,
  onCancel,
  onSave,
}: {
  column: Column;
  initialValue: unknown;
  saving: boolean;
  onCancel: () => void;
  onSave: (raw: string) => Promise<void>;
}) {
  const t = useT();
  const [value, setValue] = useState(() => formatCellValue(initialValue));
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    try {
      await onSave(value);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("rows.inline.saveError"));
    }
  };

  return (
    <div
      className="min-w-48 space-y-1"
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {column.type === "bool" ? (
        <Select
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="h-8"
        >
          {column.nullable && <option value="">null</option>}
          <option value="true">true</option>
          <option value="false">false</option>
        </Select>
      ) : (
        <Input
          autoFocus
          type={column.type === "int" || column.type === "bigint" || column.type === "decimal" ? "number" : "text"}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void submit();
            }
            if (e.key === "Escape") {
              e.preventDefault();
              onCancel();
            }
          }}
          className="h-8"
        />
      )}
      {error && <div className="whitespace-normal text-xs text-destructive">{error}</div>}
      <div className="flex justify-end gap-1">
        <Button type="button" variant="ghost" size="sm" className="h-6 px-2" onClick={onCancel} disabled={saving}>
          {t("common.cancel")}
        </Button>
        <Button type="button" size="sm" className="h-6 px-2" onClick={() => void submit()} disabled={saving}>
          {saving ? "..." : t("common.save")}
        </Button>
      </div>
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
  const t = useT();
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
                  {c.nullable ? "" : `, ${t("rows.form.required")}`})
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
            {t("common.cancel")}
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? t("common.saving") : t("common.save")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

type ImportMode = "file" | "paste";
type DelimiterChoice = "auto" | "," | "\t" | ";";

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
  const t = useT();
  const [mode, setMode] = useState<ImportMode>("file");
  const [fileName, setFileName] = useState("");
  const [csvText, setCsvText] = useState("");
  const [delimiterChoice, setDelimiterChoice] = useState<DelimiterChoice>("auto");

  const format = useMemo(
    () => detectFormat(csvText, fileName),
    [csvText, fileName],
  );

  const effectiveDelimiter =
    delimiterChoice === "auto" ? detectDelimiter(csvText) : delimiterChoice;

  const parsed = useMemo(() => {
    if (!csvText.trim()) {
      return {
        headers: [] as string[],
        preparedRows: [] as Array<Record<string, unknown>>,
        error: null as string | null,
      };
    }
    try {
      if (format === "json") {
        const items = parseJsonItems(csvText);
        if (items.length === 0) {
          return {
            headers: [],
            preparedRows: [],
            error: t("rows.import.json.empty"),
          };
        }
        const { headers, rows } = jsonToRows(items, columns);
        return { headers, preparedRows: rows, error: null };
      }
      const parsedCsv = parseCsv(csvText, effectiveDelimiter);
      if (parsedCsv.headers.length === 0) {
        return { headers: [], preparedRows: [], error: null };
      }
      const rows = csvToRows(parsedCsv, columns);
      return { headers: parsedCsv.headers, preparedRows: rows, error: null };
    } catch (err) {
      const isJsonParse =
        format === "json" && err instanceof SyntaxError;
      return {
        headers: [],
        preparedRows: [],
        error: isJsonParse
          ? t("rows.import.json.invalid")
          : err instanceof Error
            ? err.message
            : format === "json"
              ? t("rows.import.convertError")
              : t("rows.import.parseError"),
      };
    }
  }, [csvText, effectiveDelimiter, columns, format, t]);

  const preparedRows = parsed.preparedRows;
  const parseError = parsed.error;

  const matchedHeaders = parsed.headers.filter((header) =>
    columns.some((column) => column.name === header),
  );
  const missingRequiredColumns = columns
    .filter(
      (column) =>
        !column.nullable &&
        !column.defaultValue &&
        !parsed.headers.includes(column.name),
    )
    .map((column) => column.name);

  const delimiterLabel =
    effectiveDelimiter === "\t" ? "TAB" : effectiveDelimiter === ";" ? ";" : ",";

  return (
    <Dialog
      open={open}
      onOpenChange={onClose}
      title={t("rows.import.title")}
      description={t("rows.import.description")}
      className="max-w-3xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/30 p-1">
          <button
            type="button"
            onClick={() => setMode("file")}
            className={
              "flex-1 rounded px-3 py-1.5 text-sm transition " +
              (mode === "file"
                ? "bg-card font-medium shadow-sm"
                : "text-muted-foreground hover:text-foreground")
            }
          >
            {t("rows.import.mode.file")}
          </button>
          <button
            type="button"
            onClick={() => setMode("paste")}
            className={
              "flex-1 rounded px-3 py-1.5 text-sm transition " +
              (mode === "paste"
                ? "bg-card font-medium shadow-sm"
                : "text-muted-foreground hover:text-foreground")
            }
          >
            {t("rows.import.mode.paste")}
          </button>
        </div>

        {mode === "file" && (
          <div className="space-y-2">
            <Label>{t("rows.import.fileLabel")}</Label>
            <Input
              type="file"
              accept=".csv,.tsv,.txt,.json,text/csv,text/tab-separated-values,text/plain,application/json"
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
        )}

        {mode === "paste" && (
          <div className="space-y-2">
            <Label>{t("rows.import.pasteLabel")}</Label>
            <Textarea
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={t("rows.import.pastePlaceholder")}
              rows={8}
              className="font-mono text-xs"
            />
            {format === "csv" && (
              <p className="text-xs text-muted-foreground">
                {t("rows.import.delimiterHint", { delimiter: delimiterLabel })}
              </p>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            {t("rows.import.format")}
            <span className="rounded bg-muted px-2 py-0.5 font-medium text-foreground">
              {format === "json"
                ? t("rows.import.format.json")
                : t("rows.import.format.csv")}
            </span>
          </span>
          {format === "csv" && (
            <div className="flex items-center gap-2">
              <Label className="text-xs">{t("rows.import.delimiter")}</Label>
              <Select
                value={delimiterChoice}
                onChange={(e) =>
                  setDelimiterChoice(e.target.value as DelimiterChoice)
                }
                className="h-8 w-auto text-xs"
              >
                <option value="auto">{t("rows.import.delimiter.auto")}</option>
                <option value=",">{t("rows.import.delimiter.comma")}</option>
                <option value="\t">TAB</option>
                <option value=";">{t("rows.import.delimiter.semicolon")}</option>
              </Select>
            </div>
          )}
        </div>

        {parsed.headers.length > 0 && (
          <div className="rounded-md border border-border p-3 text-sm">
            <div className="mb-2 font-medium">{t("rows.import.matchedColumns")}</div>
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
                    {!matched ? ` (${t("rows.import.skipped")})` : ""}
                  </span>
                );
              })}
            </div>
            {missingRequiredColumns.length > 0 && (
              <p className="mt-2 text-xs text-destructive">
                {t("rows.import.missingRequired", {
                  columns: missingRequiredColumns.join(", "),
                })}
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
            {t("rows.import.previewMore", {
              limit: CSV_PREVIEW_LIMIT,
              count: preparedRows.length,
            })}
          </p>
        )}

        {parseError && (
          <div className="rounded-md border border-destructive bg-destructive/10 p-3 text-sm text-destructive">
            {parseError}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button
            type="button"
            disabled={importing || preparedRows.length === 0 || !!parseError}
            onClick={() => onImport(preparedRows)}
          >
            {importing ? t("common.adding") : t("rows.import.submit", { count: preparedRows.length })}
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
  const t = useT();
  const [logic, setLogic] = useState<"and" | "or">(initial?.logic ?? "and");
  type Cond = { field: string; op: FilterOp; value: string };

  const firstColName = columns[0]?.name ?? "";
  const firstColType = columns[0]?.type;

  const [conditions, setConditions] = useState<Cond[]>(() => {
    if (initial && initial.conditions.length > 0) {
      return initial.conditions
        .filter((c): c is FilterCondition => "field" in c)
        .map((c) => ({
          field: c.field,
          op: c.op as FilterOp,
          value: c.value !== undefined && c.value !== null ? String(c.value) : "",
        }));
    }
    return [
      {
        field: firstColName,
        op: defaultOpFor(firstColType),
        value: "",
      },
    ];
  });

  const updateAt = (i: number, patch: Partial<Cond>) =>
    setConditions((prev) => prev.map((c, idx) => (idx === i ? { ...c, ...patch } : c)));

  const onFieldChange = (i: number, field: string) => {
    const type = findColumnType(columns, field);
    setConditions((prev) =>
      prev.map((c, idx) => {
        if (idx !== i) return c;
        const allowed = opsForType(type);
        const nextOp = allowed.includes(c.op) ? c.op : defaultOpFor(type);
        return { ...c, field, op: nextOp, value: "" };
      }),
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onClose}
      title={t("rows.filter.title")}
      description={t("rows.filter.description")}
    >
      <div className="space-y-3">
        <div className="flex items-center gap-3 text-sm">
          <span>{t("rows.filter.logic")}</span>
          <Select
            value={logic}
            onChange={(e) => setLogic(e.target.value as "and" | "or")}
            className="w-32"
          >
            <option value="and">AND</option>
            <option value="or">OR</option>
          </Select>
        </div>
        <div className="space-y-2">
          {conditions.map((cond, i) => {
            const colType = findColumnType(columns, cond.field);
            const ops = opsForType(colType);
            const inputKind = inputKindFor(colType, cond.op);
            return (
              <div key={i} className="flex flex-wrap items-center gap-2">
                <Select
                  value={cond.field}
                  onChange={(e) => onFieldChange(i, e.target.value)}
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
                  onChange={(e) => updateAt(i, { op: e.target.value as FilterOp, value: "" })}
                  className="w-32"
                >
                  {ops.map((op) => (
                    <option key={op} value={op}>
                      {OP_LABEL[op]}
                    </option>
                  ))}
                </Select>
                <FilterValueInput
                  kind={inputKind}
                  value={cond.value}
                  onChange={(v) => updateAt(i, { value: v })}
                  placeholder={t("rows.filter.valuePlaceholder")}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() =>
                    setConditions((prev) => prev.filter((_, idx) => idx !== i))
                  }
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            );
          })}
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            setConditions((prev) => [
              ...prev,
              {
                field: firstColName,
                op: defaultOpFor(firstColType),
                value: "",
              },
            ])
          }
        >
          <Plus className="h-3 w-3" />
          {t("rows.filter.addCondition")}
        </Button>
      </div>
      <div className="mt-4 flex justify-between gap-2">
        <Button variant="ghost" onClick={() => onApply(null)}>
          {t("rows.filter.clear")}
        </Button>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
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
            {t("rows.filter.apply")}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

function FilterValueInput({
  kind,
  value,
  onChange,
  placeholder,
}: {
  kind: ReturnType<typeof inputKindFor>;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  if (kind === "none") return null;
  if (kind === "boolean") {
    return (
      <Select
        className="flex-1 min-w-32"
        value={value === "" ? "true" : value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="true">true</option>
        <option value="false">false</option>
      </Select>
    );
  }
  if (kind === "number") {
    return (
      <Input
        type="number"
        inputMode="decimal"
        className="flex-1 min-w-32"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }
  if (kind === "date") {
    return (
      <Input
        type="date"
        className="flex-1 min-w-32"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }
  if (kind === "datetime") {
    return (
      <Input
        type="datetime-local"
        className="flex-1 min-w-32"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }
  return (
    <Input
      className="flex-1 min-w-32"
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}
