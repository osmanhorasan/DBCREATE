import { Outlet, useNavigate, useParams } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { isProjectMissing, useProject } from "@/lib/useProject";
import { useT } from "@/i18n/useT";

export function ProjectLayout() {
  const { projectId = "" } = useParams<{ projectId: string }>();
  const projectQ = useProject(projectId);
  const t = useT();
  const navigate = useNavigate();

  if (!projectId || (projectQ.isError && isProjectMissing(projectQ.error))) {
    return <NotFoundPage />;
  }

  if (projectQ.isError) {
    const message =
      projectQ.error instanceof Error ? projectQ.error.message : t("errorCode.fallback");
    return (
      <div className="flex min-h-[70vh] items-center justify-center p-6">
        <Card className="w-full max-w-lg space-y-3 p-8 text-center">
          <p className="text-sm text-destructive">{message}</p>
          <Button variant="outline" onClick={() => navigate("/projects")}>
            {t("notFound.backProjects")}
          </Button>
        </Card>
      </div>
    );
  }

  if (projectQ.isLoading || !projectQ.data) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        {t("common.loadingPage")}
      </div>
    );
  }

  return <Outlet />;
}
