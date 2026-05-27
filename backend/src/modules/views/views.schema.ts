import { z } from "zod";
import type { FilterGroup, SortSpec } from "../data/data.schema";

export const paramsViewsSchema = z.object({
  projectId: z.string().uuid(),
});

export const paramsViewByIdSchema = z.object({
  projectId: z.string().uuid(),
  viewId: z.string().uuid(),
});

export const createViewSchema = z.object({
  name: z.string().trim().min(1).max(120),
  tableId: z.string().uuid().nullable().optional(),
  filter: z.unknown().optional(),
  sort: z.unknown().optional(),
});

export const updateViewSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  tableId: z.string().uuid().nullable().optional(),
  filter: z.unknown().nullable().optional(),
  sort: z.unknown().nullable().optional(),
});

export type ViewRow = {
  id: string;
  project_id: string;
  name: string;
  table_id: string | null;
  filter_json: string | null;
  sort_json: string | null;
  created_at: string;
  updated_at: string;
};

export const mapView = (row: ViewRow) => ({
  id: row.id,
  projectId: row.project_id,
  name: row.name,
  tableId: row.table_id,
  filter: row.filter_json ? (JSON.parse(row.filter_json) as FilterGroup) : null,
  sort: row.sort_json ? (JSON.parse(row.sort_json) as SortSpec) : null,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export type ViewOutput = ReturnType<typeof mapView>;
