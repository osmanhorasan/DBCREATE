import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { useApi } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowLeft, Database, FilePlus, PackageSearch, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n/useT";

type Choice =
  | { kind: "blank" }
  | { kind: "template"; key: string; name: string };

type OnboardingWizardProps = {
  open: boolean;
  onClose: () => void;
};

export function OnboardingWizard({ open, onClose }: OnboardingWizardProps) {
  const api = useApi();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const tx = useT();
  const [choice, setChoice] = useState<Choice | null>(null);
  const [name, setName] = useState("");

  const tplQ = useQuery({
    queryKey: ["templates"],
    queryFn: () => api.templates.list(),
    enabled: open,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!open) {
      setChoice(null);
      setName("");
    }
  }, [open]);

  const createBlank = useMutation({
    mutationFn: (n: string) => api.projects.create({ name: n }),
    onSuccess: (project) => {
      qc.invalidateQueries({ queryKey: ["projects"] });
      toast.success(tx("onboarding.success.blank", { name: project.name }));
      onClose();
      navigate(`/projects/${project.id}`);
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : tx("onboarding.error.create")),
  });

  const createFromTemplate = useMutation({
    mutationFn: (input: { template: string; name: string }) =>
      api.templates.create(input.template, input.name),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["projects"] });
      toast.success(tx("onboarding.success.template"));
      onClose();
      navigate(`/projects/${data.projectId}`);
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : tx("onboarding.error.template")),
  });

  const isPending = createBlank.isPending || createFromTemplate.isPending;

  const handleSubmit = () => {
    const trimmed = name.trim();
    if (!choice || trimmed.length === 0) return;
    if (choice.kind === "blank") {
      createBlank.mutate(trimmed);
    } else {
      createFromTemplate.mutate({ template: choice.key, name: trimmed });
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={
        choice ? tx("onboarding.titleName") : tx("onboarding.titleSelect")
      }
      description={
        choice
          ? choice.kind === "blank"
            ? tx("onboarding.descBlank")
            : tx("onboarding.descTemplate", { name: choice.name })
          : tx("onboarding.descSelect")
      }
      className="max-w-2xl"
    >
      {!choice && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => {
              setChoice({ kind: "blank" });
              setName(tx("onboarding.defaultName"));
            }}
            className="flex w-full items-start gap-3 rounded-lg border bg-card p-4 text-left transition-colors hover:border-primary hover:bg-accent/40"
          >
            <FilePlus className="mt-0.5 h-5 w-5 text-primary" />
            <div className="flex-1">
              <div className="font-medium">{tx("onboarding.blank.title")}</div>
              <p className="text-xs text-muted-foreground">
                {tx("onboarding.blank.description")}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-2 px-1 pt-2">
            <PackageSearch className="h-4 w-4 text-muted-foreground" />
            <span className="text-xs uppercase tracking-wider text-muted-foreground">
              {tx("onboarding.templates.heading")}
            </span>
            {tplQ.isLoading && (
              <span className="text-xs text-muted-foreground">{tx("common.loading")}</span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {tplQ.data?.map((tpl) => (
              <button
                key={tpl.key}
                type="button"
                onClick={() => {
                  setChoice({ kind: "template", key: tpl.key, name: tpl.name });
                  setName(tpl.name);
                }}
                className="flex items-start gap-3 rounded-lg border bg-card p-3 text-left transition-colors hover:border-primary hover:bg-accent/40"
              >
                <Sparkles className="mt-0.5 h-4 w-4 text-primary" />
                <div className="flex-1">
                  <div className="text-sm font-medium">{tpl.name}</div>
                  <p className="text-xs text-muted-foreground">{tpl.description}</p>
                </div>
              </button>
            ))}
            {tplQ.data?.length === 0 && (
              <div className="rounded border border-dashed p-3 text-center text-xs text-muted-foreground">
                {tx("onboarding.templates.empty")}
              </div>
            )}
          </div>

          <div className="flex justify-end pt-2">
            <Button variant="ghost" size="sm" onClick={onClose}>
              {tx("onboarding.skip")}
            </Button>
          </div>
        </div>
      )}

      {choice && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit();
          }}
          className="space-y-4"
        >
          <div
            className={cn(
              "flex items-center gap-3 rounded-md border p-3 text-sm",
              "bg-accent/30",
            )}
          >
            {choice.kind === "blank" ? (
              <FilePlus className="h-4 w-4 text-primary" />
            ) : (
              <Sparkles className="h-4 w-4 text-primary" />
            )}
            <span className="font-medium">
              {choice.kind === "blank"
                ? tx("onboarding.choice.blank")
                : choice.name}
            </span>
          </div>

          <div className="space-y-2">
            <Label htmlFor="onboarding-project-name">{tx("onboarding.nameLabel")}</Label>
            <Input
              id="onboarding-project-name"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={tx("projects.create.namePlaceholder")}
            />
          </div>

          {(createBlank.error || createFromTemplate.error) && (
            <div className="text-sm text-destructive">
              {((createBlank.error || createFromTemplate.error) as Error).message}
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setChoice(null)}
              disabled={isPending}
            >
              <ArrowLeft className="h-4 w-4" />
              {tx("onboarding.back")}
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={onClose} disabled={isPending}>
                {tx("common.cancel")}
              </Button>
              <Button type="submit" disabled={isPending || name.trim().length === 0}>
                <Database className="h-4 w-4" />
                {isPending ? tx("onboarding.submitting") : tx("onboarding.submit")}
              </Button>
            </div>
          </div>
        </form>
      )}
    </Dialog>
  );
}
