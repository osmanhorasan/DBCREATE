import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AppShell } from "@/components/layout/AppShell";
import { Toaster } from "sonner";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { useT } from "@/i18n/useT";

const LoginPage = lazy(() =>
  import("@/pages/LoginPage").then((m) => ({ default: m.LoginPage })),
);
const RegisterPage = lazy(() =>
  import("@/pages/RegisterPage").then((m) => ({ default: m.RegisterPage })),
);
const ProjectsPage = lazy(() =>
  import("@/pages/ProjectsPage").then((m) => ({ default: m.ProjectsPage })),
);
const ProjectDetailPage = lazy(() =>
  import("@/pages/ProjectDetailPage").then((m) => ({ default: m.ProjectDetailPage })),
);
const RowsPage = lazy(() =>
  import("@/pages/RowsPage").then((m) => ({ default: m.RowsPage })),
);
const TemplatesPage = lazy(() =>
  import("@/pages/TemplatesPage").then((m) => ({ default: m.TemplatesPage })),
);
const AuditPage = lazy(() =>
  import("@/pages/AuditPage").then((m) => ({ default: m.AuditPage })),
);
const SettingsPage = lazy(() =>
  import("@/pages/SettingsPage").then((m) => ({ default: m.SettingsPage })),
);
const SnapshotsPage = lazy(() =>
  import("@/pages/SnapshotsPage").then((m) => ({ default: m.SnapshotsPage })),
);
const ExportPage = lazy(() =>
  import("@/pages/ExportPage").then((m) => ({ default: m.ExportPage })),
);
const RelationsPage = lazy(() =>
  import("@/pages/RelationsPage").then((m) => ({ default: m.RelationsPage })),
);
const RestApiPage = lazy(() =>
  import("@/pages/RestApiPage").then((m) => ({ default: m.RestApiPage })),
);
const AdminPanelPage = lazy(() =>
  import("@/pages/AdminPanelPage").then((m) => ({ default: m.AdminPanelPage })),
);
const WebhooksPage = lazy(() =>
  import("@/pages/WebhooksPage").then((m) => ({ default: m.WebhooksPage })),
);
const ViewsPage = lazy(() =>
  import("@/pages/ViewsPage").then((m) => ({ default: m.ViewsPage })),
);
const ExternalConnectionsPage = lazy(() =>
  import("@/pages/ExternalConnectionsPage").then((m) => ({ default: m.ExternalConnectionsPage })),
);
const MembersPage = lazy(() =>
  import("@/pages/MembersPage").then((m) => ({ default: m.MembersPage })),
);
const PluginsPage = lazy(() =>
  import("@/pages/PluginsPage").then((m) => ({ default: m.PluginsPage })),
);
const NotFoundPage = lazy(() =>
  import("@/pages/NotFoundPage").then((m) => ({ default: m.NotFoundPage })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false, refetchOnWindowFocus: false },
  },
});

function RouteFallback() {
  const t = useT();
  return (
    <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
      {t("common.loadingPage")}
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ErrorBoundary>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route path="/" element={<Navigate to="/projects" replace />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route element={<AppShell />}>
                <Route index element={<Navigate to="/projects" replace />} />
                <Route path="/projects" element={<ProjectsPage />} />
                <Route path="/projects/:projectId" element={<ProjectDetailPage />} />
                <Route path="/projects/:projectId/snapshots" element={<SnapshotsPage />} />
                <Route path="/projects/:projectId/relations" element={<RelationsPage />} />
                <Route path="/projects/:projectId/export" element={<ExportPage />} />
                <Route path="/projects/:projectId/rest-api" element={<RestApiPage />} />
                <Route path="/projects/:projectId/admin-panel" element={<AdminPanelPage />} />
                <Route path="/projects/:projectId/webhooks" element={<WebhooksPage />} />
                <Route path="/projects/:projectId/views" element={<ViewsPage />} />
                <Route path="/projects/:projectId/external" element={<ExternalConnectionsPage />} />
                <Route path="/projects/:projectId/members" element={<MembersPage />} />
                <Route path="/projects/:projectId/plugins" element={<PluginsPage />} />
                <Route
                  path="/projects/:projectId/tables/:tableId/rows"
                  element={<RowsPage />}
                />
                <Route path="/templates" element={<TemplatesPage />} />
                <Route path="/audit" element={<AuditPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </BrowserRouter>
      <Toaster richColors position="top-right" />
    </QueryClientProvider>
  );
}
