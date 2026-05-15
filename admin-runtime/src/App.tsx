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
  <div className="flex min-h-screen items-center justify-center p-6">
    <div className="max-w-md text-center space-y-3">
      <h1 className="text-2xl font-semibold">DBCreate Admin</h1>
      <p className="text-slate-600">
        Bir admin paneline ulasmak icin URL'in sonuna panel slug'inizi
        ekleyin: <code className="bg-slate-200 px-1 py-0.5 rounded">/a/&lt;slug&gt;</code>
      </p>
    </div>
  </div>
);

const NotFound = () => (
  <div className="flex min-h-screen items-center justify-center p-6">
    <div className="max-w-md text-center space-y-2">
      <h1 className="text-3xl font-semibold">404</h1>
      <p className="text-slate-600">Sayfa bulunamadi.</p>
    </div>
  </div>
);
