export function isConversationOrchestratorEnabled(): boolean {
  const value = process.env.ENABLE_CONVERSATION_ORCHESTRATOR;
  if (value === undefined || value === "") return true;
  return value.toLowerCase() !== "false" && value !== "0";
}
