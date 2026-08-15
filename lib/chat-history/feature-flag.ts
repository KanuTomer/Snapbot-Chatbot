export function isChatHistoryEnabled(): boolean {
  const value = process.env.ENABLE_CHAT_HISTORY;
  if (value === undefined || value === "") return true;
  return value.toLowerCase() !== "false" && value !== "0";
}
