import type { Actor, PermissionEntry, RuntimeAction } from "./types";

export type ResolvedPermission = {
  allowed: boolean;
  fieldMask: string[] | null;
};

export const evaluatePermission = (
  actor: Actor,
  permissions: PermissionEntry[],
  tableId: string,
  action: RuntimeAction,
): ResolvedPermission => {
  const relevant = permissions.filter(
    (p) =>
      actor.roleIds.includes(p.roleId) &&
      p.action === action &&
      (p.tableId === null || p.tableId === tableId),
  );
  if (relevant.length === 0) return { allowed: false, fieldMask: null };

  let mergedMask: Set<string> | null = null;
  for (const entry of relevant) {
    if (!entry.fieldMaskJson) {
      mergedMask = null;
      break;
    }
    try {
      const parsed = JSON.parse(entry.fieldMaskJson) as unknown;
      if (Array.isArray(parsed)) {
        const next = new Set<string>(parsed.map(String));
        mergedMask = mergedMask
          ? new Set([...mergedMask, ...next])
          : next;
      }
    } catch {
      mergedMask = null;
      break;
    }
  }

  return {
    allowed: true,
    fieldMask: mergedMask ? Array.from(mergedMask) : null,
  };
};
