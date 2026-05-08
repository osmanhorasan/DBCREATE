import type { NextFunction, Request, Response } from "express";
import { getUserByToken, PublicUser } from "./auth.service";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: PublicUser;
    }
  }
}

export const attachUserFromToken = async (req: Request, _res: Response, next: NextFunction) => {
  const header = req.header("authorization") ?? "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match || !match[1]) {
    return next();
  }

  try {
    const user = await getUserByToken(match[1]);
    if (user) {
      req.user = user;
    }
  } catch {
    // sessiz gec; auth header bozuksa istek devam etsin
  }
  return next();
};

export const getUserScope = (req: Request): string | null => {
  return req.user?.id ?? null;
};
