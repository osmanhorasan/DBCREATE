import { Navigate, Route, Routes } from "react-router-dom";
import { LoginPage } from "./pages/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { ResourceListPage } from "./pages/ResourceListPage";
import { ResourceCreatePage } from "./pages/ResourceCreatePage";
import { ResourceEditPage } from "./pages/ResourceEditPage";
import { FIXED_PANEL_SLUG } from "./lib/config";

export const App = () => {
  return (
    <Routes>
      <Route
        path="/"
        element={
          FIXED_PANEL_SLUG ? (
            <Navigate to={`/a/${FIXED_PANEL_SLUG}`} replace />
          ) : (
            <SlugChooser />
          )
        }
      />
      <Route path="/a/:slug/login" element={<LoginPage />} />
      <Route path="/a/:slug" element={<DashboardPage />} />
      <Route
        path="/a/:slug/resources/:tableName"
        element={<ResourceListPage />}
      />
      <Route
        path="/a/:slug/resources/:tableName/new"
        element={<ResourceCreatePage />}
      />
      <Route
        path="/a/:slug/resources/:tableName/:rowId"
        element={<ResourceEditPage />}
      />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
};

const SlugChooser = () => (
  <div className="flex min-h-full items-center justify-center p-6">
    <div className="max-w-md space-y-3 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">DBCreate Admin</h1>
      <p className="text-sm text-muted-foreground">
        Bir admin paneline ulaşmak için URL’in sonuna panel slug’ınızı ekleyin:{" "}
        <code className="rounded bg-muted px-1 py-0.5">/a/&lt;slug&gt;</code>
      </p>
    </div>
  </div>
);

const NotFound = () => (
  <div className="flex min-h-full items-center justify-center p-6">
    <div className="max-w-md space-y-2 text-center">
      <h1 className="text-3xl font-semibold">404</h1>
      <p className="text-sm text-muted-foreground">Sayfa bulunamadı.</p>
    </div>
  </div>
);
