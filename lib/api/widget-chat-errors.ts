/**
 * Public error body for widget chat failures before streaming starts: generic
 * text that reveals nothing about the organization or the platform.
 */
export function widgetChatErrorBody(status: number): { error: string } {
  if (status === 401) return { error: "Invalid widget credentials or session." };
  if (status === 403) return { error: "This widget is not available on this website." };
  if (status === 409) return { error: "Another message is still being processed." };
  if (status === 429) return { error: "Too many requests. Please try again shortly." };
  return { error: "Chat is temporarily unavailable." };
}
