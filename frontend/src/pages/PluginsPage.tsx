import { useState } from "react";
import { useParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Puzzle, Plus, Trash2, Code2 } from "lucide-react";
import { toast } from "sonner";
import { useApi } from "@/lib/api";
import { useT } from "@/i18n/useT";
import { useAskConfirm } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Dialog } from "@/components/ui/dialog";
import type { Plugin, PluginHook } from "@dbcreate/client";

const HOOKS: PluginHook[] = ["beforeInsert", "afterInsert", "beforeUpdate", "afterUpdate", "beforeDelete", "afterDelete", "validate", "afterRead"];

const HOOK_LABELS = {
  beforeInsert: "plugins.hooks.beforeInsert",
  afterInsert: "plugins.hooks.afterInsert",
  beforeUpdate: "plugins.hooks.beforeUpdate",
  afterUpdate: "plugins.hooks.afterUpdate",
  beforeDelete: "plugins.hooks.beforeDelete",
  afterDelete: "plugins.hooks.afterDelete",
  validate: "plugins.hooks.validate",
  afterRead: "plugins.hooks.afterRead",
};

export function PluginsPage() {
  const { projectId = "" } = useParams<{ projectId: string }>();
  const t = useT();
  const ask = useAskConfirm();
  const api = useApi();
  const qc = useQueryClient();

  const [editing, setEditing] = useState<Plugin | null>(null);
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [code, setCode] = useState("");
  const [hook, setHook] = useState<PluginHook>("beforeInsert");
  const [order, setOrder] = useState(0);
  const [active, setActive] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);

  const pluginsQ = useQuery({
    queryKey: ["projects", projectId, "plugins"],
    queryFn: () => api.plugins.list(projectId),
    enabled: !!projectId,
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ["projects", projectId, "plugins"] });

  const createMut = useMutation({
    mutationFn: (input: { name: string; description?: string; code: string; hook: PluginHook; active?: boolean; order?: number }) =>
      api.plugins.create(projectId, input),
    onSuccess: () => {
      invalidate();
      toast.success(t("plugins.successCreated"));
      closeDialog();
    },
    onError: (err) => { toast.error(err instanceof Error ? err.message : t("plugins.errorCreate")); },
  });

  const updateMut = useMutation({
    mutationFn: ({ id, ...input }: { id: string; name?: string; description?: string; code?: string; hook?: PluginHook; active?: boolean; order?: number }) =>
      api.plugins.update(projectId, id, input),
    onSuccess: () => {
      invalidate();
      toast.success(t("plugins.successUpdated"));
      closeDialog();
    },
    onError: (err) => { toast.error(err instanceof Error ? err.message : t("plugins.errorUpdate")); },
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => api.plugins.delete(projectId, id),
    onSuccess: () => {
      invalidate();
      toast.success(t("plugins.successDeleted"));
    },
    onError: (err) => { toast.error(err instanceof Error ? err.message : t("plugins.errorDelete")); },
  });

  function resetForm() {
    setName("");
    setDesc("");
    setCode("");
    setHook("beforeInsert");
    setOrder(0);
    setActive(true);
  }

  function openEdit(plugin: Plugin) {
    setEditing(plugin);
    setName(plugin.name);
    setDesc(plugin.description);
    setCode(plugin.code);
    setHook(plugin.hook);
    setOrder(plugin.order);
    setActive(plugin.active);
    setDialogOpen(true);
  }

  function openCreate() {
    setEditing(null);
    resetForm();
    setDialogOpen(true);
  }

  function closeDialog() {
    setDialogOpen(false);
    setEditing(null);
    resetForm();
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const input = { name, description: desc || undefined, code, hook, active, order };
    if (editing) {
      updateMut.mutate({ id: editing.id, ...input });
    } else {
      createMut.mutate(input);
    }
  }

  function handleToggleActive(plugin: Plugin) {
    updateMut.mutate({ id: plugin.id, active: !plugin.active });
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t("plugins.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("plugins.description")}</p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-1 h-4 w-4" /> {t("plugins.create")}
        </Button>
      </div>

      <div className="rounded-md border border-amber-500/40 bg-amber-500/5 px-3 py-2 text-sm text-muted-foreground">
        {t("plugins.sandboxWarning")}
      </div>

      {pluginsQ.isLoading ? (
        <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
      ) : !pluginsQ.data?.length ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-12">
            <Puzzle className="h-12 w-12 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">{t("plugins.empty")}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {pluginsQ.data.map((plugin) => (
            <Card key={plugin.id}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Code2 className="h-4 w-4 text-muted-foreground" />
                    <CardTitle className="text-base">{plugin.name}</CardTitle>
                    <span className="rounded bg-muted px-2 py-0.5 font-mono text-xs">{plugin.hook}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">{t("plugins.order")}: {plugin.order}</span>
                    <Switch checked={plugin.active} onCheckedChange={() => handleToggleActive(plugin)} />
                    <Button variant="ghost" size="sm" onClick={() => openEdit(plugin)}>
                      {t("common.edit")}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => {
                      ask({
                        title: t("common.delete"),
                        description: t("plugins.confirmDelete"),
                        onConfirm: () => deleteMut.mutate(plugin.id),
                      });
                    }}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                {plugin.description && (
                  <CardDescription>{plugin.description}</CardDescription>
                )}
              </CardHeader>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={(open) => { if (!open) closeDialog(); }}
        title={editing ? t("plugins.title") : t("plugins.create")}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor="plugin-name">{t("plugins.name")}</Label>
            <Input id="plugin-name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="plugin-desc">{t("plugins.description_label")}</Label>
            <Textarea id="plugin-desc" value={desc} onChange={(e) => setDesc(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="plugin-hook">{t("plugins.hook")}</Label>
            <Select id="plugin-hook" value={hook} onChange={(e) => setHook(e.target.value as PluginHook)}>
              {HOOKS.map((h) => (
                <option key={h} value={h}>{t(HOOK_LABELS[h] as Parameters<typeof t>[0])}</option>
              ))}
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <Switch checked={active} onCheckedChange={setActive} />
            <Label>{t("plugins.active")}</Label>
          </div>
          <div className="space-y-1">
            <Label htmlFor="plugin-order">{t("plugins.order")}</Label>
            <Input id="plugin-order" type="number" min={0} value={order} onChange={(e) => setOrder(Number(e.target.value))} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="plugin-code">{t("plugins.code")}</Label>
            <Textarea id="plugin-code" value={code} onChange={(e) => setCode(e.target.value)} required className="min-h-[200px] font-mono" placeholder="// JavaScript" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={closeDialog}>{t("common.cancel")}</Button>
            <Button type="submit" disabled={createMut.isPending || updateMut.isPending}>
              {createMut.isPending || updateMut.isPending ? t("common.saving") : t("common.save")}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
