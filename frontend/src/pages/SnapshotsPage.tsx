import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useApi } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowLeft, Camera, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { Snapshot } from "@dbcreate/client";

export function SnapshotsPage() {
  const { projectId = "" } = useParams<{ projectId: string }>();
  const api = useApi();
  const qc = useQueryClient();
  const nav = useNavigate();
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [restoreTarget, setRestoreTarget] = useState<Snapshot | null>(null);
  const [restoreNewName, setRestoreNewName] = useState("");

  const snapsQ = useQuery({
    queryKey: ["snapshots", projectId],
    queryFn: () => api.snapshots.list(projectId),
  });

  const createMut = useMutation({
    mutationFn: (n: string) => api.snapshots.create(projectId, n),
    onSuccess: () => {
      setCreateOpen(false);
      setName("");
      qc.invalidateQueries({ queryKey: ["snapshots", projectId] });
      toast.success("Snapshot alindi");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Snapshot alinamadi"),
  });

  const delMut = useMutation({
    mutationFn: (id: string) => api.snapshots.delete(projectId, id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["snapshots", projectId] });
      toast.success("Snapshot silindi");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Snapshot silinemedi"),
  });

  const restoreMut = useMutation({
    mutationFn: (input: { snapshotId: string; newName?: string }) =>
      api.snapshots.restore(projectId, input.snapshotId, input.newName),
    onSuccess: (data) => {
      setRestoreTarget(null);
      setRestoreNewName("");
      qc.invalidateQueries({ queryKey: ["projects"] });
      toast.success(`'${data.name}' projesi olusturuldu`);
      nav(`/projects/${data.projectId}`);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Geri yukleme basarisiz"),
  });

  return (
    <div className="p-6">
      <Link
        to={`/projects/${projectId}`}
        className="mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3 w-3" />
        Tablolara don
      </Link>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">Snapshots</h2>
          <p className="text-xs text-muted-foreground">
            Projenin sema + verilerinin zamanli kopyasi
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Camera className="h-4 w-4" />
          Snapshot al
        </Button>
      </div>

      <Card className="overflow-hidden">
        <table className="w-full text-sm">
          <thead className="border-b border-border bg-muted/30 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-2 text-left">Ad</th>
              <th className="px-4 py-2 text-left">Olusturuldu</th>
              <th className="px-4 py-2 text-right"></th>
            </tr>
          </thead>
          <tbody>
            {snapsQ.data?.length === 0 && (
              <tr>
                <td colSpan={3} className="px-4 py-8 text-center text-muted-foreground">
                  Henuz snapshot yok.
                </td>
              </tr>
            )}
            {snapsQ.data?.map((s) => (
              <tr key={s.id} className="border-b border-border last:border-0">
                <td className="px-4 py-2 font-medium">{s.name}</td>
                <td className="px-4 py-2 text-xs">{new Date(s.createdAt).toLocaleString()}</td>
                <td className="px-4 py-2 text-right">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setRestoreTarget(s);
                      setRestoreNewName("");
                    }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Yeni proje olarak geri yukle
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      if (confirm("Snapshot silinsin mi?")) delMut.mutate(s.id);
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen} title="Snapshot al">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) createMut.mutate(name.trim());
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label>Ad</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="ornek: v1-yedek"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              Iptal
            </Button>
            <Button type="submit" disabled={createMut.isPending}>
              Al
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={!!restoreTarget}
        onOpenChange={(open) => {
          if (!open) {
            setRestoreTarget(null);
            setRestoreNewName("");
          }
        }}
        title="Snapshot'tan geri yukle"
        description={
          restoreTarget
            ? `'${restoreTarget.name}' snapshot'i yeni bir proje olarak yuklenir.`
            : undefined
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!restoreTarget) return;
            const trimmed = restoreNewName.trim();
            restoreMut.mutate({
              snapshotId: restoreTarget.id,
              newName: trimmed.length > 0 ? trimmed : undefined,
            });
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label>Yeni proje adi (opsiyonel)</Label>
            <Input
              autoFocus
              value={restoreNewName}
              onChange={(e) => setRestoreNewName(e.target.value)}
              placeholder="Bos birakirsan snapshot adi kullanilir"
            />
          </div>
          {restoreMut.error && (
            <div className="text-sm text-destructive">
              {(restoreMut.error as Error).message}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setRestoreTarget(null);
                setRestoreNewName("");
              }}
            >
              Iptal
            </Button>
            <Button type="submit" disabled={restoreMut.isPending}>
              {restoreMut.isPending ? "Yukleniyor..." : "Geri yukle"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
