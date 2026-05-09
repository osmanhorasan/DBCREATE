import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { useApi } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PackageSearch } from "lucide-react";
import { useT } from "@/i18n/useT";

export function TemplatesPage() {
  const api = useApi();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const t = useT();
  const [picked, setPicked] = useState<string | null>(null);
  const [name, setName] = useState("");
  const tplQ = useQuery({ queryKey: ["templates"], queryFn: () => api.templates.list() });

  const createMut = useMutation({
    mutationFn: (input: { template: string; name: string }) =>
      api.templates.create(input.template, input.name),
    onSuccess: (data) => {
      setPicked(null);
      setName("");
      qc.invalidateQueries({ queryKey: ["projects"] });
      navigate(`/projects/${data.projectId}`);
    },
  });

  return (
    <div className="p-6">
      <div className="mb-4">
        <h1 className="text-2xl font-semibold">{t("templates.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("templates.subtitle")}</p>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {tplQ.data?.map((tpl) => (
          <Card key={tpl.key}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <PackageSearch className="h-4 w-4 text-primary" />
                {tpl.name}
              </CardTitle>
              <CardDescription>{tpl.description}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                onClick={() => {
                  setPicked(tpl.key);
                  setName(tpl.name);
                }}
              >
                {t("templates.useThis")}
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog
        open={!!picked}
        onOpenChange={() => setPicked(null)}
        title={t("templates.dialog.title")}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (picked && name.trim()) createMut.mutate({ template: picked, name: name.trim() });
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label>{t("templates.dialog.nameLabel")}</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          {createMut.error && (
            <div className="text-sm text-destructive">
              {(createMut.error as Error).message}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setPicked(null)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={createMut.isPending}>
              {createMut.isPending ? t("projects.create.submitting") : t("common.create")}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
