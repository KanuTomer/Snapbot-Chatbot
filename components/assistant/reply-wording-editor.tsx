"use client";

import { useState } from "react";

import {
  REPLY_MESSAGE_KEYS,
  REPLY_MESSAGE_MAX_LENGTH,
  REPLY_MESSAGE_META,
  replyMessageProblems,
  type ReplyMessageKey,
  type ReplyMessageMeta,
  type ReplyMessageOverrides,
  type ReplyMessages,
} from "@/lib/chat/reply-messages";
import { CHAT_LANGUAGES } from "@/lib/validations/assistant-settings";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

const LANGUAGE_LABELS = { en: "English", hi: "Hindi", hinglish: "Hinglish" } as const;

const GROUPS: ReplyMessageMeta["group"][] = [
  "No answer",
  "Contact asks",
  "Contact preferences",
  "Lead details",
  "Other",
];

/**
 * Per-language wording overrides. A blank field inherits `inherited`, which
 * is shown as its placeholder. One language shows at a time and one group
 * opens at a time, so the list stays short.
 */
export function ReplyWordingEditor({
  value,
  inherited,
  onChange,
  disabled,
}: {
  value: ReplyMessageOverrides;
  inherited: ReplyMessages;
  onChange: (next: ReplyMessageOverrides) => void;
  disabled?: boolean;
}) {
  const [language, setLanguage] = useState<(typeof CHAT_LANGUAGES)[number]>("en");

  function update(key: ReplyMessageKey, language: (typeof CHAT_LANGUAGES)[number], text: string) {
    const byLanguage = { ...value[key], [language]: text };
    if (!text) delete byLanguage[language];
    const next = { ...value, [key]: byLanguage };
    if (Object.keys(byLanguage).length === 0) delete next[key];
    onChange(next);
  }

  return (
    <div className="space-y-2">
      <div className="inline-flex rounded-lg border p-0.5" role="group" aria-label="Language">
        {CHAT_LANGUAGES.map((option) => {
          const invalid = REPLY_MESSAGE_KEYS.some((key) => {
            const text = value[key]?.[option] ?? "";
            return text.trim() && replyMessageProblems(key, text).length > 0;
          });
          return (
            <Button
              key={option}
              type="button"
              size="sm"
              variant={language === option ? "secondary" : "ghost"}
              aria-pressed={language === option}
              onClick={() => setLanguage(option)}
            >
              {LANGUAGE_LABELS[option]}
              {invalid ? <span className="size-1.5 rounded-full bg-destructive" aria-label="has a problem" /> : null}
            </Button>
          );
        })}
      </div>
      {GROUPS.map((group) => {
        const keys = REPLY_MESSAGE_KEYS.filter((key) => REPLY_MESSAGE_META[key].group === group);
        const changed = keys.reduce(
          (count, key) => count + Object.values(value[key] ?? {}).filter(Boolean).length,
          0
        );
        return (
          <details key={group} name="reply-wording" className="rounded-lg border px-3 py-2">
            <summary className="cursor-pointer text-sm font-medium">
              {group}
              {changed ? (
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  {changed} changed
                </span>
              ) : null}
            </summary>
            <div className="space-y-4 pb-2 pt-3">
              {keys.map((key) => {
                const meta = REPLY_MESSAGE_META[key];
                const id = `message-${key}-${language}`;
                const text = value[key]?.[language] ?? "";
                const problems = text.trim() ? replyMessageProblems(key, text) : [];
                return (
                  <div key={key} className="space-y-1">
                    <label htmlFor={id} className="block">
                      <span className="text-sm font-medium">{meta.label}</span>
                      {meta.hint ? (
                        <span className="block text-xs text-muted-foreground">{meta.hint}</span>
                      ) : null}
                    </label>
                    <Textarea
                      id={id}
                      rows={1}
                      className="min-h-9"
                      maxLength={REPLY_MESSAGE_MAX_LENGTH}
                      value={text}
                      disabled={disabled}
                      placeholder={inherited[key][language]}
                      aria-invalid={problems.length > 0 || undefined}
                      onChange={(event) => update(key, language, event.target.value)}
                    />
                    {problems.length ? (
                      <p className="text-xs text-destructive">
                        This message {problems.join("; ")}.
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </details>
        );
      })}
    </div>
  );
}
