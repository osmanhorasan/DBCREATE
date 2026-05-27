/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call */
import { Router } from "express";
import passport from "passport";
import { handleOAuthCallback, getEnabledProviders } from "./oauth.service";
import { ok, fail } from "../../shared/response";
import { ErrorCode } from "../../shared/errorCodes";
import { env } from "../../config/env";

export const oauthRouter = Router();

const PROVIDERS = ["google", "github"] as const;

oauthRouter.get("/:provider", (req, res, next) => {
  const { provider } = req.params;
  if (!PROVIDERS.includes(provider as typeof PROVIDERS[number])) {
    return res.status(400).json(fail("Desteklenmeyen OAuth saglayici.", ErrorCode.VALIDATION));
  }
  const authenticator = passport.authenticate(provider);
  authenticator(req, res, next);
});

oauthRouter.get("/:provider/callback", (req, res, next) => {
  const { provider } = req.params;
  if (!PROVIDERS.includes(provider as typeof PROVIDERS[number])) {
    return res.status(400).json(fail("Desteklenmeyen OAuth saglayici.", ErrorCode.VALIDATION));
  }

  passport.authenticate(provider, { session: false }, async (err: unknown, profile: unknown) => {
    if (err || !profile) {
      return res.status(401).json(fail("OAuth giris basarisiz.", ErrorCode.UNAUTHORIZED));
    }
    try {
      const result = await handleOAuthCallback(profile as Parameters<typeof handleOAuthCallback>[0]);
      const frontendUrl = env.oauthFrontendRedirect;
      if (frontendUrl) {
        const redirectUrl = new URL(frontendUrl);
        redirectUrl.searchParams.set("token", result.data.token);
        redirectUrl.searchParams.set("expiresAt", result.data.expiresAt);
        if (result.data.isNew) redirectUrl.searchParams.set("isNew", "1");
        return res.redirect(redirectUrl.toString());
      }
      return res.json(ok(result.data));
    } catch (error) {
      return next(error);
    }
  })(req, res, next);
});

oauthRouter.get("/", (_req, res) => {
  const providers = getEnabledProviders();
  res.json(ok({ providers }));
});
