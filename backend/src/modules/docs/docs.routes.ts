import { Router } from "express";
import { openApiDocument } from "../../openapi";
import { buildPostmanCollection } from "./postman";

export const docsRouter = Router();

docsRouter.get("/openapi.json", (req, res) => {
  if (req.query.download === "true") {
    res.setHeader(
      "Content-Disposition",
      "attachment; filename=\"dbcreate-openapi.json\"",
    );
  }
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.send(JSON.stringify(openApiDocument, null, 2));
});

docsRouter.get("/postman.json", (req, res) => {
  const collection = buildPostmanCollection(openApiDocument as never);
  if (req.query.download === "true") {
    res.setHeader(
      "Content-Disposition",
      "attachment; filename=\"dbcreate-postman-collection.json\"",
    );
  }
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.send(JSON.stringify(collection, null, 2));
});
