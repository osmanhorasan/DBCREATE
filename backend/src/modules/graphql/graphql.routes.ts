import { Router } from "express";
import { z } from "zod";
import { executeGraphQL, getGraphQlSdl } from "./graphql.service";
import { ok } from "../../shared/response";

const graphqlSchema = z.object({
  query: z.string().min(1),
  variables: z.record(z.string(), z.unknown()).optional(),
});

const paramsSchema = z.object({
  projectId: z.string().uuid(),
});

export const graphqlRouter = Router({ mergeParams: true });

graphqlRouter.get("/schema", async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const sdl = await getGraphQlSdl(projectId);
    return res.json(ok({ sdl }));
  } catch (error) {
    return next(error);
  }
});

graphqlRouter.post("/", async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const { query, variables } = graphqlSchema.parse(req.body);
    const result = await executeGraphQL(projectId, query, variables);
    if (result.errors) {
      return res.status(200).json(ok({ data: null, errors: result.errors }));
    }
    return res.json(ok({ data: result.data, errors: null }));
  } catch (error) {
    return next(error);
  }
});
