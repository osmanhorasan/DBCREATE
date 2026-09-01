import type { GraphQLSchema } from "graphql";

export type GraphQlCacheEntry = { schema: GraphQLSchema; tableMap: Map<string, string>; sdl: string };

const cache = new Map<string, GraphQlCacheEntry>();

export const getGraphQlCache = (projectId: string): GraphQlCacheEntry | undefined =>
  cache.get(projectId);

export const setGraphQlCache = (projectId: string, entry: GraphQlCacheEntry): void => {
  cache.set(projectId, entry);
};

export const invalidateGraphQlCache = (projectId: string): void => {
  cache.delete(projectId);
};
