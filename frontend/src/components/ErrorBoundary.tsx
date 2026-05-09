import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RotateCcw, Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useT } from "@/i18n/useT";

type Props = {
  children: ReactNode;
};

type State = {
  error: Error | null;
};

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (import.meta.env.DEV) {
       
      console.error("[ErrorBoundary]", error, info.componentStack);
    }
  }

  handleReset = () => {
    this.setState({ error: null });
  };

  render() {
    if (this.state.error) {
      return (
        <ErrorBoundaryFallback
          error={this.state.error}
          onReset={this.handleReset}
        />
      );
    }
    return this.props.children;
  }
}

function ErrorBoundaryFallback({
  error,
  onReset,
}: {
  error: Error;
  onReset: () => void;
}) {
  const t = useT();
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <Card className="w-full max-w-lg p-6">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold">{t("errorBoundary.title")}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {t("errorBoundary.description")}
            </p>
          </div>
        </div>

        <details className="rounded-md border border-border bg-muted/30 p-3 text-xs">
          <summary className="cursor-pointer select-none font-medium text-foreground">
            {t("errorBoundary.detailsLabel")}
          </summary>
          <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap wrap-break-word text-muted-foreground">
            {error.message}
            {error.stack ? `\n\n${error.stack}` : ""}
          </pre>
        </details>

        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => (window.location.href = "/projects")}>
            <Home className="h-4 w-4" />
            {t("errorBoundary.goHome")}
          </Button>
          <Button onClick={onReset}>
            <RotateCcw className="h-4 w-4" />
            {t("errorBoundary.retry")}
          </Button>
        </div>
      </Card>
    </div>
  );
}
