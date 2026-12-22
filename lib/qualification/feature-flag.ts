export function isAiQualificationEnabled(): boolean {
  const value = process.env.ENABLE_AI_QUALIFICATION;
  if (value === undefined || value === "") return true;
  return value.toLowerCase() !== "false" && value !== "0";
}

export function isLeadScoreWorkerEnabled(): boolean {
  const value = process.env.ENABLE_LEAD_SCORE_WORKER;
  if (value === undefined || value === "") return true;
  return value.toLowerCase() !== "false" && value !== "0";
}

export function getQualificationModel(): string {
  return process.env.QUALIFICATION_MODEL || "gemini-3.1-flash-lite";
}

export function getQualificationMaxContextTurns(): number {
  const parsed = Number(process.env.QUALIFICATION_MAX_CONTEXT_TURNS ?? "4");
  if (!Number.isFinite(parsed) || parsed < 1) return 4;
  return Math.min(8, Math.floor(parsed));
}
