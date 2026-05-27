import { z } from "zod";

export const ruleTypeEnum = z.enum(["regex", "min", "max", "enum", "email", "url"]);

export const createValidationSchema = z.object({
  ruleType: ruleTypeEnum,
  ruleValue: z.string().min(1, "ruleValue zorunlu"),
  errorMessage: z.string().optional(),
});

export const updateValidationSchema = z.object({
  ruleType: ruleTypeEnum.optional(),
  ruleValue: z.string().min(1).optional(),
  errorMessage: z.string().optional(),
});

export type ValidationRuleRow = {
  id: string;
  project_id: string;
  table_id: string;
  column_id: string;
  rule_type: string;
  rule_value: string;
  error_message: string | null;
  created_at: string;
  updated_at: string;
};

export type ValidationRuleResponse = {
  id: string;
  projectId: string;
  tableId: string;
  columnId: string;
  ruleType: string;
  ruleValue: string;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ValidationEngineRule = {
  ruleType: string;
  ruleValue: string;
  errorMessage: string | null;
};
