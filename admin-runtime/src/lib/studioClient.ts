import type {
  AdminFieldOverride,
  AdminPanelProject,
  AdminResource,
} from "@dbcreate/admin-core";
import { STUDIO_BASE_URL } from "./config";
import { toast } from "./toast";

export type ManifestColumn = {
  id: string;
  name: string;
  type: string;
  nullable: boolean;
  isPrimary: boolean;
  isUnique: boolean;
  defaultValue: string | null;
  sortOrder: number;
};

export type ManifestRelation = {
  id: string;
  fromTableId: string;
  fromColumnId: string;
  toTableId: string;
  toColumnId: string;
};

export type ManifestResource = AdminResource & {
  columns: ManifestColumn[];
  fieldOverrides: AdminFieldOverride[];
};

export type AdminManifest = {
  project: AdminPanelProject;
  resources: ManifestResource[];
  relations: ManifestRelation[];
};

export const fetchManifest = async (slug: string): Promise<AdminManifest> => {
  const res = await fetch(
    `${STUDIO_BASE_URL}/api/admin-public/${encodeURIComponent(slug)}/manifest`,
  );
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    const message = text || "bilinmeyen hata";
    if (res.status === 404) {
      toast.warning(
        "Admin paneli bulunamadi",
        "Slug yanlis ya da panel yayinda degil.",
      );
    } else {
      toast.error("Admin manifest okunamadi", message);
    }
    throw new Error(`Admin manifest okunamadi (${res.status}): ${message}`);
  }
  const body = (await res.json()) as { ok: boolean; data: AdminManifest };
  return body.data;
};
