import type { Request, Response, NextFunction } from "express";
import { ErrorCode } from "../../shared/errorCodes";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      apiVersion?: string;
    }
  }
}

export const LATEST_VERSION = "v1";
export const SUPPORTED_VERSIONS = ["v1"] as const;
export const DEPRECATED_VERSIONS: Record<string, { sunset: string }> = {};

const VERSION_REGEX = /^\/api\/(v\d+)\//;

export const versionMiddleware = (req: Request, res: Response, next: NextFunction) => {
  const match = req.path.match(VERSION_REGEX);
  let version: string;

  if (match && match[1]) {
    version = match[1];
  } else {
    const header = req.header("Accept-Version") || req.header("X-API-Version");
    if (header && SUPPORTED_VERSIONS.includes(header as typeof SUPPORTED_VERSIONS[number])) {
      version = header;
    } else {
      version = LATEST_VERSION;
    }
  }

  req.apiVersion = version;

  const dep = DEPRECATED_VERSIONS[version];
  if (dep) {
    res.setHeader("Deprecation", "true");
    res.setHeader("Sunset", dep.sunset);
  }

  next();
};

export const requireVersion = (version: string) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (req.apiVersion !== version) {
      res.status(400).json({ ok: false, error: `Bu endpoint yalnizca ${version} icindir.`, code: ErrorCode.VALIDATION });
      return;
    }
    next();
  };
};
