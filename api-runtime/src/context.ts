import type { Request } from "express";
import type {
  Actor,
  PermissionEntry,
  ProjectRuntimeSchema,
} from "@dbcreate/runtime-core";

export type RuntimeContext = {
  project: ProjectRuntimeSchema;
  jwtSecret: string;
  actor: Actor | null;
  permissions: PermissionEntry[];
};

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      runtime?: RuntimeContext;
    }
  }
}

export const getRuntime = (req: Request): RuntimeContext => {
  if (!req.runtime) throw new Error("runtime_context_missing");
  return req.runtime;
};
