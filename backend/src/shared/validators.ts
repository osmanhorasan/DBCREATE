export const isSqliteConstraintError = (error: unknown): boolean => {
  return error instanceof Error && error.message.includes("SQLITE_CONSTRAINT");
};
