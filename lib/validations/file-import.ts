import { z } from "zod";

import type { ImportFileType } from "@/types";

export const MAX_KB_UPLOAD_SIZE = 20 * 1024 * 1024; // 20MB

const EXTENSION_TO_FILE_TYPE: Record<string, ImportFileType> = {
  pdf: "pdf",
  docx: "docx",
  txt: "txt",
};

const MIME_TO_FILE_TYPE: Record<string, ImportFileType> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    "docx",
  "text/plain": "txt",
};

/**
 * Normalize an uploaded filename into a stable key used to detect
 * re-uploads of "the same" knowledge base document (filename + org).
 */
export function normalizeSourceKey(filename: string): string {
  const base = filename.trim().toLowerCase().normalize("NFKC");
  return base.replace(/\s+/g, "-").replace(/[^a-z0-9._-]/g, "");
}

export function getFileExtension(filename: string): string {
  const match = /\.([a-z0-9]+)$/i.exec(filename.trim());
  return match ? match[1].toLowerCase() : "";
}

export function detectImportFileType(
  filename: string,
  mimeType: string
): ImportFileType | null {
  const byMime = MIME_TO_FILE_TYPE[mimeType.toLowerCase()];
  if (byMime) return byMime;

  const extension = getFileExtension(filename);
  return EXTENSION_TO_FILE_TYPE[extension] ?? null;
}

export const fileImportUploadSchema = z.object({
  fileType: z.enum(["pdf", "docx", "txt"]),
  sourceKey: z.string().trim().min(1, "File name is required"),
  originalFilename: z.string().trim().min(1, "File name is required"),
});

export type FileImportUploadInput = z.infer<typeof fileImportUploadSchema>;
