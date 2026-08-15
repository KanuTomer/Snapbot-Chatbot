import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import type { ImportFileType } from "@/types";

export type ParsedFileContent = {
  content: string;
};

function resolvePdfWorkerSrc(): string {
  const legacy = join(
    process.cwd(),
    "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"
  );
  const build = join(
    process.cwd(),
    "node_modules/pdfjs-dist/build/pdf.worker.mjs"
  );
  const chosen = existsSync(legacy) ? legacy : build;
  return pathToFileURL(chosen).href;
}

async function parsePdf(buffer: Buffer): Promise<string> {
  const { PDFParse } = await import("pdf-parse");
  PDFParse.setWorker(resolvePdfWorkerSrc());

  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getText();
    return result.text ?? "";
  } finally {
    await parser.destroy();
  }
}

async function parseDocx(buffer: Buffer): Promise<string> {
  const mammoth = await import("mammoth");
  const result = await mammoth.convertToMarkdown({ buffer });
  return result.value ?? "";
}

function parseTxt(buffer: Buffer): string {
  return buffer.toString("utf-8");
}

/**
 * Extract plain/markdown text content from an uploaded knowledge base file.
 * Supports pdf, docx, and txt — matches import_jobs.file_type.
 */
export async function parseUploadedFile(
  buffer: Buffer,
  fileType: ImportFileType
): Promise<ParsedFileContent> {
  switch (fileType) {
    case "pdf":
      return { content: await parsePdf(buffer) };
    case "docx":
      return { content: await parseDocx(buffer) };
    case "txt":
      return { content: parseTxt(buffer) };
    default:
      return { content: "" };
  }
}
