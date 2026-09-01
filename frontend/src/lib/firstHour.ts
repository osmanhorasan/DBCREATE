export function firstHourRowsKey(projectId: string): string {
  return `dbcreate.firstHour.rows.${projectId}`;
}

export function markFirstHourRows(projectId: string): void {
  if (!projectId) return;
  try {
    localStorage.setItem(firstHourRowsKey(projectId), "1");
  } catch {
    // ignore quota / private mode
  }
}

export function isFirstHourRowsDone(projectId: string): boolean {
  if (!projectId || typeof localStorage === "undefined") return false;
  try {
    return localStorage.getItem(firstHourRowsKey(projectId)) === "1";
  } catch {
    return false;
  }
}
