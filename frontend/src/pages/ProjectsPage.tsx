import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useApi } from "@/lib/api";
import { useAuth } from "@/store/auth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { OnboardingWizard } from "@/components/OnboardingWizard";
import type { Project } from "@dbcreate/client";
import { Trash2, Plus, Folder, Pencil, Search, Sparkles, Upload, X } from "lucide-react";
import { toast } from "sonner";

type SortKey = "updated_desc" | "updated_asc" | "created_desc" | "created_asc" | "name_asc" | "name_desc";

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "updated_desc", label: "Son guncelleme (yeni)" },
  { value: "updated_asc", label: "Son guncelleme (eski)" },
  { value: "created_desc", label: "Olusturulma (yeni)" },
  { value: "created_asc", label: "Olusturulma (eski)" },
  { value: "name_asc", label: "Ad (A-Z)" },
  { value: "name_desc", label: "Ad (Z-A)" },
];

const SORT_KEY_STORAGE = "dbcreate.projects.sort";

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
  const [searchParams, setSearchParams] = useSearchParams();
  const [createOpen, setCreateOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);

  useEffect(() => {
    if (searchParams.get("new") === "1") {
      setCreateOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete("new");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);
  const [name, setName] = useState("");
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [editName, setEditName] = useState("");
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [restoreFileName, setRestoreFileName] = useState("");
  const [restorePayload, setRestorePayload] = useState<unknown>(null);
  const [restoreNewName, setRestoreNewName] = useState("");
  const [restoreFileError, setRestoreFileError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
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
  useEffect(() => {
    if (!projectsQ.data) return;
    if (projectsQ.data.length > 0) return;
    if (typeof localStorage === "undefined") return;
    if (localStorage.getItem(onboardingKey) === "1") return;
    setOnboardingOpen(true);
  }, [projectsQ.data, onboardingKey]);

  const closeOnboarding = () => {
    setOnboardingOpen(false);
    try {
      localStorage.setItem(onboardingKey, "1");
    } catch {
      // ignore quota errors
    }
  };

  const createMut = useMutation({
    mutationFn: (n: string) => api.projects.create({ name: n }),
    onSuccess: () => {
      setCreateOpen(false);
      setName("");
      qc.invalidateQueries({ queryKey: ["projects"] });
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
      toast.success("Proje adi guncellendi");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Proje adi guncellenemedi"),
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
      toast.success(`'${result.name}' projesi olusturuldu (${result.tableCount} tablo)`);
      navigate(`/projects/${result.projectId}`);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Geri yukleme basarisiz"),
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
          <h1 className="text-2xl font-semibold">Projeler</h1>
          <p className="text-sm text-muted-foreground">
            Veritabani semani panel uzerinden yonet.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={() => setOnboardingOpen(true)} title="Sihirbaz">
            <Sparkles className="h-4 w-4" />
            Sihirbaz
          </Button>
          <Button variant="outline" onClick={() => setRestoreOpen(true)}>
            <Upload className="h-4 w-4" />
            Backup'tan yukle
          </Button>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Yeni proje
          </Button>
        </div>
      </div>

      {projectsQ.isLoading && <div className="text-sm">Yukleniyor...</div>}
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
              placeholder="Proje adinda ara..."
              className="pl-9"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-accent"
                title="Aramayi temizle"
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
                {opt.label}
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
            <p className="font-medium">Henuz projen yok</p>
            <p className="text-sm text-muted-foreground">
              Sihirbazla 30 saniyede ilk projeni olustur veya direkt bos baslat.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={() => setOnboardingOpen(true)}>
              <Sparkles className="h-4 w-4" />
              Sihirbazi ac
            </Button>
            <Button variant="outline" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              Bos proje olustur
            </Button>
            <Button variant="ghost" onClick={() => setRestoreOpen(true)}>
              <Upload className="h-4 w-4" />
              Backup'tan yukle
            </Button>
          </div>
        </Card>
      )}

      {projectsQ.data && projectsQ.data.length > 0 && visibleProjects.length === 0 && (
        <Card className="flex flex-col items-center gap-2 p-8 text-center text-sm text-muted-foreground">
          <Search className="h-6 w-6" />
          <span>"{searchQuery}" araması ile eşleşen proje yok.</span>
          <Button variant="ghost" size="sm" onClick={() => setSearchQuery("")}>
            Aramayi temizle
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
                {new Date(p.updated_at).toLocaleString()}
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
                title="Proje adini duzenle"
              >
                <Pencil className="h-4 w-4 text-muted-foreground" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => {
                  if (confirm(`'${p.name}' projesini silmek istiyor musun?`)) {
                    deleteMut.mutate(p.id);
                  }
                }}
                title="Sil"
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
        title="Yeni proje"
        description="Bos bir proje olusturulur. Sonradan tablo, kolon ve veri ekleyebilirsin."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim().length > 0) createMut.mutate(name.trim());
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label htmlFor="proj-name">Proje adi</Label>
            <Input
              id="proj-name"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ornek: Demo CRM"
            />
          </div>
          {createMut.error && (
            <div className="text-sm text-destructive">
              {(createMut.error as Error).message}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              Iptal
            </Button>
            <Button type="submit" disabled={createMut.isPending}>
              {createMut.isPending ? "Olusturuluyor..." : "Olustur"}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={!!editingProject}
        onOpenChange={() => setEditingProject(null)}
        title="Proje adini degistir"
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
            <Label>Proje adi</Label>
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
              Iptal
            </Button>
            <Button
              type="submit"
              disabled={renameMut.isPending || editName.trim().length === 0}
            >
              {renameMut.isPending ? "Kaydediliyor..." : "Kaydet"}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={restoreOpen}
        onOpenChange={(open) => (open ? setRestoreOpen(true) : closeRestore())}
        title="Backup'tan geri yukle"
        description="Backup JSON dosyasini secin. Yeni bir proje olarak yuklenir."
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
            <Label>Backup JSON</Label>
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
                  setRestoreFileError(err instanceof Error ? err.message : "JSON okunamadi");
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
            <Label>Yeni proje adi (opsiyonel)</Label>
            <Input
              value={restoreNewName}
              onChange={(e) => setRestoreNewName(e.target.value)}
              placeholder="Bos birakirsan backup icindeki ad kullanilir"
            />
          </div>
          {restoreMut.error && (
            <div className="text-sm text-destructive">
              {(restoreMut.error as Error).message}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={closeRestore}>
              Iptal
            </Button>
            <Button
              type="submit"
              disabled={restoreMut.isPending || !restorePayload || !!restoreFileError}
            >
              {restoreMut.isPending ? "Yukleniyor..." : "Geri yukle"}
            </Button>
          </div>
        </form>
      </Dialog>

      <OnboardingWizard open={onboardingOpen} onClose={closeOnboarding} />
    </div>
  );
}
