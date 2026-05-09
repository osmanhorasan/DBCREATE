import { useNavigate } from "react-router-dom";
import { Compass, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useT } from "@/i18n/useT";

export function NotFoundPage() {
  const t = useT();
  const navigate = useNavigate();
  return (
    <div className="flex min-h-[70vh] items-center justify-center p-6">
      <Card className="w-full max-w-lg p-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Compass className="h-6 w-6" />
        </div>
        <div className="mb-1 text-5xl font-semibold tracking-tight">
          {t("notFound.code")}
        </div>
        <h1 className="text-xl font-semibold">{t("notFound.title")}</h1>
        <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
          {t("notFound.description")}
        </p>
        <div className="mt-6 flex justify-center">
          <Button onClick={() => navigate("/projects")}>
            {t("notFound.backProjects")}
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </Card>
    </div>
  );
}
