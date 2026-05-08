import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { useApi } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Plus,
  Table2,
  Trash2,
  Columns3,
  ArrowLeft,
  Camera,
  Download,
  Database,
  Gauge,
  Link2,
  Pencil,
  GripVertical,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { CanonicalType, Column, Index, Table } from "@dbcreate/client";

const COLUMN_TYPES: CanonicalType[] = [
  "string",
  "text",
  "uuid",
  "int",
  "bigint",
  "decimal",
  "bool",
  "date",
  "datetime",
  "json",
];

export function ProjectDetailPage() {
  const { projectId = "" } = useParams<{ projectId: string }>();
  const api = useApi();
  const qc = useQueryClient();
  const [createTblOpen, setCreateTblOpen] = useState(false);
  const [newTableName, setNewTableName] = useState("");
  const [renameProjectOpen, setRenameProjectOpen] = useState(false);
  const [projectNameDraft, setProjectNameDraft] = useState("");
  const [activeTableId, setActiveTableId] = useState<string | null>(null);
  const [tableSearch, setTableSearch] = useState("");

  const projectQ = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => api.projects.get(projectId),
    enabled: !!projectId,
  });

  const tablesQ = useQuery({
    queryKey: ["tables", projectId],
    queryFn: () => api.tables.list(projectId),
    enabled: !!projectId,
  });

  useEffect(() => {
    if (tablesQ.data && tablesQ.data.length > 0 && !activeTableId) {
      setActiveTableId(tablesQ.data[0]!.id);
    }
  }, [tablesQ.data, activeTableId]);

  const filteredTables = useMemo(() => {
    if (!tablesQ.data) return [] as Table[];
    const q = tableSearch.trim().toLowerCase();
    if (!q) return tablesQ.data;
    return tablesQ.data.filter((t) => t.name.toLowerCase().includes(q));
  }, [tablesQ.data, tableSearch]);

  const createTable = useMutation({
    mutationFn: (name: string) => api.tables.create(projectId, { name }),
    onSuccess: (table) => {
      setCreateTblOpen(false);
      setNewTableName("");
      setActiveTableId(table.id);
      qc.invalidateQueries({ queryKey: ["tables", projectId] });
    },
  });

  const deleteTable = useMutation({
    mutationFn: (id: string) => api.tables.delete(projectId, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tables", projectId] }),
  });

  const renameProject = useMutation({
    mutationFn: (name: string) => api.projects.rename(projectId, name),
    onSuccess: () => {
      setRenameProjectOpen(false);
      qc.invalidateQueries({ queryKey: ["project", projectId] });
      qc.invalidateQueries({ queryKey: ["projects"] });
      toast.success("Proje adi guncellendi");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Proje adi guncellenemedi"),
  });

  return (
    <div className="flex h-full">
      <div className="w-72 border-r border-border bg-card p-4">
        <Link
          to="/projects"
          className="mb-4 flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Projeler
        </Link>
        <div className="mb-2 flex items-center gap-2 px-1 text-base font-semibold">
          <Database className="h-4 w-4 text-primary" />
          <span className="min-w-0 flex-1 truncate">{projectQ.data?.name ?? "..."}</span>
          <Button
            size="icon"
            variant="ghost"
            onClick={() => {
              setProjectNameDraft(projectQ.data?.name ?? "");
              setRenameProjectOpen(true);
            }}
            title="Proje adini duzenle"
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
        </div>
        <div className="mb-3 flex flex-col gap-1 px-1">
          <Link
            to={`/projects/${projectId}/snapshots`}
            className="flex items-center gap-2 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground"
          >
            <Camera className="h-3.5 w-3.5" />
            Snapshots
          </Link>
          <Link
            to={`/projects/${projectId}/relations`}
            className="flex items-center gap-2 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground"
          >
            <Link2 className="h-3.5 w-3.5" />
            Iliskiler
          </Link>
          <Link
            to={`/projects/${projectId}/export`}
            className="flex items-center gap-2 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground"
          >
            <Download className="h-3.5 w-3.5" />
            Export & Backup
          </Link>
        </div>
        <div className="mb-2 flex items-center justify-between px-1">
          <span className="text-xs uppercase tracking-wide text-muted-foreground">
            Tablolar
            {tablesQ.data && tablesQ.data.length > 0 && (
              <span className="ml-1 normal-case tracking-normal">
                ({tableSearch.trim()
                  ? `${filteredTables.length}/${tablesQ.data.length}`
                  : tablesQ.data.length})
              </span>
            )}
          </span>
          <Button size="icon" variant="ghost" onClick={() => setCreateTblOpen(true)}>
            <Plus className="h-4 w-4" />
          </Button>
        </div>

        {tablesQ.data && tablesQ.data.length > 0 && (
          <div className="relative mb-2 px-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={tableSearch}
              onChange={(e) => setTableSearch(e.target.value)}
              placeholder="Tablo ara..."
              className="h-8 pl-8 pr-8 text-sm"
            />
            {tableSearch.length > 0 && (
              <button
                type="button"
                onClick={() => setTableSearch("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:bg-accent"
                title="Aramayi temizle"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        )}

        <div className="flex flex-col gap-1">
          {tablesQ.data && tablesQ.data.length > 0 && filteredTables.length === 0 && (
            <div className="rounded-md border border-dashed border-border px-2 py-3 text-center text-xs text-muted-foreground">
              Eşleşen tablo yok
            </div>
          )}
          {filteredTables.map((t: Table) => (
            <button
              key={t.id}
              onClick={() => setActiveTableId(t.id)}
              className={`group flex items-center justify-between rounded-md px-2 py-1.5 text-left text-sm transition ${
                activeTableId === t.id
                  ? "bg-accent font-medium"
                  : "hover:bg-accent"
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <Table2 className="h-3.5 w-3.5" />
                {t.name}
              </span>
              <span
                role="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (confirm(`'${t.name}' tablosunu sil?`)) deleteTable.mutate(t.id);
                }}
                className="rounded p-1 opacity-0 transition group-hover:opacity-100 hover:bg-destructive/20"
              >
                <Trash2 className="h-3 w-3 text-muted-foreground" />
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-auto p-6">
        {!activeTableId && (
          <Card className="flex flex-col items-center gap-3 p-12 text-center">
            <Table2 className="h-10 w-10 text-muted-foreground" />
            <p className="font-medium">Soldan bir tablo sec ya da yeni tablo olustur.</p>
          </Card>
        )}

        {activeTableId && (
          <TableEditor projectId={projectId} tableId={activeTableId} />
        )}
      </div>

      <Dialog
        open={createTblOpen}
        onOpenChange={setCreateTblOpen}
        title="Yeni tablo"
        description="Tablo adi yalnizca harf/rakam/alt cizgi olabilir."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (newTableName.trim()) createTable.mutate(newTableName.trim());
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label>Tablo adi</Label>
            <Input
              autoFocus
              value={newTableName}
              onChange={(e) => setNewTableName(e.target.value)}
              placeholder="users"
            />
          </div>
          {createTable.error && (
            <div className="text-sm text-destructive">
              {(createTable.error as Error).message}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setCreateTblOpen(false)}>
              Iptal
            </Button>
            <Button type="submit" disabled={createTable.isPending}>
              Olustur
            </Button>
          </div>
        </form>
      </Dialog>

      <RenameDialog
        open={renameProjectOpen}
        title="Proje adini degistir"
        label="Proje adi"
        value={projectNameDraft}
        onValueChange={setProjectNameDraft}
        submitting={renameProject.isPending}
        error={renameProject.error instanceof Error ? renameProject.error.message : null}
        onClose={() => setRenameProjectOpen(false)}
        onSubmit={() => {
          const nextName = projectNameDraft.trim();
          if (nextName && nextName !== projectQ.data?.name) renameProject.mutate(nextName);
          else setRenameProjectOpen(false);
        }}
      />
    </div>
  );
}

function TableEditor({ projectId, tableId }: { projectId: string; tableId: string }) {
  const api = useApi();
  const qc = useQueryClient();
  const [addColOpen, setAddColOpen] = useState(false);
  const [addIndexOpen, setAddIndexOpen] = useState(false);
  const [editingColumn, setEditingColumn] = useState<Column | null>(null);
  const [renameTableOpen, setRenameTableOpen] = useState(false);
  const [tableNameDraft, setTableNameDraft] = useState("");
  const [draggedColumnId, setDraggedColumnId] = useState<string | null>(null);
  const [colForm, setColForm] = useState({
    name: "",
    type: "string" as CanonicalType,
    nullable: true,
    isPrimary: false,
    isUnique: false,
  });
  const [indexForm, setIndexForm] = useState({
    name: "",
    columnIds: [] as string[],
    isUnique: false,
  });

  const tableQ = useQuery({
    queryKey: ["table", projectId, tableId],
    queryFn: () => api.tables.get(projectId, tableId),
  });
  const columnsQ = useQuery({
    queryKey: ["columns", projectId, tableId],
    queryFn: () => api.columns.list(projectId, tableId),
  });
  const indexesQ = useQuery({
    queryKey: ["indexes", projectId, tableId],
    queryFn: () => api.indexes.list(projectId, tableId),
  });

  const renameTable = useMutation({
    mutationFn: (name: string) => api.tables.rename(projectId, tableId, name),
    onSuccess: () => {
      setRenameTableOpen(false);
      qc.invalidateQueries({ queryKey: ["table", projectId, tableId] });
      qc.invalidateQueries({ queryKey: ["tables", projectId] });
      toast.success("Tablo adi guncellendi");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Tablo adi guncellenemedi"),
  });

  const addCol = useMutation({
    mutationFn: () =>
      api.columns.create(projectId, tableId, {
        name: colForm.name,
        type: colForm.type,
        nullable: colForm.nullable,
        isPrimary: colForm.isPrimary,
        isUnique: colForm.isUnique,
      }),
    onSuccess: () => {
      setAddColOpen(false);
      setColForm({ name: "", type: "string", nullable: true, isPrimary: false, isUnique: false });
      qc.invalidateQueries({ queryKey: ["columns", projectId, tableId] });
      toast.success("Kolon eklendi");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Kolon eklenemedi"),
  });

  const delCol = useMutation({
    mutationFn: (columnId: string) => api.columns.delete(projectId, tableId, columnId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["columns", projectId, tableId] });
      qc.invalidateQueries({ queryKey: ["indexes", projectId, tableId] });
      toast.success("Kolon silindi");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Kolon silinemedi"),
  });

  const updateCol = useMutation({
    mutationFn: (input: {
      columnId: string;
      patch: Partial<{
        name: string;
        type: string;
        nullable: boolean;
        isPrimary: boolean;
        isUnique: boolean;
        defaultValue: string | null;
        sortOrder: number;
      }>;
    }) => api.columns.update(projectId, tableId, input.columnId, input.patch),
    onSuccess: () => {
      setEditingColumn(null);
      qc.invalidateQueries({ queryKey: ["columns", projectId, tableId] });
      toast.success("Kolon guncellendi");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Kolon guncellenemedi"),
  });

  const addIndex = useMutation({
    mutationFn: () =>
      api.indexes.create(projectId, tableId, {
        name: indexForm.name,
        columnIds: indexForm.columnIds,
        isUnique: indexForm.isUnique,
      }),
    onSuccess: () => {
      setAddIndexOpen(false);
      setIndexForm({ name: "", columnIds: [], isUnique: false });
      qc.invalidateQueries({ queryKey: ["indexes", projectId, tableId] });
      toast.success("Index eklendi");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Index eklenemedi"),
  });

  const delIndex = useMutation({
    mutationFn: (indexId: string) => api.indexes.delete(projectId, tableId, indexId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["indexes", projectId, tableId] });
      toast.success("Index silindi");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Index silinemedi"),
  });

  const columnNameById = new Map((columnsQ.data ?? []).map((column) => [column.id, column.name]));
  const sortedColumns = useMemo(
    () =>
      [...(columnsQ.data ?? [])].sort(
        (a, b) =>
          a.sortOrder - b.sortOrder ||
          a.name.localeCompare(b.name, "tr", { sensitivity: "base" }),
      ),
    [columnsQ.data],
  );

  const reorderColumns = useMutation({
    mutationFn: async (input: { draggedId: string; targetId: string }) => {
      if (input.draggedId === input.targetId) return;
      const from = sortedColumns.findIndex((column) => column.id === input.draggedId);
      const to = sortedColumns.findIndex((column) => column.id === input.targetId);
      if (from < 0 || to < 0) return;

      const next = [...sortedColumns];
      const [moved] = next.splice(from, 1);
      if (!moved) return;
      next.splice(to, 0, moved);

      await Promise.all(
        next.map((column, sortOrder) =>
          column.sortOrder === sortOrder
            ? Promise.resolve(column)
            : api.columns.update(projectId, tableId, column.id, { sortOrder }),
        ),
      );
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["columns", projectId, tableId] });
      toast.success("Kolon sirasi guncellendi");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Kolon sirasi guncellenemedi"),
    onSettled: () => setDraggedColumnId(null),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-semibold">{tableQ.data?.name}</h2>
            <Button
              size="icon"
              variant="ghost"
              onClick={() => {
                setTableNameDraft(tableQ.data?.name ?? "");
                setRenameTableOpen(true);
              }}
              title="Tablo adini duzenle"
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">Tablo semasi ve veriler</p>
        </div>
        <div className="flex gap-2">
          <Link to={`/projects/${projectId}/tables/${tableId}/rows`}>
            <Button variant="outline">
              <Table2 className="h-4 w-4" />
              Verileri ac
            </Button>
          </Link>
          <Button onClick={() => setAddColOpen(true)}>
            <Plus className="h-4 w-4" />
            Kolon ekle
          </Button>
          <Button variant="outline" onClick={() => setAddIndexOpen(true)}>
            <Gauge className="h-4 w-4" />
            Index ekle
          </Button>
        </div>
      </div>

      <Card className="overflow-hidden">
        <table className="w-full text-sm">
          <thead className="border-b border-border bg-muted/30 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="w-10 px-2 py-2 text-left"></th>
              <th className="px-4 py-2 text-left">Ad</th>
              <th className="px-4 py-2 text-left">Tip</th>
              <th className="px-4 py-2 text-left">Nullable</th>
              <th className="px-4 py-2 text-left">PK</th>
              <th className="px-4 py-2 text-left">Unique</th>
              <th className="px-4 py-2 text-right"></th>
            </tr>
          </thead>
          <tbody>
            {columnsQ.data?.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                  <Columns3 className="mx-auto mb-2 h-6 w-6" />
                  Bu tabloda henuz kolon yok.
                </td>
              </tr>
            )}
            {sortedColumns.map((c: Column) => (
              <tr
                key={c.id}
                draggable={!reorderColumns.isPending}
                onDragStart={(e) => {
                  setDraggedColumnId(c.id);
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", c.id);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const draggedId = draggedColumnId ?? e.dataTransfer.getData("text/plain");
                  if (draggedId && draggedId !== c.id) {
                    reorderColumns.mutate({ draggedId, targetId: c.id });
                  }
                }}
                onDragEnd={() => setDraggedColumnId(null)}
                className={`border-b border-border transition-colors last:border-0 ${
                  draggedColumnId === c.id ? "bg-accent/50" : "hover:bg-muted/30"
                }`}
              >
                <td className="px-2 py-2 text-muted-foreground">
                  <GripVertical className="h-4 w-4 cursor-grab active:cursor-grabbing" />
                </td>
                <td className="px-4 py-2 font-medium">{c.name}</td>
                <td className="px-4 py-2">
                  <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
                    {c.type}
                  </code>
                </td>
                <td className="px-4 py-2">{c.nullable ? "Evet" : "Hayir"}</td>
                <td className="px-4 py-2">{c.isPrimary ? "Evet" : "Hayir"}</td>
                <td className="px-4 py-2">{c.isUnique ? "Evet" : "Hayir"}</td>
                <td className="px-4 py-2 text-right">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setEditingColumn(c)}
                    title="Duzenle"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      if (confirm(`'${c.name}' kolonunu sil?`)) delCol.mutate(c.id);
                    }}
                    title="Sil"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div>
            <h3 className="text-sm font-semibold">Indexler</h3>
            <p className="text-xs text-muted-foreground">
              Export edilen SQL'de performans indexleri olarak uretilir.
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => setAddIndexOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            Index ekle
          </Button>
        </div>
        <table className="w-full text-sm">
          <thead className="border-b border-border bg-muted/30 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-2 text-left">Ad</th>
              <th className="px-4 py-2 text-left">Kolonlar</th>
              <th className="px-4 py-2 text-left">Unique</th>
              <th className="px-4 py-2 text-right"></th>
            </tr>
          </thead>
          <tbody>
            {indexesQ.data?.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                  Bu tabloda henuz index yok.
                </td>
              </tr>
            )}
            {indexesQ.data?.map((idx: Index) => (
              <tr key={idx.id} className="border-b border-border last:border-0">
                <td className="px-4 py-2 font-medium">{idx.name}</td>
                <td className="px-4 py-2 text-xs">
                  {idx.columnIds.map((id) => columnNameById.get(id) ?? id).join(", ")}
                </td>
                <td className="px-4 py-2">{idx.isUnique ? "Evet" : "Hayir"}</td>
                <td className="px-4 py-2 text-right">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      if (confirm(`'${idx.name}' indexini sil?`)) delIndex.mutate(idx.id);
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Dialog open={addColOpen} onOpenChange={setAddColOpen} title="Kolon ekle">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (colForm.name.trim()) addCol.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Ad</Label>
              <Input
                autoFocus
                value={colForm.name}
                onChange={(e) => setColForm({ ...colForm, name: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Tip</Label>
              <Select
                value={colForm.type}
                onChange={(e) =>
                  setColForm({ ...colForm, type: e.target.value as CanonicalType })
                }
              >
                {COLUMN_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <label className="flex items-center justify-between gap-2 text-sm">
              <span>Nullable</span>
              <Switch
                checked={colForm.nullable}
                onCheckedChange={(v) => setColForm({ ...colForm, nullable: v })}
              />
            </label>
            <label className="flex items-center justify-between gap-2 text-sm">
              <span>Primary</span>
              <Switch
                checked={colForm.isPrimary}
                onCheckedChange={(v) => setColForm({ ...colForm, isPrimary: v })}
              />
            </label>
            <label className="flex items-center justify-between gap-2 text-sm">
              <span>Unique</span>
              <Switch
                checked={colForm.isUnique}
                onCheckedChange={(v) => setColForm({ ...colForm, isUnique: v })}
              />
            </label>
          </div>
          {addCol.error && (
            <div className="text-sm text-destructive">
              {(addCol.error as Error).message}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setAddColOpen(false)}>
              Iptal
            </Button>
            <Button type="submit" disabled={addCol.isPending}>
              {addCol.isPending ? "Ekleniyor..." : "Ekle"}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog open={addIndexOpen} onOpenChange={setAddIndexOpen} title="Index ekle">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (indexForm.name.trim() && indexForm.columnIds.length > 0) addIndex.mutate();
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label>Index adi</Label>
            <Input
              autoFocus
              value={indexForm.name}
              onChange={(e) => setIndexForm({ ...indexForm, name: e.target.value })}
              placeholder="idx_users_email"
            />
          </div>
          <div className="space-y-2">
            <Label>Kolonlar</Label>
            <div className="grid max-h-48 grid-cols-2 gap-2 overflow-auto rounded-md border border-border p-3">
              {(columnsQ.data ?? []).map((column) => (
                <label key={column.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={indexForm.columnIds.includes(column.id)}
                    onChange={(e) => {
                      const columnIds = e.target.checked
                        ? [...indexForm.columnIds, column.id]
                        : indexForm.columnIds.filter((id) => id !== column.id);
                      setIndexForm({ ...indexForm, columnIds });
                    }}
                  />
                  {column.name}
                </label>
              ))}
            </div>
          </div>
          <label className="flex items-center justify-between gap-2 text-sm">
            <span>Unique index</span>
            <Switch
              checked={indexForm.isUnique}
              onCheckedChange={(v) => setIndexForm({ ...indexForm, isUnique: v })}
            />
          </label>
          {addIndex.error && (
            <div className="text-sm text-destructive">
              {(addIndex.error as Error).message}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setAddIndexOpen(false)}>
              Iptal
            </Button>
            <Button
              type="submit"
              disabled={
                addIndex.isPending ||
                !indexForm.name.trim() ||
                indexForm.columnIds.length === 0
              }
            >
              {addIndex.isPending ? "Ekleniyor..." : "Ekle"}
            </Button>
          </div>
        </form>
      </Dialog>

      {editingColumn && (
        <EditColumnDialog
          column={editingColumn}
          onClose={() => setEditingColumn(null)}
          onSave={(patch) =>
            updateCol.mutateAsync({ columnId: editingColumn.id, patch })
          }
          submitting={updateCol.isPending}
          error={updateCol.error instanceof Error ? updateCol.error.message : null}
        />
      )}

      <RenameDialog
        open={renameTableOpen}
        title="Tablo adini degistir"
        label="Tablo adi"
        value={tableNameDraft}
        onValueChange={setTableNameDraft}
        submitting={renameTable.isPending}
        error={renameTable.error instanceof Error ? renameTable.error.message : null}
        onClose={() => setRenameTableOpen(false)}
        onSubmit={() => {
          const nextName = tableNameDraft.trim();
          if (nextName && nextName !== tableQ.data?.name) renameTable.mutate(nextName);
          else setRenameTableOpen(false);
        }}
      />
    </div>
  );
}

function RenameDialog({
  open,
  title,
  label,
  value,
  onValueChange,
  submitting,
  error,
  onClose,
  onSubmit,
}: {
  open: boolean;
  title: string;
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onClose} title={title}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
        className="space-y-4"
      >
        <div className="space-y-2">
          <Label>{label}</Label>
          <Input
            autoFocus
            value={value}
            onChange={(e) => onValueChange(e.target.value)}
          />
        </div>
        {error && <div className="text-sm text-destructive">{error}</div>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Iptal
          </Button>
          <Button type="submit" disabled={submitting || value.trim().length === 0}>
            {submitting ? "Kaydediliyor..." : "Kaydet"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function EditColumnDialog({
  column,
  onClose,
  onSave,
  submitting,
  error,
}: {
  column: Column;
  onClose: () => void;
  onSave: (patch: Partial<{
    name: string;
    type: string;
    nullable: boolean;
    isPrimary: boolean;
    isUnique: boolean;
    defaultValue: string | null;
    sortOrder: number;
  }>) => Promise<unknown>;
  submitting: boolean;
  error: string | null;
}) {
  const [form, setForm] = useState({
    name: column.name,
    type: column.type as CanonicalType | string,
    nullable: column.nullable,
    isPrimary: column.isPrimary,
    isUnique: column.isUnique,
    defaultValue: column.defaultValue ?? "",
    sortOrder: column.sortOrder,
  });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const patch: Parameters<typeof onSave>[0] = {};
    if (form.name.trim() && form.name !== column.name) patch.name = form.name.trim();
    if (form.type !== column.type) patch.type = form.type;
    if (form.nullable !== column.nullable) patch.nullable = form.nullable;
    if (form.isPrimary !== column.isPrimary) patch.isPrimary = form.isPrimary;
    if (form.isUnique !== column.isUnique) patch.isUnique = form.isUnique;
    const trimmedDefault = form.defaultValue.trim();
    const initialDefault = column.defaultValue ?? "";
    if (trimmedDefault !== initialDefault) {
      patch.defaultValue = trimmedDefault === "" ? null : trimmedDefault;
    }
    if (form.sortOrder !== column.sortOrder) patch.sortOrder = form.sortOrder;
    if (Object.keys(patch).length === 0) {
      onClose();
      return;
    }
    await onSave(patch);
  };

  return (
    <Dialog open onOpenChange={onClose} title={`Kolonu duzenle: ${column.name}`}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label>Ad</Label>
            <Input
              autoFocus
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label>Tip</Label>
            <Select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
            >
              {COLUMN_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <label className="flex items-center justify-between gap-2 text-sm">
            <span>Nullable</span>
            <Switch
              checked={form.nullable}
              onCheckedChange={(v) => setForm({ ...form, nullable: v })}
            />
          </label>
          <label className="flex items-center justify-between gap-2 text-sm">
            <span>Primary</span>
            <Switch
              checked={form.isPrimary}
              onCheckedChange={(v) => setForm({ ...form, isPrimary: v })}
            />
          </label>
          <label className="flex items-center justify-between gap-2 text-sm">
            <span>Unique</span>
            <Switch
              checked={form.isUnique}
              onCheckedChange={(v) => setForm({ ...form, isUnique: v })}
            />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label>Default value</Label>
            <Input
              value={form.defaultValue}
              onChange={(e) => setForm({ ...form, defaultValue: e.target.value })}
              placeholder="(yok)"
            />
          </div>
          <div className="space-y-2">
            <Label>Sort order</Label>
            <Input
              type="number"
              value={form.sortOrder}
              onChange={(e) =>
                setForm({ ...form, sortOrder: Number(e.target.value) || 0 })
              }
            />
          </div>
        </div>
        {error && <div className="text-sm text-destructive">{error}</div>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Iptal
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? "Kaydediliyor..." : "Kaydet"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
