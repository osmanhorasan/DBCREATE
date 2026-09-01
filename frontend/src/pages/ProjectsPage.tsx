import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useApi } from "@/lib/api";
import { useAuth } from "@/store/auth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { OnboardingWizard } from "@/components/OnboardingWizard";
import { ProjectsGridSkeleton } from "@/components/skeletons";
import { useT } from "@/i18n/useT";
import { useFormatDate } from "@/i18n/format";
import type { MessageKey } from "@/i18n/messages";
import type { Project } from "@dbcreate/client";
import {
  ArrowRight,
  Columns3,
  Database,
  FileDown,
  Folder,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Table2,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";

type SortKey = "updated_desc" | "updated_asc" | "created_desc" | "created_asc" | "name_asc" | "name_desc";

const SORT_OPTIONS: { value: SortKey; labelKey: MessageKey }[] = [
  { value: "updated_desc", labelKey: "projects.sort.updatedDesc" },
  { value: "updated_asc", labelKey: "projects.sort.updatedAsc" },
  { value: "created_desc", labelKey: "projects.sort.createdDesc" },
  { value: "created_asc", labelKey: "projects.sort.createdAsc" },
  { value: "name_asc", labelKey: "projects.sort.nameAsc" },
  { value: "name_desc", labelKey: "projects.sort.nameDesc" },
];

const SORT_KEY_STORAGE = "dbcreate.projects.sort";

const guideSteps: Array<{ labelKey: MessageKey; icon: typeof Sparkles }> = [
  { labelKey: "onboarding.guide.stepProject", icon: Sparkles },
  { labelKey: "onboarding.guide.stepSchema", icon: Columns3 },
  { labelKey: "onboarding.guide.stepRows", icon: Table2 },
  { labelKey: "onboarding.guide.stepExport", icon: FileDown },
];

const isSortKey = (value: string): value is SortKey =>
  SORT_OPTIONS.some((opt) => opt.value === value);

function compareProjects(a: Project, b: Project, key: SortKey): number {
  switch (key) {
    case "updated_desc":
      return b.updated_at.localeCompare(a.updated_at);
    case "updated_asc":
      return a.updated_at.localeCompare(b.updated_at);
    case "created_desc":
      return b.created_at.localeCompare(a.created_at);
    case "created_asc":
      return a.created_at.localeCompare(b.created_at);
    case "name_asc":
      return a.name.localeCompare(b.name, "tr", { sensitivity: "base" });
    case "name_desc":
      return b.name.localeCompare(a.name, "tr", { sensitivity: "base" });
  }
}

export function ProjectsPage() {
  const api = useApi();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const user = useAuth((s) => s.user);
  const t = useT();
  const formatDate = useFormatDate();
  const [searchParams, setSearchParams] = useSearchParams();
  const createOpen = searchParams.get("new") === "1";
  const setCreateOpen = (open: boolean) => {
    const next = new URLSearchParams(searchParams);
    if (open) next.set("new", "1");
    else next.delete("new");
    setSearchParams(next, { replace: true });
  };

  const [name, setName] = useState("");
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [editName, setEditName] = useState("");
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [restoreFileName, setRestoreFileName] = useState("");
  const [restorePayload, setRestorePayload] = useState<unknown>(null);
  const [restoreNewName, setRestoreNewName] = useState("");
  const [restoreFileError, setRestoreFileError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Project | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const guideDismissKey = `dbcreate.gettingStarted.dismissed.${user?.id ?? "anon"}`;
  const [guideDismissed, setGuideDismissed] = useState(() => {
    if (typeof localStorage === "undefined") return false;
    return localStorage.getItem(`dbcreate.gettingStarted.dismissed.${user?.id ?? "anon"}`) === "1";
  });
  const [sortKey, setSortKey] = useState<SortKey>(() => {
    if (typeof localStorage === "undefined") return "updated_desc";
    const stored = localStorage.getItem(SORT_KEY_STORAGE);
    return stored && isSortKey(stored) ? stored : "updated_desc";
  });

  useEffect(() => {
    try {
      localStorage.setItem(SORT_KEY_STORAGE, sortKey);
    } catch {
      // ignore quota errors
    }
  }, [sortKey]);

  const projectsQ = useQuery({
    queryKey: ["projects"],
    queryFn: () => api.projects.list(),
  });

  const visibleProjects = useMemo(() => {
    if (!projectsQ.data) return [] as Project[];
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? projectsQ.data.filter((p) => p.name.toLowerCase().includes(q))
      : projectsQ.data;
    return [...filtered].sort((a, b) => compareProjects(a, b, sortKey));
  }, [projectsQ.data, searchQuery, sortKey]);

  const onboardingKey = `dbcreate.onboarded.${user?.id ?? "anon"}`;
  const [onboardingDismissed, setOnboardingDismissed] = useState(() => {
    if (typeof localStorage === "undefined") return false;
    return localStorage.getItem(onboardingKey) === "1";
  });
  const [manualWizardOpen, setManualWizardOpen] = useState(false);
  const onboardingOpen = manualWizardOpen
    || (!onboardingDismissed && projectsQ.data !== undefined && projectsQ.data.length === 0);

  const closeOnboarding = () => {
    setManualWizardOpen(false);
    setOnboardingDismissed(true);
    try {
      localStorage.setItem(onboardingKey, "1");
    } catch {
      // ignore quota errors
    }
  };

  const dismissGuide = () => {
    setGuideDismissed(true);
    try {
      localStorage.setItem(guideDismissKey, "1");
    } catch {
      // ignore quota errors
    }
  };

  const createMut = useMutation({
    mutationFn: (n: string) => api.projects.create({ name: n }),
    onSuccess: (project) => {
      setCreateOpen(false);
      setName("");
      qc.invalidateQueries({ queryKey: ["projects"] });
      navigate(`/projects/${project.id}`);
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => api.projects.delete(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["projects"] }),
  });

  const renameMut = useMutation({
    mutationFn: (input: { id: string; name: string }) =>
      api.projects.rename(input.id, input.name),
    onSuccess: () => {
      setEditingProject(null);
      setEditName("");
      qc.invalidateQueries({ queryKey: ["projects"] });
      toast.success(t("projects.rename.success"));
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : t("projects.rename.error")),
  });

  const restoreMut = useMutation({
    mutationFn: (input: { payload: unknown; newName: string | undefined }) =>
      api.backup.restore(input.payload, input.newName),
    onSuccess: (result) => {
      setRestoreOpen(false);
      setRestorePayload(null);
      setRestoreFileName("");
      setRestoreNewName("");
      setRestoreFileError(null);
      qc.invalidateQueries({ queryKey: ["projects"] });
      toast.success(
        t("projects.restore.success", {
          name: result.name,
          count: result.tableCount,
        }),
      );
      navigate(`/projects/${result.projectId}`);
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : t("projects.restore.error")),
  });

  const closeRestore = () => {
    setRestoreOpen(false);
    setRestorePayload(null);
    setRestoreFileName("");
    setRestoreNewName("");
    setRestoreFileError(null);
  };

  return (
    <div className="p-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{t("projects.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("projects.subtitle")}</p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="ghost"
            onClick={() => setManualWizardOpen(true)}
            title={t("projects.actions.wizard")}
          >
            <Sparkles className="h-4 w-4" />
            {t("projects.actions.wizard")}
          </Button>
          <Button variant="outline" onClick={() => setRestoreOpen(true)}>
            <Upload className="h-4 w-4" />
            {t("projects.actions.restore")}
          </Button>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            {t("projects.actions.new")}
          </Button>
        </div>
      </div>

      {projectsQ.data && projectsQ.data.length > 0 && !guideDismissed && (
        <Card className="mb-4 overflow-hidden border-primary/30 bg-primary/5">
          <div className="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Database className="h-5 w-5" />
              </div>
              <div>
                <div className="font-semibold">{t("onboarding.guide.title")}</div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("onboarding.guide.description")}
                </p>
                <div className="mt-3 grid grid-cols-1 gap-2 text-xs text-muted-foreground sm:grid-cols-2">
                  {guideSteps.map(({ labelKey, icon: Icon }) => (
                    <div key={labelKey} className="flex items-center gap-2">
                      <Icon className="h-3.5 w-3.5 text-primary" />
                      <span>{t(labelKey)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2 lg:justify-end">
              <Button variant="outline" size="sm" onClick={() => setManualWizardOpen(true)}>
                <Sparkles className="h-3.5 w-3.5" />
                {t("onboarding.guide.openWizard")}
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
              <Button variant="ghost" size="sm" onClick={dismissGuide}>
                {t("onboarding.guide.dismiss")}
              </Button>
            </div>
          </div>
        </Card>
      )}

      {projectsQ.isLoading && <ProjectsGridSkeleton />}
      {projectsQ.error && (
        <Card className="border-destructive p-4 text-sm text-destructive">
          {(projectsQ.error as Error).message}
        </Card>
      )}

      {projectsQ.data && projectsQ.data.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-48">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t("projects.search.placeholder")}
              className="pl-9"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-accent"
                title={t("projects.search.clear")}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <Select
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as SortKey)}
            className="w-auto min-w-52"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {t(opt.labelKey)}
              </option>
            ))}
          </Select>
          <span className="text-xs text-muted-foreground">
            {visibleProjects.length} / {projectsQ.data.length}
          </span>
        </div>
      )}

      {projectsQ.data && projectsQ.data.length === 0 && (
        <Card className="flex flex-col items-center gap-4 p-12 text-center">
          <Folder className="h-10 w-10 text-muted-foreground" />
          <div>
            <p className="font-medium">{t("projects.empty.title")}</p>
            <p className="text-sm text-muted-foreground">
              {t("projects.empty.description")}
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={() => setManualWizardOpen(true)}>
              <Sparkles className="h-4 w-4" />
              {t("projects.empty.openWizard")}
            </Button>
            <Button variant="outline" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              {t("projects.empty.createBlank")}
            </Button>
            <Button variant="ghost" onClick={() => setRestoreOpen(true)}>
              <Upload className="h-4 w-4" />
              {t("projects.empty.restore")}
            </Button>
          </div>
        </Card>
      )}

      {projectsQ.data && projectsQ.data.length > 0 && visibleProjects.length === 0 && (
        <Card className="flex flex-col items-center gap-2 p-8 text-center text-sm text-muted-foreground">
          <Search className="h-6 w-6" />
          <span>"{searchQuery}" — {t("projects.search.empty")}</span>
          <Button variant="ghost" size="sm" onClick={() => setSearchQuery("")}>
            {t("projects.search.clear")}
          </Button>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {visibleProjects.map((p: Project) => (
          <Card key={p.id} className="group flex items-center justify-between p-4 transition hover:border-primary">
            <Link to={`/projects/${p.id}`} className="flex flex-1 flex-col gap-1">
              <div className="flex items-center gap-2 font-medium">
                <Folder className="h-4 w-4 text-primary" />
                {p.name}
              </div>
              <div className="text-xs text-muted-foreground">
                {formatDate(p.updated_at)}
              </div>
            </Link>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => {
                  setEditingProject(p);
                  setEditName(p.name);
                }}
                title={t("projects.card.editName")}
              >
                <Pencil className="h-4 w-4 text-muted-foreground" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setPendingDelete(p)}
                title={t("projects.card.deleteTitle")}
              >
                <Trash2 className="h-4 w-4 text-muted-foreground" />
              </Button>
            </div>
          </Card>
        ))}
      </div>

      <Dialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title={t("projects.create.title")}
        description={t("projects.create.description")}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim().length > 0) createMut.mutate(name.trim());
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label htmlFor="proj-name">{t("projects.create.nameLabel")}</Label>
            <Input
              id="proj-name"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("projects.create.namePlaceholder")}
            />
          </div>
          {createMut.error && (
            <div className="text-sm text-destructive">
              {(createMut.error as Error).message}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={createMut.isPending}>
              {createMut.isPending
                ? t("projects.create.submitting")
                : t("projects.create.submit")}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={!!editingProject}
        onOpenChange={() => setEditingProject(null)}
        title={t("projects.rename.title")}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const nextName = editName.trim();
            if (!editingProject || !nextName) return;
            if (nextName === editingProject.name) {
              setEditingProject(null);
              return;
            }
            renameMut.mutate({ id: editingProject.id, name: nextName });
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label>{t("projects.create.nameLabel")}</Label>
            <Input
              autoFocus
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
            />
          </div>
          {renameMut.error && (
            <div className="text-sm text-destructive">
              {(renameMut.error as Error).message}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setEditingProject(null)}>
              {t("common.cancel")}
            </Button>
            <Button
              type="submit"
              disabled={renameMut.isPending || editName.trim().length === 0}
            >
              {renameMut.isPending
                ? t("projects.rename.submitting")
                : t("common.save")}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={restoreOpen}
        onOpenChange={(open) => (open ? setRestoreOpen(true) : closeRestore())}
        title={t("projects.restore.title")}
        description={t("projects.restore.description")}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!restorePayload) return;
            const trimmedName = restoreNewName.trim();
            restoreMut.mutate({
              payload: restorePayload,
              newName: trimmedName.length > 0 ? trimmedName : undefined,
            });
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label>{t("projects.restore.fileLabel")}</Label>
            <Input
              type="file"
              accept=".json,application/json"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) {
                  setRestorePayload(null);
                  setRestoreFileName("");
                  setRestoreFileError(null);
                  return;
                }
                setRestoreFileName(file.name);
                try {
                  const text = await file.text();
                  const parsed = JSON.parse(text);
                  setRestorePayload(parsed);
                  setRestoreFileError(null);
                } catch (err) {
                  setRestorePayload(null);
                  setRestoreFileError(
                    err instanceof Error ? err.message : t("projects.restore.parseError"),
                  );
                }
              }}
            />
            {restoreFileName && (
              <p className="text-xs text-muted-foreground">{restoreFileName}</p>
            )}
            {restoreFileError && (
              <p className="text-xs text-destructive">{restoreFileError}</p>
            )}
          </div>
          <div className="space-y-2">
            <Label>{t("projects.restore.newNameLabel")}</Label>
            <Input
              value={restoreNewName}
              onChange={(e) => setRestoreNewName(e.target.value)}
              placeholder={t("projects.restore.newNamePlaceholder")}
            />
          </div>
          {restoreMut.error && (
            <div className="text-sm text-destructive">
              {(restoreMut.error as Error).message}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={closeRestore}>
              {t("common.cancel")}
            </Button>
            <Button
              type="submit"
              disabled={restoreMut.isPending || !restorePayload || !!restoreFileError}
            >
              {restoreMut.isPending
                ? t("projects.restore.submitting")
                : t("projects.restore.submit")}
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={!!pendingDelete}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        title={t("projects.card.deleteTitle")}
        description={
          pendingDelete
            ? t("projects.card.deleteConfirm", { name: pendingDelete.name })
            : undefined
        }
        onConfirm={() => {
          if (pendingDelete) deleteMut.mutate(pendingDelete.id);
          setPendingDelete(null);
        }}
      />

      <OnboardingWizard open={onboardingOpen} onClose={closeOnboarding} />
    </div>
  );
}
