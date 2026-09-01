import { useQuery } from "@tanstack/react-query";
import { ApiClientError, type Project } from "@dbcreate/client";
import { useApi } from "@/lib/api";

export function isProjectMissing(err: unknown): boolean {
  return (
    err instanceof ApiClientError && (err.status === 404 || err.status === 400)
  );
}

export function useProject(projectId: string) {
  const api = useApi();
  return useQuery<Project>({
    queryKey: ["project", projectId],
    queryFn: () => api.projects.get(projectId),
    enabled: !!projectId,
    retry: false,
  });
}
