import { Command } from "commander";
import { loadConfig, saveConfig } from "./config.js";
import { createClient, requireAuth } from "./client.js";

export const registerConfigCommand = (program: Command): void => {
  program
    .command("config")
    .description("View or set CLI configuration")
    .option("--set-base-url <url>", "Set API base URL")
    .option("--set-api-key <key>", "Set API key")
    .option("--show", "Show current config")
    .action((opts) => {
      const config = loadConfig();

      if (opts.setBaseUrl) {
        config.baseUrl = opts.setBaseUrl;
        saveConfig(config);
        console.log(`Base URL set to: ${config.baseUrl}`);
        return;
      }

      if (opts.setApiKey) {
        config.apiKey = opts.setApiKey;
        saveConfig(config);
        console.log("API key set.");
        return;
      }

      console.log(JSON.stringify(config, null, 2));
    });
};

export const registerLoginCommand = (program: Command): void => {
  program
    .command("login")
    .description("Authenticate with email and password")
    .argument("<email>", "Email address")
    .argument("<password>", "Password")
    .action(async (email: string, password: string) => {
      const config = loadConfig();
      const client = createClient(config);

      try {
        const session = await client.auth.login({ email, password });
        config.token = session.token;
        saveConfig(config);
        console.log(`Logged in as ${session.user.email}`);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Login failed";
        console.error(msg);
        process.exit(1);
      }
    });
};

export const registerProjectCommands = (program: Command): void => {
  const projects = program
    .command("project")
    .description("Manage projects");

  projects
    .command("list")
    .description("List all projects")
    .action(async () => {
      const config = loadConfig();
      const client = createClient(config);
      await requireAuth(client);

      try {
        const list = await client.projects.list();
        console.log("Projects:");
        for (const p of list) {
          console.log(`  ${p.id}  ${p.name}`);
        }
        if (list.length === 0) console.log("  (none)");
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Failed to list projects";
        console.error(msg);
        process.exit(1);
      }
    });

  projects
    .command("create")
    .description("Create a new project")
    .argument("<name>", "Project name")
    .action(async (name: string) => {
      const config = loadConfig();
      const client = createClient(config);
      await requireAuth(client);

      try {
        const project = await client.projects.create({ name });
        console.log(`Created project: ${project.id}  ${project.name}`);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Failed to create project";
        console.error(msg);
        process.exit(1);
      }
    });
};

export const registerExportCommands = (program: Command): void => {
  const exp = program
    .command("export")
    .description("Export project data");

  exp
    .command("sql <projectId>")
    .description("Export project schema + data as SQL")
    .option("-d, --dialect <dialect>", "SQL dialect (sqlite|postgres|mysql)", "sqlite")
    .option("--no-data", "Skip INSERT data, schema only")
    .option("--drop-if-exists", "Add DROP IF EXISTS before CREATE")
    .option("-o, --output <file>", "Write to file instead of stdout")
    .action(async (projectId: string, opts) => {
      const config = loadConfig();
      const client = createClient(config);
      await requireAuth(client);

      try {
        const result = await client.exportApi.sql(projectId, {
          dialect: opts.dialect as "sqlite" | "postgres" | "mysql",
          withData: opts.noData !== false,
          dropIfExists: opts.dropIfExists ?? false,
        });
        if (opts.output) {
          const { writeFileSync } = await import("node:fs");
          writeFileSync(opts.output, result.sql, "utf-8");
          console.log(`Written to ${opts.output}`);
        } else {
          console.log(result.sql);
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Export failed";
        console.error(msg);
        process.exit(1);
      }
    });
};

export const registerSchemaCommands = (program: Command): void => {
  const schema = program
    .command("schema")
    .description("Manage project schema");

  schema
    .command("push <projectId> <file>")
    .description("Push schema from a JSON file to a project")
    .action(async (projectId: string, file: string) => {
      const config = loadConfig();
      const client = createClient(config);
      await requireAuth(client);

      try {
        const { readFileSync } = await import("node:fs");
        const content = readFileSync(file, "utf-8");
        const schemaData = JSON.parse(content);

        if (!Array.isArray(schemaData.tables)) {
          console.error("Invalid schema file: expected { tables: [...] }");
          process.exit(1);
        }

        for (const table of schemaData.tables) {
          const created = await client.tables.create(projectId, { name: table.name });
          console.log(`  Created table: ${created.name} (${created.id})`);

          for (const col of table.columns ?? []) {
            await client.columns.create(projectId, created.id, {
              name: col.name,
              type: col.type,
              nullable: col.nullable,
              isPrimary: col.isPrimary,
              isUnique: col.isUnique,
            });
            console.log(`    Column: ${col.name} (${col.type})`);
          }
        }

        console.log("Schema push completed.");
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Schema push failed";
        console.error(msg);
        process.exit(1);
      }
    });
};

const fail = (err: unknown, fallback: string): never => {
  const msg = err instanceof Error ? err.message : fallback;
  console.error(msg);
  process.exit(1);
};

export const registerBackupCommands = (program: Command): void => {
  const backup = program.command("backup").description("Project backup and restore");

  backup
    .command("export <projectId>")
    .description("Export a project backup as JSON")
    .option("-o, --output <file>", "Write to file instead of stdout")
    .action(async (projectId: string, opts: { output?: string }) => {
      const config = loadConfig();
      const client = createClient(config);
      await requireAuth(client);
      try {
        const payload = await client.backup.export(projectId);
        const json = JSON.stringify(payload, null, 2);
        if (opts.output) {
          const { writeFileSync } = await import("node:fs");
          writeFileSync(opts.output, json, "utf-8");
          console.log(`Written to ${opts.output}`);
        } else {
          console.log(json);
        }
      } catch (err: unknown) {
        fail(err, "Backup export failed");
      }
    });

  backup
    .command("restore <file>")
    .description("Restore a project from a backup JSON file")
    .option("--name <name>", "Name for the restored project")
    .action(async (file: string, opts: { name?: string }) => {
      const config = loadConfig();
      const client = createClient(config);
      await requireAuth(client);
      try {
        const { readFileSync } = await import("node:fs");
        const payload = JSON.parse(readFileSync(file, "utf-8")) as unknown;
        const result = await client.backup.restore(payload, opts.name);
        console.log(
          `Restored project: ${result.projectId}  ${result.name}  (${result.tableCount} tables)`,
        );
      } catch (err: unknown) {
        fail(err, "Backup restore failed");
      }
    });
};

export const registerCodegenCommands = (program: Command): void => {
  const codegen = program.command("codegen").description("Download generated project ZIP");

  codegen
    .command("zip <projectId>")
    .description("Download REST API codegen ZIP (node-express)")
    .option("-o, --output <file>", "Output path (default: <projectId>-api.zip)")
    .action(async (projectId: string, opts: { output?: string }) => {
      const config = loadConfig();
      const client = createClient(config);
      await requireAuth(client);
      try {
        const blob = await client.restApi.codegen.downloadZip(projectId);
        const out = opts.output ?? `${projectId}-api.zip`;
        const { writeFileSync } = await import("node:fs");
        writeFileSync(out, Buffer.from(await blob.arrayBuffer()));
        console.log(`Written to ${out}`);
      } catch (err: unknown) {
        fail(err, "Codegen ZIP download failed");
      }
    });
};

export const registerRestCommands = (program: Command): void => {
  const rest = program.command("rest").description("Manage project REST API runtime");

  rest
    .command("enable <projectId>")
    .description("Enable the REST API for a project")
    .action(async (projectId: string) => {
      const config = loadConfig();
      const client = createClient(config);
      await requireAuth(client);
      try {
        await client.restApi.get(projectId);
        const updated = await client.restApi.update(projectId, { enabled: true });
        console.log(`REST API enabled: ${updated.slug}  (enabled=${updated.enabled})`);
      } catch (err: unknown) {
        fail(err, "REST enable failed");
      }
    });
};
