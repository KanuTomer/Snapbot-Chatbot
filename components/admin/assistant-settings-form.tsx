"use client";

import { useState, useTransition } from "react";
import { AlertTriangle } from "lucide-react";
import { toast } from "sonner";

import { updatePlatformAssistantSettingsAction } from "@/lib/actions/admin/assistant-settings";
import {
  DEFAULT_REPLY_MESSAGES,
  type ReplyMessageOverrides,
} from "@/lib/chat/reply-messages";
import { DEFAULT_BUYING_INTENT_TERMS } from "@/lib/qualification/buying-intent";
import {
  DEFAULT_PERSONA,
  DEFAULT_PLATFORM_ASSISTANT_SETTINGS,
  PERSONA_MAX_LENGTH,
  type PlatformAssistantSettings,
} from "@/lib/validations/assistant-settings";
import { ReplyWordingEditor } from "@/components/assistant/reply-wording-editor";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type NumberField =
  | "shortMaxSentences"
  | "shortMaxWords"
  | "detailedMaxSentences"
  | "detailedMaxWords"
  | "maxBullets"
  | "maxOutputTokens"
  | "contactAskMaxPerChat"
  | "retrievalChunkLimit"
  | "retrievalSimilarityThreshold";

type NumberInput = { key: NumberField; label: string; hint: string; step?: string };

const STYLE_NUMBERS: NumberInput[] = [
  { key: "shortMaxSentences", label: "Short replies: sentences", hint: "1–6" },
  { key: "shortMaxWords", label: "Short replies: words", hint: "30–200" },
  { key: "detailedMaxSentences", label: "Detailed replies: sentences", hint: "1–12" },
  { key: "detailedMaxWords", label: "Detailed replies: words", hint: "30–400" },
  { key: "maxBullets", label: "Bullets in a spec list", hint: "0–8; 0 means no bullets" },
  { key: "maxOutputTokens", label: "Output token cap", hint: "200–1200; leave room for the words above" },
];

const RETRIEVAL_NUMBERS: NumberInput[] = [
  { key: "retrievalChunkLimit", label: "Chunks per answer", hint: "3–8; default 5" },
  {
    key: "retrievalSimilarityThreshold",
    label: "Similarity threshold",
    hint: "0.30–0.70; default 0.50. Higher means stricter matches and more no-answers.",
    step: "0.01",
  },
];

const ALL_NUMBERS = [
  ...STYLE_NUMBERS,
  ...RETRIEVAL_NUMBERS,
  { key: "contactAskMaxPerChat", label: "", hint: "" } as NumberInput,
];

type Draft = {
  numbers: Record<NumberField, string>;
  styleRules: string;
  persona: string;
  messages: ReplyMessageOverrides;
  buyingIntentTerms: string;
  contactAskSkipFirstReply: boolean;
};

function toDraft(settings: PlatformAssistantSettings): Draft {
  return {
    numbers: Object.fromEntries(
      ALL_NUMBERS.map(({ key }) => [key, String(settings[key])])
    ) as Record<NumberField, string>,
    styleRules: settings.styleRules.join("\n"),
    persona: settings.persona ?? "",
    messages: settings.messages,
    buyingIntentTerms: (settings.buyingIntentTerms ?? DEFAULT_BUYING_INTENT_TERMS).join("\n"),
    contactAskSkipFirstReply: settings.contactAskSkipFirstReply,
  };
}

function fromDraft(draft: Draft): PlatformAssistantSettings {
  const terms = draft.buyingIntentTerms
    .split(/[\n,]/)
    .map((term) => term.trim())
    .filter(Boolean);
  const isDefaultList =
    terms.length === DEFAULT_BUYING_INTENT_TERMS.length &&
    terms.every((term, index) => term === DEFAULT_BUYING_INTENT_TERMS[index]);
  return {
    ...(Object.fromEntries(
      ALL_NUMBERS.map(({ key }) => [key, Number(draft.numbers[key])])
    ) as Record<NumberField, number>),
    styleRules: draft.styleRules
      .split(/\r?\n/)
      .map((rule) => rule.trim())
      .filter(Boolean),
    persona: draft.persona.trim() || null,
    messages: draft.messages,
    // The unchanged default list is stored as null so it follows code updates.
    buyingIntentTerms: isDefaultList ? null : terms,
    contactAskSkipFirstReply: draft.contactAskSkipFirstReply,
  };
}

/** One settings row: what it is on the left, its fields on the right. */
function Section({ title, description, children }: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-4 py-6 first:pt-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-10">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold">{title}</h3>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      <div className="min-w-0 space-y-4">{children}</div>
    </section>
  );
}

const NEWLINE = "\n";

/** Words as removable chips with an add box; the value stays one term per line. */
function TermChips({
  id,
  value,
  disabled,
  onChange,
}: {
  id: string;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const terms = value.split(NEWLINE).map((term) => term.trim()).filter(Boolean);

  function add(raw: string) {
    const next = raw
      .split(",")
      .map((term) => term.trim())
      .filter((term) => term && !terms.includes(term));
    if (next.length) onChange([...terms, ...next].join(NEWLINE));
    setDraft("");
  }

  return (
    <div className="space-y-2">
      <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto rounded-lg border p-2">
        {terms.map((term) => (
          <span
            key={term}
            className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-xs"
          >
            {term}
            <button
              type="button"
              aria-label={`Remove ${term}`}
              disabled={disabled}
              className="text-muted-foreground hover:text-foreground"
              onClick={() => onChange(terms.filter((item) => item !== term).join(NEWLINE))}
            >
              ×
            </button>
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <Input
          id={id}
          value={draft}
          disabled={disabled}
          placeholder="Add words, separated by commas"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add(draft);
            }
          }}
        />
        <Button type="button" variant="outline" size="sm" className="h-9" disabled={disabled || !draft.trim()} onClick={() => add(draft)}>
          Add
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">{terms.length} words</p>
    </div>
  );
}

export function AssistantSettingsForm({
  initialSettings,
  initialUpdatedAt,
}: {
  initialSettings: PlatformAssistantSettings;
  /** The row version this page loaded; saves send it back. */
  initialUpdatedAt: string | null;
}) {
  const [pending, startTransition] = useTransition();
  const [draft, setDraft] = useState(() => toDraft(initialSettings));
  const [savedVersion, setSavedVersion] = useState(initialUpdatedAt);

  const [confirming, setConfirming] = useState<"save" | "reset" | null>(null);

  function update(patch: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...patch }));
  }

  function save(settings: PlatformAssistantSettings, message = "Saved") {
    startTransition(async () => {
      const result = await updatePlatformAssistantSettingsAction(settings, savedVersion);
      if (result.success) {
        setDraft(toDraft(result.data.settings));
        setSavedVersion(result.data.updatedAt);
        toast.success(message);
      } else {
        toast.error(result.error);
      }
    });
  }

  function numberInputs(inputs: NumberInput[]) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {inputs.map(({ key, label, hint, step }) => (
          <div key={key} className="space-y-1.5">
            <Label htmlFor={key}>{label}</Label>
            <Input
              id={key}
              type="number"
              inputMode={step ? "decimal" : "numeric"}
              step={step}
              value={draft.numbers[key]}
              disabled={pending}
              onChange={(event) =>
                update({ numbers: { ...draft.numbers, [key]: event.target.value } })
              }
            />
            <p className="text-xs text-muted-foreground">{hint}</p>
          </div>
        ))}
      </div>
    );
  }

  return (
    <form
      className="divide-y"
      onSubmit={(event) => {
        event.preventDefault();
        setConfirming("save");
      }}
    >
      <Section
        title="Persona"
        description="The opening line of every chatbot's instructions. Projects can replace it with their own."
      >
        <div className="space-y-1.5">
          <Label htmlFor="persona">Persona line</Label>
          <Textarea
            id="persona"
            rows={3}
            maxLength={PERSONA_MAX_LENGTH}
            value={draft.persona}
            disabled={pending}
            placeholder={DEFAULT_PERSONA}
            onChange={(event) => update({ persona: event.target.value })}
          />
          <p className="text-xs text-muted-foreground">
            One line, up to {PERSONA_MAX_LENGTH} characters. Leave blank for the
            default shown. It can&apos;t change the fixed rules that follow it.
          </p>
        </div>
      </Section>

      <Section title="Reply style">
        {numberInputs(STYLE_NUMBERS)}
        <div className="space-y-1.5">
          <Label htmlFor="styleRules">Style rules</Label>
          <Textarea
            id="styleRules"
            rows={8}
            value={draft.styleRules}
            disabled={pending}
            onChange={(event) => update({ styleRules: event.target.value })}
          />
          <p className="text-xs text-muted-foreground">
            One rule per line, up to 10. Grounding, safety and the reply format
            are fixed and can&apos;t be changed here.
          </p>
        </div>
      </Section>

      <Section
        title="Reply wording"
        description="Fixed messages the chatbot sends without asking the model. Leave a field blank to keep the default shown; projects can override each one."
      >
        <ReplyWordingEditor
          value={draft.messages}
          inherited={DEFAULT_REPLY_MESSAGES}
          disabled={pending}
          onChange={(messages) => update({ messages })}
        />
      </Section>

      <Section
        title="Contact asks"
        description="Visitors are never asked again after they decline or skip a request."
      >
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            checked={draft.contactAskSkipFirstReply}
            disabled={pending}
            onChange={(event) => update({ contactAskSkipFirstReply: event.target.checked })}
          />
          Never ask in the first reply of a chat
        </label>
        <div className="max-w-xs space-y-1.5">
          <Label htmlFor="contactAskMaxPerChat">Maximum asks per chat</Label>
          <Input
            id="contactAskMaxPerChat"
            type="number"
            inputMode="numeric"
            value={draft.numbers.contactAskMaxPerChat}
            disabled={pending}
            onChange={(event) =>
              update({ numbers: { ...draft.numbers, contactAskMaxPerChat: event.target.value } })
            }
          />
          <p className="text-xs text-muted-foreground">
            1–3. Counted over the chat&apos;s recent messages.
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="buyingIntentTerms">Buying-intent words</Label>
          <TermChips
            id="buyingIntentTerms"
            value={draft.buyingIntentTerms}
            disabled={pending}
            onChange={(buyingIntentTerms) => update({ buyingIntentTerms })}
          />
          <p className="text-xs text-muted-foreground">
            One word or phrase per line, matched as whole words. A space or
            hyphen inside a phrase is optional, and a trailing * matches words
            that start with it (बुक* matches बुकिंग). A bare &quot;kitna&quot;
            or &quot;available&quot; isn&apos;t allowed because it also covers
            mileage and feature questions. Projects can add their own words.
          </p>
        </div>
      </Section>

      <Section title="Retrieval">
        <Alert>
          <AlertTriangle className="size-4" />
          <AlertTitle>Affects every customer</AlertTitle>
          <AlertDescription>
            These control which knowledge every chatbot answers from. Check a
            change with the eval harness (npm run eval:chat) before relying on it.
          </AlertDescription>
        </Alert>
        {numberInputs(RETRIEVAL_NUMBERS)}
      </Section>

      <div className="sticky bottom-0 z-10 -mx-(--card-spacing) flex flex-wrap gap-2 border-t bg-card px-(--card-spacing) py-3">
        <Button type="submit" size="sm" disabled={pending}>
          Save
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={() => setConfirming("reset")}
        >
          Reset to defaults
        </Button>
      </div>
      <ConfirmDialog
        open={confirming !== null}
        onOpenChange={(open) => {
          if (!open) setConfirming(null);
        }}
        title={confirming === "reset" ? "Reset every reply default?" : "Save reply defaults?"}
        description={
          confirming === "reset"
            ? "All of these settings go back to SnapBot's built-in defaults for every project, except where a project overrides them. Your current text is lost."
            : "These apply to every project's next message, except where a project overrides them."
        }
        confirmLabel={confirming === "reset" ? "Reset to defaults" : "Save"}
        destructive={confirming === "reset"}
        onConfirm={() => {
          if (confirming === "reset") {
            save(DEFAULT_PLATFORM_ASSISTANT_SETTINGS, "Restored defaults");
          } else {
            save(fromDraft(draft));
          }
        }}
      />
    </form>
  );
}
