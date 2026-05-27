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
