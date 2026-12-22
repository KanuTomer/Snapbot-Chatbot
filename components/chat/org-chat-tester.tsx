"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

import { Label } from "@/components/ui/label";
import {
  getContactHeading,
  getServiceUnavailableMessage,
} from "@/lib/chat/language";
import { whatsappHref } from "@/lib/chat/contact-links";
import { splitReplyLinks } from "@/lib/chat/reply-links";
import {
  consumeChatStream,
  INCOMPLETE_STREAM_MESSAGE,
  type ChatStreamError,
} from "@/lib/chat/stream-client";
import { DEFAULT_WELCOME_MESSAGE } from "@/lib/widget/constants";
import { readableTextOn } from "@/lib/widget/custom-colors";
import { resolveThemeColors } from "@/lib/widget/themes";
import type {
  ChatCitation,
  ChatContactInfo,
  ChatLanguage,
  ChatResponseKind,
  WidgetSuggestedFaq,
  WidgetThemeColors,
  WidgetThemeId,
} from "@/types";

type Message = {
  role: "user" | "assistant";
  content: string;
  kind?: ChatResponseKind;
  contact?: ChatContactInfo;
  showContactBlock?: boolean;
  language?: ChatLanguage;
  citations?: ChatCitation[];
  /** The stream ended before `done`: the text shown is only part of the reply. */
  incomplete?: boolean;
};

export type WidgetAppearanceProps = {
  title: string;
  theme: WidgetThemeId;
  customColors: WidgetThemeColors | null;
  welcomeMessage: string | null;
  suggestedFaqs: WidgetSuggestedFaq[];
  branding?: {
    showPoweredBy: boolean;
    poweredByText: string | null;
    poweredByUrl: string | null;
  };
};

type OrgChatTesterProps = {
  orgId: string;
  importJobs: { id: string; source_url: string }[];
  widgetAppearance: WidgetAppearanceProps;
};

function hasContactInfo(contact?: ChatContactInfo): boolean {
  if (!contact) return false;
  return (
    contact.emails.length > 0 ||
    contact.phones.length > 0 ||
    contact.tollFree.length > 0 ||
    (contact.whatsapp?.length ?? 0) > 0
  );
}

/** The server's decision; older responses without it fall back to the wording check. */
function shouldShowContactBlock(message: Message): boolean {
  if (typeof message.showContactBlock === "boolean") return message.showContactBlock;
  return !/whatsapp|share your name|contact you soon|email/i.test(message.content);
}

function withLabel(contact: ChatContactInfo, value: string): string {
  const label = contact.labels?.[value];
  return label ? `${label}: ${value}` : value;
}

function BotBubble({
  message,
  colors,
}: {
  message: Message;
  colors: WidgetThemeColors;
}) {
  const language = message.language ?? "en";
  const isUnavailable = message.kind === "service_unavailable" || message.incomplete;
  const isNoAnswer = message.kind === "no_answer";

  return (
    <div
      className="max-w-[88%] self-start rounded-xl border px-3.5 py-2.5 text-sm leading-normal"
      style={{
        background: colors.botBubble,
        borderColor: colors.border,
        color: colors.text,
        borderStyle: isUnavailable ? "dashed" : "solid",
        opacity: isUnavailable ? 0.92 : 1,
      }}
    >
      <div className="flex flex-col gap-2">
        <p className="whitespace-pre-wrap">
          {splitReplyLinks(message.content).map((part, index) =>
            part.type === "link" ? (
              <a
                key={index}
                href={part.href}
                target="_blank"
                rel="noopener noreferrer"
                className="underline"
                style={{ color: colors.accent }}
              >
                {part.text}
              </a>
            ) : (
              part.text
            )
          )}
        </p>

        {message.incomplete && (
          <p className="m-0 text-xs italic opacity-80">{INCOMPLETE_STREAM_MESSAGE}</p>
        )}

        {isNoAnswer &&
          hasContactInfo(message.contact) &&
          shouldShowContactBlock(message) && (
          <div
            className="flex flex-col gap-1.5 border-t border-dashed pt-2.5"
            style={{ borderColor: colors.border }}
          >
            <p className="m-0 text-[13px] font-semibold">
              {getContactHeading(language)}
            </p>
            <div className="flex flex-col gap-1">
              {message.contact!.emails.map((email) => (
                <a
                  key={email}
                  href={`mailto:${email}`}
                  className="text-[13px] hover:underline"
                  style={{ color: colors.accent }}
                >
                  {withLabel(message.contact!, email)}
                </a>
              ))}
              {message.contact!.tollFree.map((number) => (
                <a
                  key={number}
                  href={`tel:${number.replace(/\s+/g, "")}`}
                  className="text-[13px] hover:underline"
                  style={{ color: colors.accent }}
                >
                  Toll-free: {number}
                </a>
              ))}
              {message.contact!.phones.map((phone) => (
                <a
                  key={phone}
                  href={`tel:${phone.replace(/\s+/g, "")}`}
                  className="text-[13px] hover:underline"
                  style={{ color: colors.accent }}
                >
                  {withLabel(message.contact!, phone)}
                </a>
              ))}
              {(message.contact!.whatsapp ?? []).map((number) => (
                <a
                  key={`wa-${number}`}
                  href={whatsappHref(number)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[13px] hover:underline"
                  style={{ color: colors.accent }}
                >
                  {message.contact!.labels?.[number]
                    ? `${message.contact!.labels[number]} (WhatsApp): ${number}`
                    : `WhatsApp: ${number}`}
                </a>
              ))}
            </div>
          </div>
        )}

        {message.citations && message.citations.length > 0 && (
          <div
            className="border-t pt-2 text-xs"
            style={{ borderColor: colors.border }}
          >
            <p className="mb-1 font-semibold text-[#525252]">Sources</p>
            {message.citations.map((c) => (
              <a
                key={c.chunkId ?? `${c.pageUrl}-${c.index}`}
                href={c.pageUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mb-0.5 block text-[#2563eb] hover:underline"
              >
                {c.pageTitle || c.pageUrl}
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function OrgChatTester({
  orgId,
  importJobs,
  widgetAppearance,
}: OrgChatTesterProps) {
  const colors = useMemo(
    () =>
      resolveThemeColors(
        widgetAppearance.theme,
        false,
        widgetAppearance.customColors
      ),
    [widgetAppearance.theme, widgetAppearance.customColors]
  );

  const welcomeText =
    widgetAppearance.welcomeMessage?.trim() || DEFAULT_WELCOME_MESSAGE;

  const [messages, setMessages] = useState<Message[]>([
    { role: "assistant", content: welcomeText },
  ]);
  const [question, setQuestion] = useState("");
  const [importJobId, setImportJobId] = useState("");
  const [pending, setPending] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [streamMode, setStreamMode] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dashboardSessionRef = useRef<string | null>(null);

  function getDashboardSessionId(): string {
    if (dashboardSessionRef.current) return dashboardSessionRef.current;
    const key = `snapbot-dashboard-chat-session:${orgId}`;
    const stored = window.sessionStorage.getItem(key);
    const id = stored && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(stored)
      ? stored
      : crypto.randomUUID();
    window.sessionStorage.setItem(key, id);
    dashboardSessionRef.current = id;
    return id;
  }

  const showChips =
    !hasInteracted && widgetAppearance.suggestedFaqs.length >= 2;

  const footerLabel =
    widgetAppearance.branding?.poweredByText?.trim() || "Powered by SnapBot";

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, pending]);

  async function sendQuestion(text: string, fromFaq = false) {
    const trimmed = text.trim();
    if (!trimmed || pending) return;

    setHasInteracted(true);
    setQuestion("");
    setMessages((prev) => [...prev, { role: "user", content: trimmed }]);
    setPending(true);

    try {
      const response = await fetch(`/api/organizations/${orgId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: trimmed,
          importJobId: importJobId || undefined,
          chatSessionId: getDashboardSessionId(),
          fromFaq: fromFaq || undefined,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            // The typed error body says what to do (wait, add a key, ...).
            content:
              typeof data?.message === "string"
                ? data.message
                : getServiceUnavailableMessage("en"),
            kind: "service_unavailable",
            language: "en",
          },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.answer ?? "No answer",
          kind: data.kind ?? "answer",
          contact: data.contact,
          showContactBlock: data.showContactBlock,
          language: data.language,
          citations: data.citations,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: getServiceUnavailableMessage("en"),
          kind: "service_unavailable",
          language: "en",
        },
      ]);
    } finally {
      setPending(false);
    }
  }

  async function sendQuestionStreaming(text: string, fromFaq = false) {
    const trimmed = text.trim();
    if (!trimmed || pending) return;

    setHasInteracted(true);
    setQuestion("");
    setMessages((prev) => [
      ...prev,
      { role: "user", content: trimmed },
      { role: "assistant", content: "" },
    ]);
    setPending(true);

    try {
      await consumeChatStream(
        `/api/organizations/${orgId}/chat/stream`,
        {
          question: trimmed,
          importJobId: importJobId || undefined,
          chatSessionId: getDashboardSessionId(),
          fromFaq: fromFaq || undefined,
        },
        {
          onDelta(delta) {
            setMessages((prev) => {
              const next = [...prev];
              const last = next[next.length - 1];
              next[next.length - 1] = { ...last, content: last.content + delta };
              return next;
            });
          },
          onDone(payload) {
            setMessages((prev) => {
              const next = [...prev];
              const last = next[next.length - 1];
              next[next.length - 1] = {
                ...last,
                kind: payload.kind,
                language: payload.language,
                citations: payload.citations,
                contact: payload.contact,
                showContactBlock: payload.showContactBlock,
              };
              return next;
            });
          },
          onError(error: ChatStreamError) {
            setMessages((prev) => {
              const next = [...prev];
              const last = next[next.length - 1];
              if (error.kind === "incomplete" && last.content) {
                next[next.length - 1] = { ...last, incomplete: true };
                return next;
              }
              next[next.length - 1] = {
                role: "assistant",
                content: error.message || getServiceUnavailableMessage("en"),
                kind: "service_unavailable",
                language: "en",
              };
              return next;
            });
          },
        }
      );
    } catch {
      setMessages((prev) => {
        const next = [...prev];
        next[next.length - 1] = {
          role: "assistant",
          content: getServiceUnavailableMessage("en"),
          kind: "service_unavailable",
          language: "en",
        };
        return next;
      });
    } finally {
      setPending(false);
    }
  }

  // Sent like a typed question, flagged as a chip: the server replies with the
  // stored answer and keeps the turn in this tab's chat memory, as the widget does.
  function handleFaqClick(faq: WidgetSuggestedFaq) {
    if (pending) return;
    void (streamMode
      ? sendQuestionStreaming(faq.question, true)
      : sendQuestion(faq.question, true));
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    void (streamMode ? sendQuestionStreaming(question) : sendQuestion(question));
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void (streamMode ? sendQuestionStreaming(question) : sendQuestion(question));
    }
  }

  return (
    <>
      <div className="mx-auto w-full max-w-sm space-y-3">
        {importJobs.length > 0 && (
          <div className="rounded-lg border bg-card">
            <button
              type="button"
              className="flex w-full items-center justify-between px-3 py-2 text-left text-sm font-medium"
              onClick={() => setAdvancedOpen((v) => !v)}
            >
              Advanced test options
              {advancedOpen ? (
                <ChevronUp className="size-4 text-muted-foreground" />
              ) : (
                <ChevronDown className="size-4 text-muted-foreground" />
              )}
            </button>
            {advancedOpen && (
              <div className="space-y-3 border-t px-3 py-3">
                <div className="space-y-1">
                  <Label htmlFor="importJobId" className="text-xs">
                    Limit to import (optional)
                  </Label>
                  <select
                    id="importJobId"
                    className="flex h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm text-foreground dark:bg-input/30"
                    value={importJobId}
                    onChange={(e) => setImportJobId(e.target.value)}
                  >
                    <option value="" className="bg-background text-foreground">
                      All indexed content
                    </option>
                    {importJobs.map((job) => (
                      <option
                        key={job.id}
                        value={job.id}
                        className="bg-background text-foreground"
                      >
                        {job.source_url}
                      </option>
                    ))}
                  </select>
                </div>
                <label
                  htmlFor="streamMode"
                  className="flex items-center gap-2 text-xs text-muted-foreground"
                >
                  <input
                    id="streamMode"
                    type="checkbox"
                    className="size-3.5 rounded border-input"
                    checked={streamMode}
                    onChange={(e) => setStreamMode(e.target.checked)}
                  />
                  Stream response
                </label>
              </div>
            )}
          </div>
        )}

        <div
          className="flex h-[520px] w-full flex-col overflow-hidden rounded-2xl shadow-xl"
          style={{
            background: colors.panelBg,
            border: `1px solid ${colors.border}`,
            color: colors.text,
          }}
        >
          <div
            className="flex items-center justify-between px-4 py-4"
            style={{ background: colors.header, color: readableTextOn(colors.header) }}
          >
            <h3 className="text-base font-semibold">{widgetAppearance.title}</h3>
          </div>

          <div
            className="flex flex-1 flex-col gap-3 overflow-y-auto p-4"
            style={{ background: colors.messagesBg }}
          >
            {messages.map((msg, index) =>
              msg.role === "user" ? (
                <div
                  key={index}
                  className="max-w-[88%] self-end rounded-xl px-3.5 py-2.5 text-sm leading-normal"
                  style={{
                    background: colors.userBubble,
                    color: readableTextOn(colors.userBubble),
                    borderBottomRightRadius: 4,
                  }}
                >
                  {msg.content}
                </div>
              ) : (
                <BotBubble key={index} message={msg} colors={colors} />
              )
            )}
            {pending && (
              <div
                className="flex items-center gap-[5px] self-start rounded-xl border px-3.5 py-2.5"
                style={{
                  background: colors.botBubble,
                  borderColor: colors.border,
                  borderBottomLeftRadius: 4,
                }}
                aria-label="Assistant is typing"
              >
                {[0, 150, 300].map((delay) => (
                  <span
                    key={delay}
                    aria-hidden
                    className="size-[7px] animate-bounce rounded-full bg-[#737373]"
                    style={{ animationDelay: `${delay}ms` }}
                  />
                ))}
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <form
            onSubmit={handleSubmit}
            className="space-y-2 border-t p-3"
            style={{
              borderColor: colors.border,
              background: colors.panelBg,
            }}
          >
            {showChips && (
              <div className="flex flex-wrap gap-1.5">
                {widgetAppearance.suggestedFaqs.map((faq) => (
                  <button
                    key={faq.question}
                    type="button"
                    className="rounded-full border px-2.5 py-1.5 text-xs transition-colors hover:border-current"
                    style={{
                      borderColor: colors.border,
                      background: colors.botBubble,
                      color: colors.text,
                    }}
                    onClick={() => handleFaqClick(faq)}
                    disabled={pending}
                  >
                    {faq.question}
                  </button>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <textarea
                ref={textareaRef}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask a question..."
                rows={1}
                disabled={pending}
                aria-label="Message"
                className="min-h-9 flex-1 resize-none rounded-lg border px-3 py-2 text-sm outline-none focus-visible:ring-1"
                style={{
                  borderColor: colors.border,
                  background: colors.panelBg,
                  color: colors.text,
                }}
              />
              <button
                type="submit"
                disabled={pending || !question.trim()}
                className="rounded-lg px-4 text-sm font-medium disabled:opacity-50"
                style={{ background: colors.button, color: readableTextOn(colors.button) }}
              >
                Send
              </button>
            </div>
            {widgetAppearance.branding?.showPoweredBy && (
              <p className="text-center text-[11px] opacity-70">
                {widgetAppearance.branding.poweredByUrl ? (
                  <a
                    href={widgetAppearance.branding.poweredByUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline"
                    style={{ color: colors.text }}
                  >
                    {footerLabel}
                  </a>
                ) : (
                  footerLabel
                )}
              </p>
            )}
          </form>
        </div>
      </div>
    </>
  );
}
