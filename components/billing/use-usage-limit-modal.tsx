"use client";

import { useCallback, useState } from "react";

import { UpgradeModal } from "@/components/billing/upgrade-modal";
import {
  parseLimitErrorBody,
  parseLimitErrorResponse,
} from "@/lib/billing/parse-limit-error";

export function useUsageLimitModal() {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState<string>();
  const [code, setCode] = useState<string>();

  const showLimitError = useCallback(
    (limitMessage: string, limitCode?: string) => {
      setMessage(limitMessage);
      setCode(limitCode);
      setOpen(true);
    },
    []
  );

  const handleApiResponse = useCallback(
    async (response: Response): Promise<boolean> => {
      const limit = await parseLimitErrorResponse(response);
      if (limit) {
        showLimitError(limit.message, limit.code);
        return true;
      }
      return false;
    },
    [showLimitError]
  );

  const handleLimitJson = useCallback(
    (body: unknown, status: number): boolean => {
      if (status !== 402) return false;
      const limit = parseLimitErrorBody(body);
      if (!limit) return false;
      showLimitError(limit.message, limit.code);
      return true;
    },
    [showLimitError]
  );

  const modal = (
    <UpgradeModal
      open={open}
      onClose={() => setOpen(false)}
      message={message}
      code={code}
    />
  );

  return { modal, showLimitError, handleApiResponse, handleLimitJson };
}
