export const EMBED_FRAMEWORKS = ["html", "nextjs", "react", "wordpress"] as const;

export type EmbedFramework = (typeof EMBED_FRAMEWORKS)[number];

export const EMBED_FRAMEWORK_LABELS: Record<EmbedFramework, string> = {
  html: "HTML",
  nextjs: "Next.js",
  react: "React",
  wordpress: "WordPress",
};

export const EMBED_FRAMEWORK_HINTS: Record<EmbedFramework, string> = {
  html: "Paste before the closing </body> tag on every page that should show the chat.",
  nextjs: "Add to the root layout (app/layout.tsx) inside <body>, so it loads on every page.",
  react: "Render this component once, near the root of the app (for example in App).",
  wordpress:
    "Add to your child theme's functions.php, or paste the HTML version into a header and footer snippet plugin.",
};

type EmbedSnippetInput = {
  appUrl: string;
  orgId: string;
  siteId: string;
};

// Built with string joins so the source never contains a literal closing
// script tag, which would end an inline script when this code is bundled.
const SCRIPT_CLOSE = "</" + "script>";

/** Install code for each framework. Uses data-site-id; widget.js also accepts the old data-widget-key. */
export function buildEmbedSnippets({
  appUrl,
  orgId,
  siteId,
}: EmbedSnippetInput): Record<EmbedFramework, string> {
  const src = `${appUrl.replace(/\/+$/, "")}/widget.js`;
  const html = `<script src="${src}" data-org-id="${orgId}" data-site-id="${siteId}">${SCRIPT_CLOSE}`;

  return {
    html,
    nextjs: [
      `import Script from "next/script";`,
      ``,
      `// Inside <body> in app/layout.tsx`,
      `<Script`,
      `  src="${src}"`,
      `  data-org-id="${orgId}"`,
      `  data-site-id="${siteId}"`,
      `  strategy="afterInteractive"`,
      `/>`,
    ].join("\n"),
    react: [
      `import { useEffect } from "react";`,
      ``,
      `export function SnapBotWidget() {`,
      `  useEffect(() => {`,
      `    if (document.querySelector('script[data-site-id="${siteId}"]')) return;`,
      `    const script = document.createElement("script");`,
      `    script.src = "${src}";`,
      `    script.async = true;`,
      `    script.dataset.orgId = "${orgId}";`,
      `    script.dataset.siteId = "${siteId}";`,
      `    document.body.appendChild(script);`,
      `  }, []);`,
      ``,
      `  return null;`,
      `}`,
    ].join("\n"),
    wordpress: [
      `// functions.php (child theme)`,
      `add_action('wp_footer', function () {`,
      `  ?>`,
      `  ${html}`,
      `  <?php`,
      `});`,
    ].join("\n"),
  };
}
