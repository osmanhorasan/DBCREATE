import { Router } from "express";
import { changePasswordSchema, loginSchema, registerSchema } from "./auth.schema";
import {
  changePassword,
  loginUser,
  logoutUser,
  refreshToken,
  registerUser,
} from "./auth.service";
import { fail, ok } from "../../shared/response";
import { ErrorCode } from "../../shared/errorCodes";

export const authRouter = Router();

const extractBearer = (authorization: string | undefined): string | null => {
  if (!authorization) return null;
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  return match && match[1] ? match[1] : null;
};

authRouter.post("/register", async (req, res, next) => {
  try {
    const body = registerSchema.parse(req.body);
    const result = await registerUser(body.email, body.password);

    if (!result.ok) {
      return res.status(409).json(fail("Bu e-posta zaten kayitli.", ErrorCode.CONFLICT));
    }

    return res.status(201).json(ok(result.data));
  } catch (error) {
    return next(error);
  }
});

authRouter.post("/login", async (req, res, next) => {
  try {
    const body = loginSchema.parse(req.body);
    const result = await loginUser(body.email, body.password);

    if (!result.ok) {
      return res.status(401).json(fail("E-posta veya parola hatali.", ErrorCode.UNAUTHORIZED));
    }

    return res.json(ok(result.data));
  } catch (error) {
    return next(error);
  }
});

authRouter.post("/logout", async (req, res, next) => {
  try {
    const token = extractBearer(req.header("authorization"));
    if (token) await logoutUser(token);
    return res.json(ok({ loggedOut: true }));
  } catch (error) {
    return next(error);
  }
});

authRouter.post("/refresh", async (req, res, next) => {
  try {
    const token = extractBearer(req.header("authorization"));
    if (!token) return res.status(401).json(fail("Token gerekli.", ErrorCode.UNAUTHORIZED));
    const result = await refreshToken(token);
    if (!result.ok) return res.status(401).json(fail("Token gecersiz veya suresi dolmus.", ErrorCode.UNAUTHORIZED));
    return res.json(ok(result.data));
  } catch (error) {
    return next(error);
  }
});

authRouter.get("/me", (req, res) => {
  if (!req.user) {
    return res.status(401).json(fail("Token gerekli.", ErrorCode.UNAUTHORIZED));
  }
  return res.json(ok({ user: req.user }));
});

authRouter.patch("/me/password", async (req, res, next) => {
  try {
    if (!req.user) return res.status(401).json(fail("Token gerekli.", ErrorCode.UNAUTHORIZED));
    const body = changePasswordSchema.parse(req.body);
    const token = extractBearer(req.header("authorization")) ?? "";
    const result = await changePassword(
      req.user.id,
      body.currentPassword,
      body.newPassword,
      token,
    );
    if (!result.ok) {
      if (result.reason === "user_not_found") {
        return res.status(404).json(fail("Kullanici bulunamadi.", ErrorCode.NOT_FOUND));
      }
      if (result.reason === "invalid_current_password") {
        return res.status(401).json(fail("Mevcut sifre hatali.", ErrorCode.UNAUTHORIZED));
      }
      return res.status(400).json(fail("Yeni sifre mevcut sifre ile ayni olamaz.", ErrorCode.VALIDATION));
    }
    return res.json(ok(result.data));
  } catch (error) {
    return next(error);
  }
});
