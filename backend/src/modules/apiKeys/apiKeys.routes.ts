import { Router } from "express";
import { fail } from "../../shared/response";
import { ErrorCode } from "../../shared/errorCodes";
import { getUserScope } from "../auth/auth.middleware";
import {
  createApiKey,
  listApiKeys,
  revokeApiKey,
} from "./apiKeys.service";
import { apiKeyIdParams, createApiKeySchema } from "./apiKeys.schema";

export const apiKeysRouter = Router();

apiKeysRouter.use((req, res, next) => {
  if (!req.user) {
    return res.status(401).json(fail("Bu islem icin oturum acmaniz gerekir.", ErrorCode.UNAUTHORIZED));
  }
  return next();
});

apiKeysRouter.get("/", async (req, res, next) => {
  try {
    const userId = getUserScope(req);
    const keys = await listApiKeys(userId);
    res.json({ ok: true, data: keys });
  } catch (error) {
    next(error);
  }
});

apiKeysRouter.post("/", async (req, res, next) => {
  try {
    const body = createApiKeySchema.parse(req.body);
    const userId = getUserScope(req);
    const result = await createApiKey(userId, body.name);
    res.status(201).json({
      ok: true,
      data: { ...result.key, rawKey: result.rawKey },
    });
  } catch (error) {
    next(error);
  }
});

apiKeysRouter.delete("/:keyId", async (req, res, next) => {
  try {
    const { keyId } = apiKeyIdParams.parse(req.params);
    const userId = getUserScope(req);
    const result = await revokeApiKey(userId, keyId);
    if (!result.ok) {
      return res.status(404).json(fail("API anahtari bulunamadi.", ErrorCode.NOT_FOUND));
    }
    return res.json({ ok: true });
  } catch (error) {
    return next(error);
  }
});
