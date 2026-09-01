#!/usr/bin/env node
import { Command } from "commander";
import { registerConfigCommand, registerLoginCommand, registerProjectCommands, registerExportCommands, registerSchemaCommands, registerBackupCommands, registerCodegenCommands, registerRestCommands } from "./commands.js";

const program = new Command();

program
  .name("dbcreate")
  .description("DBCreate CLI - manage your no-code DB projects")
  .version("0.1.0");

registerConfigCommand(program);
registerLoginCommand(program);
registerProjectCommands(program);
registerExportCommands(program);
registerSchemaCommands(program);
registerBackupCommands(program);
registerCodegenCommands(program);
registerRestCommands(program);

program.parse(process.argv);

if (!process.argv.slice(2).length) {
  program.outputHelp();
}
