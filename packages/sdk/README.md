# @dbcreate/client

TypeScript client SDK for [DBCreate Studio](https://github.com/osmanhorasan/DBCREATE) — a type-safe API client for no-code database management, REST API runtime, and admin panel operations.

```sh
npm install @dbcreate/client
```

## Quick Start

```ts
import { Client } from "@dbcreate/client";

const client = new Client({
  baseUrl: "https://your-studio.example.com",
  apiKey: "your-api-key",
});

// List projects
const projects = await client.projects.list();

// Read rows from a table
const { data, meta } = await client.rows.listWithMeta(projectId, tableId, {
  limit: 50,
  sortBy: "created_at",
  sortDir: "desc",
});

// Create a row
const row = await client.rows.create(projectId, tableId, {
  name: "Hello",
  count: 42,
});
```

## Authentication

### API Key

```ts
const client = new Client({ baseUrl, apiKey: "sk_..." });
```

### JWT (email/password or OAuth)

```ts
const client = new Client({ baseUrl, apiKey: "" });
const { token } = await client.auth.login({ email, password });
client.setToken(token);
// or from OAuth callback
client.setToken(oauthToken);
```

## API Reference

### Client

```ts
constructor(opts: ClientOptions)
setToken(token: string | null): void
getToken(): string | null
setApiVersion(version: string | null): void
buildUrl(path: string, query?): string
buildHeaders(extra?: Record<string, string>): HeadersInit
```

**`ClientOptions`:**

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `baseUrl` | `string` | yes | Studio instance URL |
| `apiKey` | `string` | yes | API key (pass `""` for token auth) |
| `token` | `string` | no | JWT token |
| `apiVersion` | `string` | no | Send `X-API-Version` header |
| `fetchImpl` | `typeof fetch` | no | Custom fetch (e.g. for Node 18) |

### Error Handling

All methods throw `ApiClientError` on non-OK responses:

```ts
try {
  await client.projects.get("invalid-id");
} catch (err) {
  if (err instanceof ApiClientError) {
    console.log(err.status);    // 404
    console.log(err.code);      // "NOT_FOUND"
    console.log(err.message);   // human-readable
    console.log(err.details);   // optional metadata
  }
}
```

### Projects

```ts
client.projects.list(): Promise<Project[]>
client.projects.get(id): Promise<Project>
client.projects.create({ name }): Promise<Project>
client.projects.rename(id, name): Promise<Project>
client.projects.delete(id): Promise<null>
```

### Tables

```ts
client.tables.list(projectId): Promise<Table[]>
client.tables.get(projectId, tableId): Promise<Table>
client.tables.create(projectId, { name }): Promise<Table>
client.tables.rename(projectId, tableId, name): Promise<Table>
client.tables.delete(projectId, tableId): Promise<null>
```

### Columns

```ts
client.columns.list(projectId, tableId): Promise<Column[]>
client.columns.get(projectId, tableId, columnId): Promise<Column>
client.columns.create(projectId, tableId, { name, type, ... }): Promise<Column>
client.columns.update(projectId, tableId, columnId, patch): Promise<Column>
client.columns.delete(projectId, tableId, columnId): Promise<null>
```

### Rows

```ts
client.rows.list(projectId, tableId, query?): Promise<Row[]>
client.rows.listWithMeta(projectId, tableId, query?): Promise<{ data: Row[]; meta: ListMeta }>
client.rows.get(projectId, tableId, rowId): Promise<Row>
client.rows.create(projectId, tableId, data): Promise<Row>
client.rows.update(projectId, tableId, rowId, data): Promise<Row>
client.rows.delete(projectId, tableId, rowId): Promise<null>
client.rows.bulk(projectId, tableId, rows, continueOnError?): Promise<BulkResult>
client.rows.bulkDelete(projectId, tableId, ids): Promise<{ deleted: number }>
client.rows.search(projectId, tableId, searchRequest): Promise<SearchResult>
```

### Indexes

```ts
client.indexes.list(projectId, tableId): Promise<Index[]>
client.indexes.create(projectId, tableId, { name, columnIds, isUnique? }): Promise<Index>
client.indexes.delete(projectId, tableId, indexId): Promise<null>
```

### Relations

```ts
client.relations.list(projectId): Promise<Relation[]>
client.relations.create(projectId, input): Promise<Relation>
client.relations.delete(projectId, relationId): Promise<null>
```

### Snapshot & Backup

```ts
client.snapshots.list(projectId): Promise<Snapshot[]>
client.snapshots.create(projectId, name): Promise<Snapshot>
client.snapshots.delete(projectId, snapshotId): Promise<null>
client.snapshots.restore(projectId, snapshotId, newName?): Promise<...>
client.snapshots.diff(projectId, snapshotId, opts?): Promise<SnapshotDiffResult>
client.backup.export(projectId): Promise<unknown>
client.backup.downloadUrl(projectId): string
client.backup.restore(payload, newName?): Promise<...>
```

### Export

```ts
client.exportApi.json(projectId): Promise<...>
client.exportApi.csvAll(projectId): Promise<...>
client.exportApi.sql(projectId, opts?): Promise<...>
client.exportApi.sqlStreamUrl(projectId, opts?): string
client.exportApi.csvStreamUrl(projectId, opts?): string
```

### Validation Rules

```ts
client.validations.list(projectId, tableId, columnId): Promise<ValidationRule[]>
client.validations.get(projectId, tableId, columnId, validationId): Promise<ValidationRule>
client.validations.create(projectId, tableId, columnId, input): Promise<ValidationRule>
client.validations.update(...): Promise<ValidationRule>
client.validations.delete(projectId, tableId, columnId, validationId): Promise<void>
```

### Views

```ts
client.views.list(projectId): Promise<View[]>
client.views.get(projectId, viewId): Promise<View>
client.views.create(projectId, input): Promise<View>
client.views.update(projectId, viewId, input): Promise<View>
client.views.delete(projectId, viewId): Promise<void>
client.views.rows(projectId, viewId, opts?): Promise<ViewRowsResult>
```

### External Connections

```ts
client.external.list(projectId): Promise<ExternalConnection[]>
client.external.get(projectId, connectionId): Promise<ExternalConnection>
client.external.create(projectId, input): Promise<ExternalConnection>
client.external.update(projectId, connectionId, input): Promise<ExternalConnection>
client.external.delete(projectId, connectionId): Promise<void>
client.external.test(projectId, connectionId): Promise<{ connected: boolean }>
client.external.introspect(projectId, connectionId): Promise<IntrospectedTable[]>
client.external.importTables(projectId, connectionId, tableNames?): Promise<ImportResult>
```

### Webhooks

```ts
client.webhooks.list(projectId): Promise<Webhook[]>
client.webhooks.get(projectId, webhookId): Promise<Webhook>
client.webhooks.create(projectId, input): Promise<Webhook>
client.webhooks.update(projectId, webhookId, input): Promise<Webhook>
client.webhooks.delete(projectId, webhookId): Promise<void>
client.webhooks.logs(projectId, webhookId, opts?): Promise<WebhookLogsResult>
```

### API Keys

```ts
client.apiKeys.list(): Promise<ApiKeySummary[]>
client.apiKeys.create(name): Promise<ApiKeyCreateResponse>
client.apiKeys.revoke(keyId): Promise<void>
```

### Audit

```ts
client.audit.list(query?): Promise<AuditListResult>
client.audit.stats(query?): Promise<AuditStats>
```

### Templates

```ts
client.templates.list(): Promise<TemplateInfo[]>
client.templates.create(template, name): Promise<...>
client.userTemplates.list(): Promise<UserTemplate[]>
client.userTemplates.create(input): Promise<UserTemplate>
client.userTemplates.delete(templateId): Promise<null>
client.userTemplates.applyToProject(projectId, templateId, name): Promise<...>
```

### REST API Runtime Management

```ts
client.restApi.get(projectId): Promise<RestApiProject>
client.restApi.update(projectId, patch): Promise<RestApiProject>
client.restApi.clients.{list,create,revoke,delete}(...)
client.restApi.users.{list,create,update,delete}(...)
client.restApi.roles.{list,create,update,delete,setPermissions}(...)
client.restApi.permissions.list(projectId)
client.restApi.audit.list(projectId, query?)
client.restApi.openapiUrl(projectId, download?): string
client.restApi.postmanUrl(projectId, download?): string
client.restApi.codegen.{result,zipUrl,downloadZip}(projectId, opts?)
```

### Admin Panel Management

```ts
client.adminPanel.get(projectId): Promise<AdminPanelProject>
client.adminPanel.update(projectId, patch): Promise<AdminPanelProject>
client.adminPanel.bootstrap(projectId): Promise<AdminResource[]>
client.adminPanel.listResources(projectId): Promise<AdminResource[]>
client.adminPanel.updateResource(projectId, resourceId, patch)
client.adminPanel.deleteResource(projectId, resourceId)
client.adminPanel.{listFields,upsertField,deleteField}(...)
client.adminPanel.codegen.{result,zipUrl,downloadZip}(projectId, opts?)
```

### Docs / OpenAPI

```ts
client.docs.openapiUrl(download?): string
client.docs.postmanUrl(download?): string
client.docs.swaggerUrl(): string
client.docs.fetchOpenapi(): Promise<unknown>
client.docs.fetchPostman(): Promise<unknown>
```

### Meta

```ts
client.meta.types(dialect?): Promise<CanonicalTypeInfo[]>
client.meta.relationActions(): Promise<string[]>
```

### Health

```ts
client.health(): Promise<{ ok: boolean; db: string }>
```

## Types

The package exports all response types for full TypeScript support:

```ts
import type {
  Project, Table, Column, Row, Index, Relation,
  AuthUser, AuthSession,
  ApiKeySummary, ApiKeyCreateResponse,
  ValidationRule, ValidationRuleType,
  View, ExternalConnection, IntrospectedTable, ImportResult,
  Webhook, WebhookEvent, WebhookLog,
  Snapshot, SnapshotDiffResult,
  AuditEntry, AuditStats,
  RestApiProject, RestApiClient, RestApiUser, RestApiRole,
  AdminPanelProject, AdminResource, AdminFieldOverride,
  SearchRequest, FilterOp, FilterGroup, SortSpec,
  CanonicalType, Dialect,
  // ... and more
} from "@dbcreate/client";
```

## Node.js Usage

```ts
import { Client } from "@dbcreate/client";

const client = new Client({
  baseUrl: "https://studio.example.com",
  apiKey: process.env.DBCREATE_API_KEY!,
});
```

The SDK works in both browser and Node.js 18+ environments.

## Publishing

```sh
npm run build    # compile TypeScript → dist/
npm publish      # publishes dist/ + README.md
```

## License

MIT
