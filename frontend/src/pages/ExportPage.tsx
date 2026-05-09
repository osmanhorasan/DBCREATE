import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useApi } from "@/lib/api";
import { useSettings } from "@/store/settings";
import { useAuth } from "@/store/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { ArrowLeft, Download, FileJson, FileText, Database } from "lucide-react";
import { useT } from "@/i18n/useT";

const dialectOptions = [
  { v: "sqlite", label: "SQLite" },
  { v: "mysql", label: "MySQL" },
  { v: "postgres", label: "PostgreSQL" },
];

export function ExportPage() {
  const t = useT();
  const { projectId = "" } = useParams<{ projectId: string }>();
  const api = useApi();
  const apiKey = useSettings((s) => s.apiKey);
  const baseUrl = useSettings((s) => s.baseUrl);
  const token = useAuth((s) => s.token);

  const [dialect, setDialect] = useState<"sqlite" | "mysql" | "postgres">("sqlite");
  const [withData, setWithData] = useState(true);
  const [dropIfExists, setDropIfExists] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [output, setOutput] = useState<string | null>(null);

  const download = async (
    type: "json" | "csv" | "sql",
  ) => {
    setDownloading(true);
    try {
      const path =
        type === "json"
          ? `/api/projects/${projectId}/export/json`
          : type === "csv"
            ? `/api/projects/${projectId}/export/csv?stream=true&download=true`
            : `/api/projects/${projectId}/export/sql?dialect=${dialect}&withData=${withData}&dropIfExists=${dropIfExists}&stream=true&download=true`;
      const res = await fetch(`${baseUrl}${path}`, {
        headers: {
          "x-api-key": apiKey,
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
      });
      if (!res.ok) throw new Error(await res.text());
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `project-${projectId}.${type}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setDownloading(false);
    }
  };

  const previewSql = async () => {
    setDownloading(true);
    setOutput(null);
    try {
      const res = await api.exportApi.sql(projectId, { dialect, withData, dropIfExists });
      setOutput(res.sql);
    } finally {
      setDownloading(false);
    }
  };

  const downloadBackup = async () => {
    setDownloading(true);
    try {
      const res = await fetch(api.backup.downloadUrl(projectId), {
        headers: {
          "x-api-key": apiKey,
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
      });
      if (!res.ok) throw new Error(await res.text());
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `backup-${projectId}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="p-6">
      <Link
        to={`/projects/${projectId}`}
        className="mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3 w-3" />
        {t("exportPage.back")}
      </Link>
      <h2 className="mb-4 text-xl font-semibold">{t("exportPage.title")}</h2>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Database className="h-4 w-4" />
              {t("exportPage.sql.title")}
            </CardTitle>
            <CardDescription>{t("exportPage.sql.description")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>{t("exportPage.sql.dialect")}</Label>
                <Select
                  value={dialect}
                  onChange={(e) =>
                    setDialect(e.target.value as "sqlite" | "mysql" | "postgres")
                  }
                >
                  {dialectOptions.map((d) => (
                    <option key={d.v} value={d.v}>
                      {d.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex flex-col gap-2">
                <label className="flex items-center justify-between text-sm">
                  <span>{t("exportPage.sql.withData")}</span>
                  <Switch checked={withData} onCheckedChange={setWithData} />
                </label>
                <label className="flex items-center justify-between text-sm">
                  <span>{t("exportPage.sql.dropIfExists")}</span>
                  <Switch checked={dropIfExists} onCheckedChange={setDropIfExists} />
                </label>
              </div>
            </div>
            <div className="flex gap-2">
              <Button onClick={() => download("sql")} disabled={downloading}>
                <Download className="h-4 w-4" />
                {t("exportPage.sql.download")}
              </Button>
              <Button variant="outline" onClick={previewSql} disabled={downloading}>
                {t("exportPage.sql.preview")}
              </Button>
            </div>
            {output && (
              <pre className="max-h-72 overflow-auto rounded-md border border-border bg-muted/30 p-3 text-xs">
                {output}
              </pre>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileJson className="h-4 w-4" />
              {t("exportPage.json.title")}
            </CardTitle>
            <CardDescription>{t("exportPage.json.description")}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <Button variant="outline" onClick={() => download("json")} disabled={downloading}>
              <FileJson className="h-4 w-4" />
              {t("exportPage.json.download")}
            </Button>
            <Button variant="outline" onClick={() => download("csv")} disabled={downloading}>
              <FileText className="h-4 w-4" />
              {t("exportPage.csv.download")}
            </Button>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>{t("exportPage.backup.title")}</CardTitle>
            <CardDescription>{t("exportPage.backup.description")}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={downloadBackup} disabled={downloading}>
              <Download className="h-4 w-4" />
              {t("exportPage.backup.download")}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
