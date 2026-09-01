import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft, Copy, Download, Play, Braces } from "lucide-react";
import { toast } from "sonner";
import { useApi } from "@/lib/api";
import { useT } from "@/i18n/useT";
import { useAuth } from "@/store/auth";
import { useSettings } from "@/store/settings";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Table } from "@dbcreate/client";

const INTROSPECTION = `{
  __schema {
    types {
      name
      kind
      fields { name }
    }
  }
}`;

type GqlType = { name: string; kind: string; fields: Array<{ name: string }> | null };

const typeNameOf = (table: Table): string =>
  table.name.charAt(0).toUpperCase() + table.name.slice(1).replace(/[^a-zA-Z0-9_]/g, "_");

export function GraphQLPage() {
  const { projectId = "" } = useParams<{ projectId: string }>();
  const api = useApi();
  const t = useT();
  const user = useAuth((s) => s.user);
  const baseUrl = useSettings((s) => s.baseUrl);
  const apiKey = useSettings((s) => s.apiKey);

  const [query, setQuery] = useState("{ __schema { queryType { name } } }");
  const [variablesText, setVariablesText] = useState("{}");
  const [resultJson, setResultJson] = useState<string>("");

  const tablesQ = useQuery({
    queryKey: ["tables", projectId],
    queryFn: () => api.tables.list(projectId),
    enabled: !!projectId,
  });

  const schemaQ = useQuery({
    queryKey: ["graphql", projectId, "schema"],
    queryFn: () => api.graphql.schema(projectId),
    enabled: !!projectId,
  });

  const membersQ = useQuery({
    queryKey: ["projects", projectId, "members"],
    queryFn: () => api.members.list(projectId),
    enabled: !!projectId,
  });

  const myRole = membersQ.data?.find((m) => m.userId === user?.id)?.role;
  const canMutate = myRole !== "viewer";

  const introQ = useQuery({
    queryKey: ["graphql", projectId, "intro"],
    queryFn: () => api.graphql.execute(projectId, { query: INTROSPECTION }),
    enabled: !!projectId,
  });

  const types = useMemo(() => {
    const data = introQ.data?.data as { __schema?: { types?: GqlType[] } } | undefined;
    return (data?.__schema?.types ?? []).filter(
      (tp) => tp.kind === "OBJECT" && !tp.name.startsWith("__") && tp.name !== "Query" && tp.name !== "Mutation",
    );
  }, [introQ.data]);

  const runMut = useMutation({
    mutationFn: async () => {
      let variables: Record<string, unknown> | undefined;
      const trimmed = variablesText.trim();
      if (trimmed && trimmed !== "{}") {
        try {
          variables = JSON.parse(trimmed) as Record<string, unknown>;
        } catch {
          throw new Error(t("graphql.variablesInvalid"));
        }
      }
      if (/^\s*mutation\b/i.test(query) && !canMutate) {
        throw new Error(t("graphql.viewerMutation"));
      }
      return api.graphql.execute(projectId, { query, variables });
    },
    onSuccess: (res) => {
      setResultJson(JSON.stringify(res, null, 2));
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : t("graphql.errors"));
    },
  });

  const copyCurl = () => {
    let variables: unknown;
    try {
      variables = variablesText.trim() ? JSON.parse(variablesText) : undefined;
    } catch {
      toast.error(t("graphql.variablesInvalid"));
      return;
    }
    const body = JSON.stringify({ query, variables });
    const curl = `curl -X POST '${baseUrl.replace(/\/$/, "")}/api/projects/${projectId}/graphql' \\\n  -H 'Content-Type: application/json' \\\n  -H 'x-api-key: ${apiKey || "<API_KEY>"}' \\\n  -H 'Authorization: Bearer <TOKEN>' \\\n  -d '${body.replace(/'/g, "'\\''")}'`;
    void navigator.clipboard.writeText(curl);
    toast.success(t("graphql.curlCopied"));
  };

  const downloadSdl = () => {
    const sdl = schemaQ.data?.sdl ?? "";
    const blob = new Blob([sdl], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "schema.graphql";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 p-6">
      <Link
        to={`/projects/${projectId}`}
        className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3 w-3" />
        {t("projectDetail.back")}
      </Link>

      <div>
        <h1 className="text-2xl font-semibold">{t("graphql.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("graphql.subtitle")}</p>
        <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">{t("graphql.experimental")}</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <Card>
          <CardHeader>
            <CardTitle>{t("graphql.query")}</CardTitle>
            <CardDescription>{t("graphql.experimental")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Textarea
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              rows={12}
              className="font-mono text-xs"
              spellCheck={false}
            />
            <div>
              <Label>{t("graphql.variables")}</Label>
              <Textarea
                value={variablesText}
                onChange={(e) => setVariablesText(e.target.value)}
                rows={4}
                className="mt-1 font-mono text-xs"
                spellCheck={false}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={() => runMut.mutate()} disabled={runMut.isPending}>
                <Play className="h-4 w-4" />
                {runMut.isPending ? t("graphql.running") : t("graphql.run")}
              </Button>
              <Button type="button" variant="outline" onClick={copyCurl}>
                <Copy className="h-4 w-4" />
                {t("graphql.copyCurl")}
              </Button>
              <Button type="button" variant="outline" onClick={downloadSdl} disabled={!schemaQ.data?.sdl}>
                <Download className="h-4 w-4" />
                {t("graphql.downloadSdl")}
              </Button>
            </div>
            {runMut.data?.errors && runMut.data.errors.length > 0 && (
              <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
                <p className="font-semibold">{t("graphql.errors")}</p>
                <ul className="mt-1 space-y-1">
                  {runMut.data.errors.map((e, i) => (
                    <li key={i}>{e.message}</li>
                  ))}
                </ul>
              </div>
            )}
            {resultJson && (
              <div>
                <Label>{t("graphql.result")}</Label>
                <pre className="mt-1 max-h-80 overflow-auto rounded-md border border-border bg-muted/40 p-3 text-xs">
                  {resultJson}
                </pre>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Braces className="h-4 w-4" />
                {t("graphql.schema")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {types.length === 0 ? (
                <p className="text-xs text-muted-foreground">{t("graphql.empty")}</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {types.map((tp) => (
                    <li key={tp.name}>
                      <div className="font-semibold">{tp.name}</div>
                      <div className="text-muted-foreground">
                        {(tp.fields ?? []).map((f) => f.name).join(", ") || "—"}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("graphql.examples")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {(tablesQ.data ?? []).map((table) => {
                const tn = typeNameOf(table);
                const list = `{ ${table.name}List(limit: 10) { data { id } hasNext } }`;
                const create = `mutation { create${tn}(data: "{}") { id } }`;
                return (
                  <div key={table.id} className="space-y-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="w-full justify-start font-mono text-xs"
                      onClick={() => setQuery(list)}
                    >
                      {t("graphql.example.list")}: {tn}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="w-full justify-start font-mono text-xs"
                      onClick={() => setQuery(create)}
                    >
                      {t("graphql.example.create")}: {tn}
                    </Button>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
