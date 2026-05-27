import { Router } from "express";
import { z } from "zod";
import { signJwt, verifyJwt } from "../jwt";
import {
  findUserByEmail,
  findUserById,
  loadActorForUser,
} from "../auth";
import { verifyPassword } from "../passwords";
import { env } from "../config";
import { getRuntime } from "../context";
import { fail, ok } from "../response";
import { ErrorCode } from "../errors";

export const buildMeRouter = () => {
  const router = Router({ mergeParams: true });
  router.get("/me", async (req, res, next) => {
    try {
      const ctx = getRuntime(req);
      if (!ctx.actor) {
        return res.status(401).json(fail("Yetkisiz.", ErrorCode.UNAUTHORIZED));
      }
      if (ctx.actor.kind === "user") {
        const user = await findUserById(ctx.project.apiProjectId, ctx.actor.id);
        if (!user) return res.status(404).json(fail("Kullanici yok.", ErrorCode.NOT_FOUND));
        const actor = await loadActorForUser(user);
        return res.json(
          ok({
            kind: "user" as const,
            id: user.id,
            email: user.email,
            roles: actor.roleNames,
          }),
        );
      }
      return res.json(
        ok({
          kind: "client" as const,
          id: ctx.actor.id,
          name: ctx.actor.label,
          roles: ctx.actor.roleNames,
        }),
      );
    } catch (error) {
      return next(error);
    }
  });
  return router;
};

export const buildAuthRouter = () => {
  const router = Router({ mergeParams: true });

  const loginBody = z.object({
    email: z.string().trim().email(),
    password: z.string().min(1),
  });

  router.post("/login", async (req, res, next) => {
    try {
      const ctx = getRuntime(req);
      const body = loginBody.parse(req.body);
      const user = await findUserByEmail(ctx.project.apiProjectId, body.email);
      if (!user || user.status !== "active") {
        return res.status(401).json(fail("Gecersiz kimlik bilgileri.", ErrorCode.UNAUTHORIZED));
      }
      if (!verifyPassword(body.password, user.password_hash)) {
        return res.status(401).json(fail("Gecersiz kimlik bilgileri.", ErrorCode.UNAUTHORIZED));
      }
      const access = signJwt(
        {
          sub: user.id,
          kind: "user",
          aud: ctx.project.apiProjectId,
          typ: "access",
        },
        ctx.jwtSecret,
        env.jwtTtlSeconds,
      );
      const refresh = signJwt(
        {
          sub: user.id,
          kind: "user",
          aud: ctx.project.apiProjectId,
          typ: "refresh",
        },
        ctx.jwtSecret,
        env.jwtRefreshTtlSeconds,
      );
      return res.json(
        ok({
          accessToken: access,
          refreshToken: refresh,
          tokenType: "Bearer",
          expiresIn: env.jwtTtlSeconds,
          user: { id: user.id, email: user.email },
        }),
      );
    } catch (error) {
      return next(error);
    }
  });

  const refreshBody = z.object({ refreshToken: z.string().min(1) });

  router.post("/refresh", async (req, res, next) => {
    try {
      const ctx = getRuntime(req);
      const body = refreshBody.parse(req.body);
      const claims = verifyJwt(body.refreshToken, ctx.jwtSecret);
      if (!claims || claims.aud !== ctx.project.apiProjectId || claims.typ !== "refresh") {
        return res.status(401).json(fail("Refresh token gecersiz.", ErrorCode.UNAUTHORIZED));
      }
      const access = signJwt(
        { sub: claims.sub, kind: claims.kind, aud: claims.aud, typ: "access" },
        ctx.jwtSecret,
        env.jwtTtlSeconds,
      );
      return res.json(
        ok({ accessToken: access, tokenType: "Bearer", expiresIn: env.jwtTtlSeconds }),
      );
    } catch (error) {
      return next(error);
    }
  });

  return router;
};
