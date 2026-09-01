import { useEffect, useMemo, useRef, useState, type WheelEvent } from "react";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { useApi } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import type { Column, Relation, Table } from "@dbcreate/client";
import type { MessageKey } from "@/i18n/messages";
import { ArrowLeft, ArrowRight, Link2, Minus, Plus, Trash2 } from "lucide-react";
import { useT } from "@/i18n/useT";
import { useAskConfirm } from "@/components/ui/confirm-dialog";

const FALLBACK_ACTIONS = [
  "NO ACTION",
  "RESTRICT",
  "CASCADE",
  "SET NULL",
  "SET DEFAULT",
] as const;

type RelationForm = {
  sourceTableId: string;
  sourceColumnId: string;
  targetTableId: string;
  targetColumnId: string;
  onDeleteAction: string;
  onUpdateAction: string;
};

type CanvasPosition = { x: number; y: number };
type DragState = { tableId: string; dx: number; dy: number } | null;
type PanState = { x: number; y: number };
type PanDragState = { startX: number; startY: number; startPan: PanState } | null;

const actionMessageKey = (action: string): MessageKey => {
  if (action === "CASCADE") return "relations.action.CASCADE";
  if (action === "SET NULL") return "relations.action.SET NULL";
  if (action === "SET DEFAULT") return "relations.action.SET DEFAULT";
  if (action === "RESTRICT") return "relations.action.RESTRICT";
  return "relations.action.NO ACTION";
};

const CARD_WIDTH = 260;
const HEADER_HEIGHT = 54;
const ROW_HEIGHT = 30;
const CARD_GAP_X = 310;
const CARD_GAP_Y = 260;
const CANVAS_PADDING = 24;
const MIN_ZOOM = 0.45;
const MAX_ZOOM = 1.8;
const ZOOM_STEP = 0.12;

const emptyForm: RelationForm = {
  sourceTableId: "",
  sourceColumnId: "",
  targetTableId: "",
  targetColumnId: "",
  onDeleteAction: "NO ACTION",
  onUpdateAction: "NO ACTION",
};

export function RelationsPage() {
  const { projectId = "" } = useParams<{ projectId: string }>();
  const api = useApi();
  const qc = useQueryClient();
  const t = useT();
  const ask = useAskConfirm();
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState<RelationForm>(emptyForm);
  const [positions, setPositions] = useState<Record<string, CanvasPosition>>(() => {
    try {
      const stored = localStorage.getItem(`dbcreate.er.positions.${projectId}`);
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  });
  const [dragging, setDragging] = useState<DragState>(null);
  const [panning, setPanning] = useState<PanDragState>(null);
  const [pan, setPan] = useState<PanState>(() => {
    try {
      const stored = localStorage.getItem(`dbcreate.er.view.${projectId}`);
      if (!stored) return { x: 0, y: 0 };
      return (JSON.parse(stored) as { pan?: PanState }).pan ?? { x: 0, y: 0 };
    } catch {
      return { x: 0, y: 0 };
    }
  });
  const [zoom, setZoom] = useState(() => {
    try {
      const stored = localStorage.getItem(`dbcreate.er.view.${projectId}`);
      if (!stored) return 1;
      const parsed = JSON.parse(stored) as { zoom?: number };
      return typeof parsed.zoom === "number" ? clamp(parsed.zoom, MIN_ZOOM, MAX_ZOOM) : 1;
    } catch {
      return 1;
    }
  });
  const [viewportSize, setViewportSize] = useState({ width: 900, height: 520 });

  const tablesQ = useQuery({
    queryKey: ["tables", projectId],
    queryFn: () => api.tables.list(projectId),
  });

  const relationsQ = useQuery({
    queryKey: ["relations", projectId],
    queryFn: () => api.relations.list(projectId),
  });

  const actionsQ = useQuery({
    queryKey: ["relation-actions"],
    queryFn: () => api.meta.relationActions(),
  });

  const sourceColumnsQ = useQuery({
    queryKey: ["columns", projectId, form.sourceTableId],
    queryFn: () => api.columns.list(projectId, form.sourceTableId),
    enabled: !!form.sourceTableId,
  });

  const targetColumnsQ = useQuery({
    queryKey: ["columns", projectId, form.targetTableId],
    queryFn: () => api.columns.list(projectId, form.targetTableId),
    enabled: !!form.targetTableId,
  });

  const createMut = useMutation({
    mutationFn: () =>
      api.relations.create(projectId, {
        sourceTableId: form.sourceTableId,
        sourceColumnId: form.sourceColumnId,
        targetTableId: form.targetTableId,
        targetColumnId: form.targetColumnId,
        onDeleteAction: form.onDeleteAction,
        onUpdateAction: form.onUpdateAction,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["relations", projectId] });
      setCreateOpen(false);
      setForm(emptyForm);
      toast.success(t("relations.toast.created"));
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : t("relations.toast.createError")),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => api.relations.delete(projectId, id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["relations", projectId] });
      toast.success(t("relations.toast.deleted"));
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : t("relations.toast.deleteError")),
  });

  const allColumnsQs = useQueries({
    queries: (tablesQ.data ?? []).map((t) => ({
      queryKey: ["columns", projectId, t.id],
      queryFn: () => api.columns.list(projectId, t.id),
    })),
  });

  const tableNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of tablesQ.data ?? []) map.set(t.id, t.name);
    return map;
  }, [tablesQ.data]);

  const columnNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const q of allColumnsQs) {
      for (const col of q.data ?? []) map.set(col.id, col.name);
    }
    return map;
  }, [allColumnsQs]);

  const columnsByTableId = useMemo(() => {
    const map = new Map<string, Column[]>();
    (tablesQ.data ?? []).forEach((table, index) => {
      map.set(table.id, allColumnsQs[index]?.data ?? []);
    });
    return map;
  }, [tablesQ.data, allColumnsQs]);

  const sourceColumnIds = useMemo(
    () => new Set((relationsQ.data ?? []).map((rel) => rel.sourceColumnId)),
    [relationsQ.data],
  );

  const targetColumnIds = useMemo(
    () => new Set((relationsQ.data ?? []).map((rel) => rel.targetColumnId)),
    [relationsQ.data],
  );

  const actions = actionsQ.data ?? FALLBACK_ACTIONS;

  const positionKey = `dbcreate.er.positions.${projectId}`;
  const viewKey = `dbcreate.er.view.${projectId}`;

  const mergedPositions = useMemo(() => {
    if (!tablesQ.data) return positions;
    const next = { ...positions };
    tablesQ.data.forEach((table, index) => {
      if (!next[table.id]) {
        next[table.id] = {
          x: CANVAS_PADDING + (index % 3) * CARD_GAP_X,
          y: CANVAS_PADDING + Math.floor(index / 3) * CARD_GAP_Y,
        };
      }
    });
    return next;
  }, [positions, tablesQ.data]);

  useEffect(() => {
    try {
      localStorage.setItem(positionKey, JSON.stringify(mergedPositions));
    } catch {
      // ignore quota errors
    }
  }, [positionKey, mergedPositions]);

  useEffect(() => {
    try {
      localStorage.setItem(viewKey, JSON.stringify({ pan, zoom }));
    } catch {
      // ignore quota errors
    }
  }, [pan, viewKey, zoom]);

  useEffect(() => {
    const node = viewportRef.current;
    if (!node) return;
    const update = () =>
      setViewportSize({ width: node.clientWidth || 900, height: node.clientHeight || 520 });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!dragging) return;
    const onMove = (event: PointerEvent) => {
      const point = screenToCanvas(event.clientX, event.clientY, viewportRef.current, pan, zoom);
      setPositions((current) => ({
        ...current,
        [dragging.tableId]: {
          x: Math.max(CANVAS_PADDING, point.x - dragging.dx),
          y: Math.max(CANVAS_PADDING, point.y - dragging.dy),
        },
      }));
    };
    const onUp = () => setDragging(null);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [dragging, pan, zoom]);

  useEffect(() => {
    if (!panning) return;
    const onMove = (event: PointerEvent) => {
      setPan({
        x: panning.startPan.x + event.clientX - panning.startX,
        y: panning.startPan.y + event.clientY - panning.startY,
      });
    };
    const onUp = () => setPanning(null);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [panning]);

  const columnIndexById = useMemo(() => {
    const map = new Map<string, number>();
    for (const columns of columnsByTableId.values()) {
      columns.forEach((column, index) => map.set(column.id, index));
    }
    return map;
  }, [columnsByTableId]);

  const canvasSize = useMemo(() => {
    let width = 900;
    let height = 420;
    for (const table of tablesQ.data ?? []) {
      const pos = mergedPositions[table.id];
      if (!pos) continue;
      const rowCount = columnsByTableId.get(table.id)?.length ?? 0;
      width = Math.max(width, pos.x + CARD_WIDTH + CANVAS_PADDING);
      height = Math.max(height, pos.y + HEADER_HEIGHT + Math.max(rowCount, 1) * ROW_HEIGHT + CANVAS_PADDING);
    }
    return { width, height };
  }, [columnsByTableId, mergedPositions, tablesQ.data]);

  const setZoomAroundCenter = (nextZoom: number) => {
    const next = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM);
    const center = { x: viewportSize.width / 2, y: viewportSize.height / 2 };
    const canvasCenter = {
      x: (center.x - pan.x) / zoom,
      y: (center.y - pan.y) / zoom,
    };
    setZoom(next);
    setPan({
      x: center.x - canvasCenter.x * next,
      y: center.y - canvasCenter.y * next,
    });
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const fitView = () => {
    const nextZoom = clamp(
      Math.min(
        (viewportSize.width - 48) / Math.max(canvasSize.width, 1),
        (viewportSize.height - 48) / Math.max(canvasSize.height, 1),
      ),
      MIN_ZOOM,
      1,
    );
    setZoom(nextZoom);
    setPan({
      x: Math.max(24, (viewportSize.width - canvasSize.width * nextZoom) / 2),
      y: Math.max(24, (viewportSize.height - canvasSize.height * nextZoom) / 2),
    });
  };

  const onWheelCanvas = (event: WheelEvent<HTMLDivElement>) => {
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const mouse = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    const canvasPoint = {
      x: (mouse.x - pan.x) / zoom,
      y: (mouse.y - pan.y) / zoom,
    };
    const delta = event.deltaY > 0 ? -ZOOM_STEP : ZOOM_STEP;
    const nextZoom = clamp(zoom + delta, MIN_ZOOM, MAX_ZOOM);
    setZoom(nextZoom);
    setPan({
      x: mouse.x - canvasPoint.x * nextZoom,
      y: mouse.y - canvasPoint.y * nextZoom,
    });
  };

  const resetPositions = () => {
    const next: Record<string, CanvasPosition> = {};
    (tablesQ.data ?? []).forEach((table, index) => {
      next[table.id] = {
        x: CANVAS_PADDING + (index % 3) * CARD_GAP_X,
        y: CANVAS_PADDING + Math.floor(index / 3) * CARD_GAP_Y,
      };
    });
    setPositions(next);
  };

  return (
    <div className="p-6">
      <Link
        to={`/projects/${projectId}`}
        className="mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-(--color-foreground)"
      >
        <ArrowLeft className="h-3 w-3" />
        {t("relations.back")}
      </Link>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">{t("relations.title")}</h2>
          <p className="text-xs text-muted-foreground">{t("relations.subtitle")}</p>
        </div>
        <Button
          onClick={() => {
            setForm(emptyForm);
            setCreateOpen(true);
          }}
          disabled={(tablesQ.data?.length ?? 0) < 1}
        >
          <Plus className="h-4 w-4" />
          {t("relations.new")}
        </Button>
      </div>

      <Card className="mb-4 overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Link2 className="h-4 w-4 text-primary" />
              {t("relations.er.title")}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">{t("relations.er.description")}</p>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <span className="hidden text-[11px] text-muted-foreground lg:inline">
              {t("relations.er.panHint")}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setZoomAroundCenter(zoom - ZOOM_STEP)}
              title={t("relations.er.zoomOut")}
            >
              <Minus className="h-3.5 w-3.5" />
            </Button>
            <span className="min-w-12 text-center text-xs text-muted-foreground">
              {Math.round(zoom * 100)}%
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setZoomAroundCenter(zoom + ZOOM_STEP)}
              title={t("relations.er.zoomIn")}
            >
              <Plus className="h-3.5 w-3.5" />
            </Button>
            <Button variant="outline" size="sm" onClick={fitView}>
              {t("relations.er.fitView")}
            </Button>
            <Button variant="outline" size="sm" onClick={resetView}>
              {t("relations.er.resetView")}
            </Button>
            <Button variant="outline" size="sm" onClick={resetPositions}>
              {t("relations.er.reset")}
            </Button>
          </div>
        </div>

        <div
          ref={viewportRef}
          className={`relative h-[520px] overflow-hidden bg-muted/20 ${
            panning ? "cursor-grabbing" : "cursor-grab"
          }`}
          onWheel={onWheelCanvas}
          onPointerDown={(event) => {
            const target = event.target as HTMLElement;
            if (target.closest("[data-er-card]")) return;
            setPanning({
              startX: event.clientX,
              startY: event.clientY,
              startPan: pan,
            });
          }}
        >
          <div
            className="absolute left-0 top-0"
            style={{
              width: canvasSize.width,
              height: canvasSize.height,
              minHeight: 420,
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: "0 0",
            }}
          >
            <svg
              className="pointer-events-none absolute inset-0"
              width={canvasSize.width}
              height={canvasSize.height}
            >
              <defs>
                <marker
                  id="fk-arrow"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 10 5 L 0 10 z" className="fill-primary" />
                </marker>
              </defs>
              {(relationsQ.data ?? []).map((rel) => {
                const source = getColumnAnchor(rel.sourceTableId, rel.sourceColumnId, mergedPositions, columnIndexById);
                const target = getColumnAnchor(rel.targetTableId, rel.targetColumnId, mergedPositions, columnIndexById);
                if (!source || !target) return null;
                const sourceOnLeft = source.x > target.x;
                const x1 = sourceOnLeft ? source.x : source.x + CARD_WIDTH;
                const x2 = sourceOnLeft ? target.x + CARD_WIDTH : target.x;
                const y1 = source.y;
                const y2 = target.y;
                const mid = Math.max(60, Math.abs(x2 - x1) / 2);
                const c1 = sourceOnLeft ? x1 - mid : x1 + mid;
                const c2 = sourceOnLeft ? x2 + mid : x2 - mid;
                return (
                  <path
                    key={rel.id}
                    d={`M ${x1} ${y1} C ${c1} ${y1}, ${c2} ${y2}, ${x2} ${y2}`}
                    className="fill-none stroke-primary"
                    strokeWidth="2"
                    strokeOpacity="0.75"
                    markerEnd="url(#fk-arrow)"
                  />
                );
              })}
            </svg>

            {(tablesQ.data ?? []).map((table) => {
              const pos = mergedPositions[table.id] ?? { x: CANVAS_PADDING, y: CANVAS_PADDING };
              const columns = columnsByTableId.get(table.id) ?? [];
              return (
                <div
                  key={table.id}
                  className="absolute"
                  style={{ left: pos.x, top: pos.y }}
                >
                  <button
                    type="button"
                    onPointerDown={(event) => {
                      const dp = mergedPositions[table.id] ?? { x: CANVAS_PADDING, y: CANVAS_PADDING };
                      const point = screenToCanvas(event.clientX, event.clientY, viewportRef.current, pan, zoom);
                      setDragging({ tableId: table.id, dx: point.x - dp.x, dy: point.y - dp.y });
                    }}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold">{table.name}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {t("relations.er.columnCount", { count: columns.length })}
                      </div>
                    </div>
                    <span className="rounded bg-background px-1.5 py-0.5 text-[10px] text-muted-foreground">
                      {t("relations.er.dragLabel")}
                    </span>
                  </button>
                  <div className="max-h-60 overflow-auto p-2">
                    {columns.length === 0 && (
                      <div className="rounded-md border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">
                        {t("relations.er.noColumns")}
                      </div>
                    )}
                    {columns.map((column) => {
                      const isFkSource = sourceColumnIds.has(column.id);
                      const isFkTarget = targetColumnIds.has(column.id);
                      return (
                        <div
                          key={column.id}
                          className="mb-1 flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs hover:bg-accent/50"
                        >
                          <div className="min-w-0">
                            <span className="truncate font-medium">{column.name}</span>
                            <span className="ml-1 text-muted-foreground">({column.type})</span>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            {column.isPrimary && (
                              <span className="rounded bg-primary px-1.5 py-0.5 text-[10px] text-primary-foreground">
                                PK
                              </span>
                            )}
                            {isFkSource && (
                              <span className="rounded bg-accent px-1.5 py-0.5 text-[10px]">
                                FK
                              </span>
                            )}
                            {isFkTarget && (
                              <span className="rounded border px-1.5 py-0.5 text-[10px] text-muted-foreground">
                                REF
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          <ErMinimap
            canvasSize={canvasSize}
            pan={pan}
            positions={mergedPositions}
            tables={tablesQ.data ?? []}
            viewportSize={viewportSize}
            zoom={zoom}
            title={t("relations.er.minimap")}
          />
        </div>

        {(relationsQ.data?.length ?? 0) > 0 && (
          <div className="border-t p-4">
            <div className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {t("relations.connections")}
            </div>
            <div className="flex flex-wrap gap-2">
              {relationsQ.data?.map((rel) => (
                <div
                  key={rel.id}
                  className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1.5 text-xs"
                >
                  <span className="font-medium">
                    {tableNameById.get(rel.sourceTableId) ?? rel.sourceTableId}
                    <span className="text-muted-foreground">.</span>
                    <span className="text-primary">
                      {columnNameById.get(rel.sourceColumnId) ?? rel.sourceColumnId}
                    </span>
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="font-medium">
                    {tableNameById.get(rel.targetTableId) ?? rel.targetTableId}
                    <span className="text-muted-foreground">.</span>
                    <span className="text-primary">
                      {columnNameById.get(rel.targetColumnId) ?? rel.targetColumnId}
                    </span>
                  </span>
                  <code className="rounded bg-muted px-1.5 py-0.5 text-[10px]">
                    DELETE {rel.onDeleteAction}
                  </code>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      <Card className="overflow-hidden">
        <table className="w-full text-sm">
          <thead className="border-b border-border bg-muted/30 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-2 text-left">{t("relations.table.source")}</th>
              <th className="px-4 py-2 text-left"></th>
              <th className="px-4 py-2 text-left">{t("relations.table.target")}</th>
              <th className="px-4 py-2 text-left">ON DELETE</th>
              <th className="px-4 py-2 text-left">ON UPDATE</th>
              <th className="px-4 py-2 text-right"></th>
            </tr>
          </thead>
          <tbody>
            {relationsQ.data?.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                  <Link2 className="mx-auto mb-2 h-6 w-6" />
                  {t("relations.table.empty")}
                </td>
              </tr>
            )}
            {relationsQ.data?.map((rel: Relation) => (
              <tr key={rel.id} className="border-b border-(--color-border) last:border-0">
                <td className="px-4 py-2 font-medium">
                  {tableNameById.get(rel.sourceTableId) ?? rel.sourceTableId}
                  <span className="text-muted-foreground">.</span>
                  <span className="text-primary">
                    {columnNameById.get(rel.sourceColumnId) ?? rel.sourceColumnId}
                  </span>
                </td>
                <td className="px-4 py-2 text-muted-foreground">
                  <ArrowRight className="h-4 w-4" />
                </td>
                <td className="px-4 py-2 font-medium">
                  {tableNameById.get(rel.targetTableId) ?? rel.targetTableId}
                  <span className="text-muted-foreground">.</span>
                  <span className="text-primary">
                    {columnNameById.get(rel.targetColumnId) ?? rel.targetColumnId}
                  </span>
                </td>
                <td className="px-4 py-2 text-xs">
                  <code className="rounded bg-muted px-1.5 py-0.5">
                    {rel.onDeleteAction}
                  </code>
                </td>
                <td className="px-4 py-2 text-xs">
                  <code className="rounded bg-muted px-1.5 py-0.5">
                    {rel.onUpdateAction}
                  </code>
                </td>
                <td className="px-4 py-2 text-right">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      ask({
                        title: t("common.delete"),
                        description: t("relations.deleteConfirm"),
                        onConfirm: () => deleteMut.mutate(rel.id),
                      });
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

      <Dialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title={t("relations.dialog.title")}
        description={t("relations.dialog.description")}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (
              form.sourceTableId &&
              form.sourceColumnId &&
              form.targetTableId &&
              form.targetColumnId
            ) {
              createMut.mutate();
            }
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>{t("relations.dialog.sourceTable")}</Label>
              <Select
                value={form.sourceTableId}
                onChange={(e) =>
                  setForm({
                    ...form,
                    sourceTableId: e.target.value,
                    sourceColumnId: "",
                  })
                }
              >
                <option value="">{t("relations.dialog.placeholder")}</option>
                {tablesQ.data?.map((tbl: Table) => (
                  <option key={tbl.id} value={tbl.id}>
                    {tbl.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-2">
              <Label>{t("relations.dialog.sourceColumn")}</Label>
              <Select
                value={form.sourceColumnId}
                onChange={(e) => setForm({ ...form, sourceColumnId: e.target.value })}
                disabled={!form.sourceTableId}
              >
                <option value="">{t("relations.dialog.placeholder")}</option>
                {sourceColumnsQ.data?.map((c: Column) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.type})
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>{t("relations.dialog.targetTable")}</Label>
              <Select
                value={form.targetTableId}
                onChange={(e) =>
                  setForm({
                    ...form,
                    targetTableId: e.target.value,
                    targetColumnId: "",
                  })
                }
              >
                <option value="">{t("relations.dialog.placeholder")}</option>
                {tablesQ.data?.map((tbl: Table) => (
                  <option key={tbl.id} value={tbl.id}>
                    {tbl.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-2">
              <Label>{t("relations.dialog.targetColumn")}</Label>
              <Select
                value={form.targetColumnId}
                onChange={(e) => setForm({ ...form, targetColumnId: e.target.value })}
                disabled={!form.targetTableId}
              >
                <option value="">{t("relations.dialog.placeholder")}</option>
                {targetColumnsQ.data?.map((c: Column) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.type})
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>{t("relations.dialog.onDelete")}</Label>
              <Select
                value={form.onDeleteAction}
                onChange={(e) => setForm({ ...form, onDeleteAction: e.target.value })}
              >
                {actions.map((a) => (
                  <option key={a} value={a}>
                    {t(actionMessageKey(a))}
                  </option>
                ))}
              </Select>
              <p className="text-xs text-muted-foreground">{t("relations.dialog.onDeleteHelp")}</p>
            </div>
            <div className="space-y-2">
              <Label>{t("relations.dialog.onUpdate")}</Label>
              <Select
                value={form.onUpdateAction}
                onChange={(e) => setForm({ ...form, onUpdateAction: e.target.value })}
              >
                {actions.map((a) => (
                  <option key={a} value={a}>
                    {t(actionMessageKey(a))}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {createMut.error && (
            <div className="text-sm text-destructive">{(createMut.error as Error).message}</div>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              type="submit"
              disabled={
                createMut.isPending ||
                !form.sourceTableId ||
                !form.sourceColumnId ||
                !form.targetTableId ||
                !form.targetColumnId
              }
            >
              {createMut.isPending ? t("projects.create.submitting") : t("common.create")}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

function getColumnAnchor(
  tableId: string,
  columnId: string,
  positions: Record<string, CanvasPosition>,
  columnIndexById: Map<string, number>,
): CanvasPosition | null {
  const tablePosition = positions[tableId];
  const columnIndex = columnIndexById.get(columnId);
  if (!tablePosition || columnIndex === undefined) return null;
  return {
    x: tablePosition.x,
    y: tablePosition.y + HEADER_HEIGHT + columnIndex * ROW_HEIGHT + ROW_HEIGHT / 2,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function screenToCanvas(
  clientX: number,
  clientY: number,
  viewport: HTMLDivElement | null,
  pan: PanState,
  zoom: number,
): CanvasPosition {
  const rect = viewport?.getBoundingClientRect();
  const x = rect ? clientX - rect.left : clientX;
  const y = rect ? clientY - rect.top : clientY;
  return {
    x: (x - pan.x) / zoom,
    y: (y - pan.y) / zoom,
  };
}

function ErMinimap({
  canvasSize,
  pan,
  positions,
  tables,
  title,
  viewportSize,
  zoom,
}: {
  canvasSize: { width: number; height: number };
  pan: PanState;
  positions: Record<string, CanvasPosition>;
  tables: Table[];
  title: string;
  viewportSize: { width: number; height: number };
  zoom: number;
}) {
  const miniWidth = 180;
  const miniHeight = 112;
  const scale = Math.min(miniWidth / canvasSize.width, miniHeight / canvasSize.height);
  const view = {
    x: clamp((-pan.x / zoom) * scale, 0, miniWidth),
    y: clamp((-pan.y / zoom) * scale, 0, miniHeight),
    width: clamp((viewportSize.width / zoom) * scale, 8, miniWidth),
    height: clamp((viewportSize.height / zoom) * scale, 8, miniHeight),
  };

  return (
    <div className="absolute bottom-3 right-3 rounded-lg border bg-card/95 p-2 shadow-md backdrop-blur">
      <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </div>
      <div
        className="relative overflow-hidden rounded border bg-muted/30"
        style={{ width: miniWidth, height: miniHeight }}
      >
        {tables.map((table) => {
          const pos = positions[table.id];
          if (!pos) return null;
          return (
            <div
              key={table.id}
              className="absolute rounded-sm bg-primary/70"
              style={{
                left: pos.x * scale,
                top: pos.y * scale,
                width: Math.max(8, CARD_WIDTH * scale),
                height: Math.max(5, HEADER_HEIGHT * scale),
              }}
            />
          );
        })}
        <div
          className="absolute rounded-sm border border-foreground/80 bg-background/20"
          style={{
            left: view.x,
            top: view.y,
            width: view.width,
            height: view.height,
          }}
        />
      </div>
    </div>
  );
}
