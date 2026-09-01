import { Router } from "express";
import { openApiDocument, openApiDocumentV1 } from "../../openapi";
import { buildPostmanCollection } from "./postman";

export const docsRouter = Router();

function getSpec(req: { header: (name: string) => string | undefined }): Record<string, unknown> {
  const acceptVersion = req.header("Accept-Version") || req.header("X-API-Version");
  if (acceptVersion === "v1") {
    return openApiDocumentV1;
  }
  return openApiDocument;
}

docsRouter.get("/openapi.json", (req, res) => {
  const spec = getSpec(req);
  if (req.query.download === "true") {
    res.setHeader(
      "Content-Disposition",
      "attachment; filename=\"dbcreate-openapi.json\"",
    );
  }
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.send(JSON.stringify(spec, null, 2));
});

docsRouter.get("/postman.json", (req, res) => {
  const spec = getSpec(req);
  const collection = buildPostmanCollection(spec, { auth: "studio" });
  if (req.query.download === "true") {
    res.setHeader(
      "Content-Disposition",
      "attachment; filename=\"dbcreate-postman-collection.json\"",
    );
  }
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.send(JSON.stringify(collection, null, 2));
});
