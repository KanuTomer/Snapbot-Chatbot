export function isPublicWidgetRequestPath(pathname: string): boolean {
  return (
    pathname === "/widget.js" ||
    pathname === "/api/widget" ||
    pathname.startsWith("/api/widget/")
  );
}
