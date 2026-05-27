import { randomUUID } from "node:crypto";
import { getDb } from "../../db/sqlite";
import type { ValidationRuleRow, ValidationRuleResponse, ValidationEngineRule } from "./validation.schema";
import type { ValidationError } from "../data/data.schema";

const mapRule = (row: ValidationRuleRow): ValidationRuleResponse => ({
  id: row.id,
  projectId: row.project_id,
  tableId: row.table_id,
  columnId: row.column_id,
  ruleType: row.rule_type,
  ruleValue: row.rule_value,
  errorMessage: row.error_message,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export const listValidations = async (projectId: string, columnId: string): Promise<ValidationRuleResponse[]> => {
  const db = await getDb();
  const rows = await db.all<ValidationRuleRow[]>(
    "SELECT * FROM column_validations WHERE project_id = ? AND column_id = ? ORDER BY rule_type",
    projectId,
    columnId,
  );
  return rows.map(mapRule);
};

export const getValidation = async (projectId: string, id: string): Promise<ValidationRuleResponse | null> => {
  const db = await getDb();
  const row = await db.get<ValidationRuleRow>(
    "SELECT * FROM column_validations WHERE id = ? AND project_id = ?",
    id,
    projectId,
  );
  return row ? mapRule(row) : null;
};

export const createValidation = async (
  projectId: string,
  tableId: string,
  columnId: string,
  input: { ruleType: string; ruleValue: string; errorMessage?: string | undefined },
): Promise<ValidationRuleResponse | null> => {
  const db = await getDb();
  const id = randomUUID();
  const now = new Date().toISOString();
  try {
    await db.run(
      `INSERT INTO column_validations (id, project_id, table_id, column_id, rule_type, rule_value, error_message, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      projectId,
      tableId,
      columnId,
      input.ruleType,
      input.ruleValue,
      input.errorMessage ?? null,
      now,
      now,
    );
  } catch (error) {
    if (error instanceof Error && error.message.includes("UNIQUE constraint")) {
      return null;
    }
    throw error;
  }
  return getValidation(projectId, id);
};

export const updateValidation = async (
  projectId: string,
  id: string,
  input: { ruleType?: string | undefined; ruleValue?: string | undefined; errorMessage?: string | undefined },
): Promise<ValidationRuleResponse | null> => {
  const db = await getDb();
  const existing = await getValidation(projectId, id);
  if (!existing) return null;

  const now = new Date().toISOString();
  const ruleType = input.ruleType ?? existing.ruleType;
  const ruleValue = input.ruleValue ?? existing.ruleValue;
  const errorMessage = input.errorMessage !== undefined ? input.errorMessage : existing.errorMessage;

  await db.run(
    "UPDATE column_validations SET rule_type = ?, rule_value = ?, error_message = ?, updated_at = ? WHERE id = ? AND project_id = ?",
    ruleType,
    ruleValue,
    errorMessage,
    now,
    id,
    projectId,
  );
  return getValidation(projectId, id);
};

export const deleteValidation = async (projectId: string, id: string): Promise<boolean> => {
  const db = await getDb();
  const result = await db.run(
    "DELETE FROM column_validations WHERE id = ? AND project_id = ?",
    id,
    projectId,
  );
  return (result.changes ?? 0) > 0;
};

export const readColumnValidations = async (projectId: string, tableId: string): Promise<Map<string, ValidationEngineRule[]>> => {
  const db = await getDb();
  const rawRows: Array<{ column_id: string; rule_type: string; rule_value: string; error_message: string | null }> = await db.all(
    "SELECT column_id, rule_type, rule_value, error_message FROM column_validations WHERE project_id = ? AND table_id = ?",
    projectId,
    tableId,
  );
  const map = new Map<string, ValidationEngineRule[]>();
  for (const row of rawRows) {
    const existing = map.get(row.column_id) ?? [];
    existing.push({ ruleType: row.rule_type, ruleValue: row.rule_value, errorMessage: row.error_message });
    map.set(row.column_id, existing);
  }
  return map;
};

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const urlRegex = /^https?:\/\/.+/;

export const validateWithRule = (
  field: string,
  value: unknown,
  rule: ValidationEngineRule,
): ValidationError | null => {
  const str = typeof value === "string" ? value : JSON.stringify(value);

  switch (rule.ruleType) {
    case "regex": {
      try {
        const re = new RegExp(rule.ruleValue);
        if (!re.test(str)) {
          return {
            field,
            code: "VALIDATION_FAILED",
            message: rule.errorMessage ?? `Regex eslesmedi: ${rule.ruleValue}`,
          };
        }
      } catch {
        return {
          field,
          code: "VALIDATION_FAILED",
          message: `Gecersiz regex: ${rule.ruleValue}`,
        };
      }
      break;
    }

    case "min": {
      const min = Number(rule.ruleValue);
      if (Number.isNaN(min)) break;
      if (typeof value === "number") {
        if (value < min) {
          return {
            field,
            code: "VALIDATION_FAILED",
            message: rule.errorMessage ?? `Minimum deger: ${min}`,
          };
        }
      } else if (str.length < min) {
        return {
          field,
          code: "VALIDATION_FAILED",
          message: rule.errorMessage ?? `Minimum uzunluk: ${min}`,
        };
      }
      break;
    }

    case "max": {
      const max = Number(rule.ruleValue);
      if (Number.isNaN(max)) break;
      if (typeof value === "number") {
        if (value > max) {
          return {
            field,
            code: "VALIDATION_FAILED",
            message: rule.errorMessage ?? `Maksimum deger: ${max}`,
          };
        }
      } else if (str.length > max) {
        return {
          field,
          code: "VALIDATION_FAILED",
          message: rule.errorMessage ?? `Maksimum uzunluk: ${max}`,
        };
      }
      break;
    }

    case "enum": {
      let allowed: string[];
      try {
        allowed = JSON.parse(rule.ruleValue) as string[];
      } catch {
        allowed = rule.ruleValue.split(",").map((s) => s.trim());
      }
      if (!allowed.includes(str)) {
        return {
          field,
          code: "VALIDATION_FAILED",
          message: rule.errorMessage ?? `Izin verilen degerler: ${allowed.join(", ")}`,
        };
      }
      break;
    }

    case "email": {
      if (!emailRegex.test(str)) {
        return {
          field,
          code: "VALIDATION_FAILED",
          message: rule.errorMessage ?? "Gecerli bir email adresi giriniz.",
        };
      }
      break;
    }

    case "url": {
      if (!urlRegex.test(str)) {
        return {
          field,
          code: "VALIDATION_FAILED",
          message: rule.errorMessage ?? "Gecerli bir URL giriniz (http/https).",
        };
      }
      break;
    }
  }

  return null;
};

export const validateWithRules = (
  field: string,
  value: unknown,
  rules: ValidationEngineRule[],
): ValidationError[] => {
  const errors: ValidationError[] = [];
  for (const rule of rules) {
    const err = validateWithRule(field, value, rule);
    if (err) errors.push(err);
  }
  return errors;
};
