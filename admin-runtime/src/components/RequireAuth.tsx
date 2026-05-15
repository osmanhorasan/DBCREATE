import { Navigate, useParams } from "react-router-dom";
import type { ReactNode } from "react";
import { getAuthState } from "../lib/auth";

export const RequireAuth = ({ children }: { children: ReactNode }) => {
  const { slug = "" } = useParams<{ slug: string }>();
  const auth = getAuthState(slug);
  if (!auth) {
    return <Navigate to={`/a/${slug}/login`} replace />;
  }
  return <>{children}</>;
};
