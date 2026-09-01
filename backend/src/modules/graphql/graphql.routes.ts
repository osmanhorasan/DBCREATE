/** Experimental: no Studio UI. REST is the supported public surface. */
import { Router } from "express";
import { z } from "zod";
import { executeGraphQL } from "./graphql.service";
import { ok } from "../../shared/response";

const graphqlSchema = z.object({
  query: z.string().min(1),
  variables: z.record(z.string(), z.unknown()).optional(),
});

const paramsSchema = z.object({
  projectId: z.string().uuid(),
});

export const graphqlRouter = Router({ mergeParams: true });

graphqlRouter.post("/", async (req, res, next) => {
  try {
    const { projectId } = paramsSchema.parse(req.params);
    const { query, variables } = graphqlSchema.parse(req.body);
    const result = await executeGraphQL(projectId, query, variables);
    if (result.errors) {
      return res.status(400).json(ok({ errors: result.errors }));
    }
    return res.json(ok(result.data));
  } catch (error) {
    return next(error);
  }
});
