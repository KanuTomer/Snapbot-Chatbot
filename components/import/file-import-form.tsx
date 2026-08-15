"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Upload } from "lucide-react";

import { useUsageLimitModal } from "@/components/billing/use-usage-limit-modal";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

type FileImportFormProps = {
  orgId: string;
};

const ACCEPTED_EXTENSIONS = ".pdf,.docx,.txt";

export function FileImportForm({ orgId }: FileImportFormProps) {
  const router = useRouter();
  const { modal, handleApiResponse } = useUsageLimitModal();
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = inputRef.current?.files?.[0];

    if (!file) {
      setError("Choose a PDF, DOCX, or TXT file to upload");
      return;
    }

    setError(null);
    setNotice(null);
    setPending(true);

    try {
      const body = new FormData();
      body.append("file", file);

      const response = await fetch(
        `/api/organizations/${orgId}/imports/upload`,
        { method: "POST", body }
      );

      if (await handleApiResponse(response)) {
        return;
      }

      const data = await response.json();

      if (!response.ok) {
        setError(data.error ?? "Failed to upload file");
        return;
      }

      setNotice(
        data.isReplace
          ? "Re-upload received — replacing the previous version once indexing finishes."
          : "File received and queued for processing."
      );
      setFileName(null);
      if (inputRef.current) inputRef.current.value = "";
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      {modal}
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <div className="space-y-2">
          <Label htmlFor="kb-file">Upload document</Label>
          <input
            ref={inputRef}
            id="kb-file"
            name="file"
            type="file"
            accept={ACCEPTED_EXTENSIONS}
            className="hidden"
            onChange={(event) =>
              setFileName(event.target.files?.[0]?.name ?? null)
            }
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex w-full items-center gap-2.5 rounded-lg border border-dashed border-input px-3 py-3 text-left text-sm transition-colors hover:bg-muted/50"
          >
            {fileName ? (
              <FileText className="size-4 shrink-0 text-primary" />
            ) : (
              <Upload className="size-4 shrink-0 text-muted-foreground" />
            )}
            <span className="min-w-0 flex-1 truncate">
              {fileName ?? "Choose a PDF, DOCX, or TXT file"}
            </span>
          </button>
          <Button type="submit" disabled={pending} className="w-full">
            {pending ? "Uploading..." : "Upload file"}
          </Button>
        </div>
        {notice && <p className="text-xs text-muted-foreground">{notice}</p>}
        <p className="text-xs text-muted-foreground">
          Re-uploading a file with the same name replaces its content in the
          knowledge base once the new version finishes indexing — the old
          version stays live until then.
        </p>
      </form>
    </>
  );
}
