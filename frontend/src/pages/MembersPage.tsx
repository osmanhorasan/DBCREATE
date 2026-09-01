import { useState } from "react";
import { useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Users, UserPlus, Trash2, Shield, Mail, CalendarDays } from "lucide-react";
import { toast } from "sonner";
import { useApi } from "@/lib/api";
import { useT } from "@/i18n/useT";
import { useAskConfirm } from "@/components/ui/confirm-dialog";
import { useAuth } from "@/store/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import type { ProjectMember, ProjectRole } from "@dbcreate/client";

export function MembersPage() {
  const { projectId = "" } = useParams<{ projectId: string }>();
  const api = useApi();
  const t = useT();
  const ask = useAskConfirm();
  const qc = useQueryClient();
  const user = useAuth((s) => s.user);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<ProjectRole>("editor");

  const membersQ = useQuery({
    queryKey: ["projects", projectId, "members"],
    queryFn: () => api.members.list(projectId),
    enabled: !!projectId,
  });

  const projectQ = useQuery({
    queryKey: ["projects", projectId],
    queryFn: () => api.projects.get(projectId),
    enabled: !!projectId,
  });

  const addMut = useMutation({
    mutationFn: () => api.members.add(projectId, { email, role }),
    onSuccess: () => {
      setEmail("");
      setRole("editor");
      qc.invalidateQueries({ queryKey: ["projects", projectId, "members"] });
      toast.success(t("members.successAdded"));
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : t("members.errorAdd"));
    },
  });

  const updateRoleMut = useMutation({
    mutationFn: ({ memberId, role: newRole }: { memberId: string; role: ProjectRole }) =>
      api.members.updateRole(projectId, memberId, newRole),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["projects", projectId, "members"] });
      toast.success(t("members.successRoleUpdated"));
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : t("members.errorUpdate"));
    },
  });

  const removeMut = useMutation({
    mutationFn: (memberId: string) => api.members.remove(projectId, memberId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["projects", projectId, "members"] });
      toast.success(t("members.successRemoved"));
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : t("members.errorRemove"));
    },
  });

  const members = membersQ.data ?? [];
  const currentUserMember = members.find((m) => m.userId === user?.id);
  const isOwner = projectQ.data?.user_id === user?.id;
  const isAdmin = currentUserMember?.role === "admin" || (isOwner && !currentUserMember);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (trimmed.length === 0) return;
    addMut.mutate();
  };

  const onRemove = (member: ProjectMember) => {
    ask({
      title: t("common.delete"),
      description: t("members.confirmRemove"),
      onConfirm: () => removeMut.mutate(member.id),
    });
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6">
      <h1 className="text-2xl font-bold tracking-tight">{t("members.title")}</h1>
      <p className="text-sm text-muted-foreground">{t("members.description")}</p>

      {isAdmin && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserPlus className="h-4 w-4" />
              {t("members.add")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={onSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1 space-y-1">
                <Label>{t("members.email")}</Label>
                <Input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="user@example.com"
                  disabled={addMut.isPending}
                  type="email"
                />
              </div>
              <div className="w-40 space-y-1">
                <Label>{t("members.role")}</Label>
                <Select
                  value={role}
                  onChange={(e) => setRole(e.target.value as ProjectRole)}
                  disabled={addMut.isPending}
                >
                  <option value="admin">{t("members.role.admin")}</option>
                  <option value="editor">{t("members.role.editor")}</option>
                  <option value="viewer">{t("members.role.viewer")}</option>
                </Select>
              </div>
              <Button type="submit" disabled={addMut.isPending || email.trim().length === 0}>
                <UserPlus className="h-4 w-4" />
                {addMut.isPending ? t("members.adding") : t("members.add")}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-4 w-4" />
            {t("members.title")}
          </CardTitle>
          <CardDescription>{t("members.description")}</CardDescription>
        </CardHeader>
        <CardContent>
          {membersQ.isLoading ? (
            <div className="text-sm text-muted-foreground">{t("common.loading")}</div>
          ) : members.length === 0 ? (
            <div className="text-sm text-muted-foreground">{t("members.empty")}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="pb-2 pr-4 text-left font-medium">{t("members.email")}</th>
                    <th className="pb-2 pr-4 text-left font-medium">
                      <Shield className="mr-1 inline h-3 w-3" />
                      {t("members.role")}
                    </th>
                    <th className="pb-2 pr-4 text-left font-medium">
                      <Mail className="mr-1 inline h-3 w-3" />
                      {t("members.invitedBy")}
                    </th>
                    <th className="pb-2 pr-4 text-left font-medium">
                      <CalendarDays className="mr-1 inline h-3 w-3" />
                      {t("members.createdAt")}
                    </th>
                    {isAdmin && <th className="pb-2 text-right font-medium"></th>}
                  </tr>
                </thead>
                <tbody>
                  {members.map((member) => (
                    <tr key={member.id} className="border-b last:border-0">
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">
                            {member.userId === user?.id ? user.email : member.userId.slice(0, 8)}
                          </span>
                          {member.userId === user?.id && (
                            <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                              {t("members.you")}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 pr-4">
                        {isAdmin && member.userId !== user?.id ? (
                          <Select
                            value={member.role}
                            onChange={(e) =>
                              updateRoleMut.mutate({
                                memberId: member.id,
                                role: e.target.value as ProjectRole,
                              })
                            }
                            disabled={updateRoleMut.isPending}
                          >
                            <option value="admin">{t("members.role.admin")}</option>
                            <option value="editor">{t("members.role.editor")}</option>
                            <option value="viewer">{t("members.role.viewer")}</option>
                          </Select>
                        ) : (
                          <span className="rounded bg-muted px-2 py-1 text-xs">
                            {t(`members.role.${member.role}`)}
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-muted-foreground">
                        {member.invitedBy
                          ? member.invitedBy === user?.id
                            ? user.email
                            : member.invitedBy.slice(0, 8)
                          : "—"}
                      </td>
                      <td className="py-3 pr-4 text-muted-foreground">
                        {new Date(member.createdAt).toLocaleDateString()}
                      </td>
                      {isAdmin && (
                        <td className="py-3 text-right">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => onRemove(member)}
                            disabled={
                              (removeMut.isPending && removeMut.variables === member.id) ||
                              member.userId === user?.id
                            }
                            title={t("common.delete")}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
