import { useMemo } from "react";
import { useQueries } from "@tanstack/react-query";
import type { ResourceField } from "@dbcreate/admin-core";
import { listRows } from "@/lib/runtimeClient";
import type { AdminManifest } from "@/lib/studioClient";

export const useRelationOptions = (
  slug: string,
  fields: ResourceField[],
  manifest: AdminManifest | undefined,
) => {
  const relationFields = useMemo(
    () => fields.filter((f) => f.inputType === "relation" && f.relation),
    [fields],
  );

  const queries = useQueries({
    queries: relationFields.map((f) => {
      const targetResource = manifest?.resources.find((r) => r.tableId === f.relation!.toTableId);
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
    for (const f of relationFields) {
      if (!f.relation) continue;
      const q = queries[idx];
      idx += 1;
      if (!q?.data) continue;
      const targetResource = manifest?.resources.find((r) => r.tableId === f.relation!.toTableId);
      const targetCol = targetResource?.columns.find((c) => c.id === f.relation!.toColumnId);
      const labelCol = targetResource?.columns.find(
        (c) => !c.isPrimary && (c.type === "string" || c.name === "name" || c.name === "title" || c.name === "email"),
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
  }, [relationFields, queries, manifest]);

  return optionsByColumnId;
};
