"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

import { updateOrgAssistantSettingsAction } from "@/lib/actions/assistant-settings";
import {
  resolveReplyMessages,
  type ReplyMessageOverrides,
} from "@/lib/chat/reply-messages";
import {
  CHAT_LANGUAGES,
  DEFAULT_PERSONA,
  EMPTY_ORG_ASSISTANT_SETTINGS,
  EXTRA_CONTACTS_MAX,
  PERSONA_MAX_LENGTH,
  type ExtraContact,
  type OrgAssistantSettings,
  type PlatformAssistantSettings,
} from "@/lib/validations/assistant-settings";
import { ReplyWordingEditor } from "@/components/assistant/reply-wording-editor";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";

type Language = (typeof CHAT_LANGUAGES)[number];

const LANGUAGE_LABELS: Record<Language, string> = {
  en: "English",
  hi: "Hindi",
  hinglish: "Hinglish",
};

const CONTACT_ORDERS = {
  "phone,email": "Phone, then email",
  "email,phone": "Email, then phone",
  phone: "Phone only",
  email: "Email only",
} as const;

const EXTRA_CONTACT_KIND_LABELS: Record<ExtraContact["kind"], string> = {
  phone: "Phone",
  whatsapp: "WhatsApp",
  email: "Email",
};

type ExtraContactDraft = { kind: ExtraContact["kind"]; value: string; label: string };

const SELECT_CLASS =
  "flex h-9 w-full rounded-lg border border-input bg-background px-3 text-sm disabled:cursor-not-allowed disabled:opacity-50";

type Draft = {
  businessDescription: string;
  assistantInstructions: string;
  replyLength: string;
  contactAskPolicy: string;
  contactAskAfterTurns: string;
  contactOrder: string;
  extraIntentKeywords: string;
  productTerms: string;
  allowedLanguages: Language[];
  defaultLanguage: string;
  primaryPhone: string;
  primaryEmail: string;
  primaryWhatsapp: string;
  extraContacts: ExtraContactDraft[];
  onlyConfiguredContacts: boolean;
  persona: string;
  messages: ReplyMessageOverrides;
};

function toDraft(settings: OrgAssistantSettings): Draft {
  return {
    businessDescription: settings.businessDescription ?? "",
    assistantInstructions: settings.assistantInstructions ?? "",
    replyLength: settings.replyLength ?? "",
    contactAskPolicy: settings.contactAskPolicy ?? "",
    contactAskAfterTurns: String(settings.contactAskAfterTurns ?? 2),
    contactOrder: settings.contactFields?.join(",") ?? "",
    extraIntentKeywords: settings.extraIntentKeywords?.join(", ") ?? "",
    productTerms: settings.productTerms?.join(", ") ?? "",
    allowedLanguages: settings.allowedLanguages ?? [...CHAT_LANGUAGES],
    defaultLanguage: settings.defaultLanguage ?? "",
    primaryPhone: settings.primaryPhone ?? "",
    primaryEmail: settings.primaryEmail ?? "",
    primaryWhatsapp: settings.primaryWhatsapp ?? "",
    extraContacts: (settings.extraContacts ?? []).map((contact) => ({
      kind: contact.kind,
      value: contact.value,
      label: contact.label ?? "",
    })),
    onlyConfiguredContacts: settings.contactSource === "configured_only",
    persona: settings.persona ?? "",
    messages: settings.messages,
  };
}

function parseTerms(value: string): string[] | null {
  const terms = value
    .split(/[,\n]/)
    .map((term) => term.trim())
    .filter(Boolean);
  return terms.length ? [...new Set(terms)] : null;
}

function fromDraft(draft: Draft): OrgAssistantSettings {
  const policy = (draft.contactAskPolicy || null) as OrgAssistantSettings["contactAskPolicy"];
  return {
    businessDescription: draft.businessDescription.trim() || null,
    assistantInstructions: draft.assistantInstructions.trim() || null,
    replyLength: (draft.replyLength || null) as OrgAssistantSettings["replyLength"],
    contactAskPolicy: policy,
    contactAskAfterTurns: policy === "after_turns" ? Number(draft.contactAskAfterTurns) : null,
    contactFields: draft.contactOrder
      ? (draft.contactOrder.split(",") as Array<"phone" | "email">)
      : null,
    extraIntentKeywords: parseTerms(draft.extraIntentKeywords),
    productTerms: parseTerms(draft.productTerms),
    // All three languages is the same as inheriting, so store nothing.
    allowedLanguages:
      draft.allowedLanguages.length === CHAT_LANGUAGES.length ? null : draft.allowedLanguages,
    defaultLanguage: (draft.defaultLanguage || null) as OrgAssistantSettings["defaultLanguage"],
    primaryPhone: draft.primaryPhone.trim() || null,
    primaryEmail: draft.primaryEmail.trim() || null,
    primaryWhatsapp: draft.primaryWhatsapp.trim() || null,
    extraContacts: draft.extraContacts.some((contact) => contact.value.trim())
      ? draft.extraContacts
          .filter((contact) => contact.value.trim())
          .map((contact) => ({
            kind: contact.kind,
            value: contact.value.trim(),
            label: contact.label.trim() || null,
          }))
      : null,
    // Off is the default, so it's stored as "inherit".
    contactSource: draft.onlyConfiguredContacts ? "configured_only" : null,
    persona: draft.persona.trim() || null,
    messages: draft.messages,
  };
}

export function OrgAssistantSettingsForm({
  orgId,
  initialSettings,
  initialUpdatedAt,
  platform,
  canManage,
  section = "all",
}: {
  /** Which part of the settings this page shows; saves keep the rest unchanged. */
  section?: "all" | "behaviour" | "contact";
  orgId: string;
  initialSettings: OrgAssistantSettings;
  /** The row version this page loaded (null with no row); saves send it back. */
  initialUpdatedAt: string | null;
  platform: PlatformAssistantSettings;
  canManage: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [draft, setDraft] = useState(() => toDraft(initialSettings));
  const [savedVersion, setSavedVersion] = useState(initialUpdatedAt);
  const disabled = pending || !canManage;
  const sitewideMessages = resolveReplyMessages(platform.messages);
  const sitewidePersona = platform.persona ?? DEFAULT_PERSONA;

  function update(patch: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...patch }));
  }

  function save(settings: OrgAssistantSettings, message: string) {
    startTransition(async () => {
      const result = await updateOrgAssistantSettingsAction(orgId, settings, savedVersion);
      if (result.success) {
        setDraft(toDraft(result.data.settings));
        setSavedVersion(result.data.updatedAt);
        toast.success(message);
      } else {
        toast.error(result.error);
      }
    });
  }

  function updateExtraContact(index: number, patch: Partial<ExtraContactDraft>) {
    update({
      extraContacts: draft.extraContacts.map((contact, i) =>
        i === index ? { ...contact, ...patch } : contact
      ),
    });
  }

  function toggleLanguage(language: Language, checked: boolean) {
    const next = checked
      ? CHAT_LANGUAGES.filter((item) => item === language || draft.allowedLanguages.includes(item))
      : draft.allowedLanguages.filter((item) => item !== language);
    if (next.length === 0) return;
    update({
      allowedLanguages: next,
      defaultLanguage: next.includes(draft.defaultLanguage as Language) ? draft.defaultLanguage : "",
    });
  }

  // Behaviour shows it in the second column, beside the long Business card.
  const replyWordingCard = (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="text-sm">Reply wording</CardTitle>
        <CardDescription>
          Fixed messages, such as the reply when the assistant can&apos;t
          answer, or to &ldquo;hi&rdquo; and &ldquo;thanks&rdquo;. Leave a
          field blank to use the sitewide text shown.
          <span className="mt-1 block">
            Affects: replies sent without searching your knowledge.
          </span>
        </CardDescription>
      </CardHeader>
      <Separator />
      <CardContent className="pt-4">
        <ReplyWordingEditor
          value={draft.messages}
          inherited={sitewideMessages}
          disabled={disabled}
          onChange={(messages) => update({ messages })}
        />
      </CardContent>
    </Card>
  );

  return (
    <form
      className={section === "contact" ? "space-y-6" : "grid gap-6 lg:grid-cols-2"}
      onSubmit={(event) => {
        event.preventDefault();
        save(fromDraft(draft), "Assistant settings saved");
      }}
    >
      {section !== "contact" && (
      <div className="space-y-6">
        <Card size="sm">
          <CardHeader>
            <CardTitle className="text-sm">Business</CardTitle>
            <CardDescription>
              Context and guidance for your assistant. Answers still come only
              from your knowledge base.
              <span className="mt-1 block">Affects: every answer the assistant writes.</span>
            </CardDescription>
          </CardHeader>
          <Separator />
          <CardContent className="space-y-5 pt-4">
            <div className="space-y-2">
              <Label htmlFor="persona">Persona</Label>
              <Textarea
                id="persona"
                rows={3}
                maxLength={PERSONA_MAX_LENGTH}
                value={draft.persona}
                disabled={disabled}
                onChange={(event) => update({ persona: event.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                Who the assistant is, in one line. Leave blank to use the sitewide
                persona:
              </p>
              <p className="rounded-md bg-muted px-2.5 py-1.5 text-xs text-muted-foreground">
                {sitewidePersona}
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="business-description">About your business</Label>
              <Textarea
                id="business-description"
                rows={3}
                maxLength={500}
                value={draft.businessDescription}
                disabled={disabled}
                onChange={(event) => update({ businessDescription: event.target.value })}
                placeholder="e.g. A furniture store with showrooms in Pune and Mumbai."
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="assistant-instructions">Instructions for the assistant</Label>
              <Textarea
                id="assistant-instructions"
                rows={5}
                maxLength={1000}
                value={draft.assistantInstructions}
                disabled={disabled}
                onChange={(event) => update({ assistantInstructions: event.target.value })}
                placeholder="e.g. Mention the nearest showroom when visitors ask about visiting."
              />
              <p className="text-xs text-muted-foreground">
                Can&apos;t override grounding: the assistant won&apos;t invent
                facts, prices or links that aren&apos;t in your knowledge.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="reply-length">Reply length</Label>
              <select
                id="reply-length"
                className={SELECT_CLASS}
                value={draft.replyLength}
                disabled={disabled}
                onChange={(event) => update({ replyLength: event.target.value })}
              >
                <option value="">Sitewide default (short)</option>
                <option value="short">
                  Short: up to {platform.shortMaxSentences} sentences, about {platform.shortMaxWords} words
                </option>
                <option value="detailed">
                  Detailed: up to {platform.detailedMaxSentences} sentences, about {platform.detailedMaxWords} words
                </option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="product-terms">Product and brand names</Label>
              <Input
                id="product-terms"
                value={draft.productTerms}
                disabled={disabled}
                onChange={(event) => update({ productTerms: event.target.value })}
                placeholder="e.g. Your product or brand names"
              />
              <p className="text-xs text-muted-foreground">
                Comma separated. These names are ignored when working out the
                reply language, so a product name that happens to be a Hindi
                word doesn&apos;t switch an English chat to Hinglish.
              </p>
            </div>
          </CardContent>
        </Card>

        {section === "all" && replyWordingCard}
      </div>
      )}

      <div className="space-y-6">
        {section !== "behaviour" && (
        <Card size="sm">
          <CardHeader>
            <CardTitle className="text-sm">Contact details</CardTitle>
            <CardDescription>
              When the assistant asks visitors for their details, and the
              contacts it gives when it can&apos;t answer.
              <span className="mt-1 block">
                Affects: contact asks after answers, the contact named in
                &ldquo;can&apos;t answer&rdquo; replies, and the &ldquo;reach us
                directly&rdquo; list under them.
              </span>
            </CardDescription>
          </CardHeader>
          <Separator />
          <CardContent className="space-y-5 pt-4">
            <div className="space-y-2">
              <Label htmlFor="contact-policy">Ask for contact details</Label>
              <select
                id="contact-policy"
                className={SELECT_CLASS}
                value={draft.contactAskPolicy}
                disabled={disabled}
                onChange={(event) => update({ contactAskPolicy: event.target.value })}
              >
                <option value="">Sitewide default (on buying intent)</option>
                <option value="buying_intent">On buying intent (price, booking, test drive…)</option>
                <option value="after_turns">After a number of replies</option>
                <option value="never">Never</option>
              </select>
              <p className="text-xs text-muted-foreground">
                Asked at most once per chat, never in the first reply, and never
                after a visitor declines.
              </p>
            </div>
            {draft.contactAskPolicy === "after_turns" ? (
              <div className="space-y-2">
                <Label htmlFor="contact-after">Ask after this many replies</Label>
                <Input
                  id="contact-after"
                  type="number"
                  min={1}
                  max={10}
                  value={draft.contactAskAfterTurns}
                  disabled={disabled}
                  onChange={(event) => update({ contactAskAfterTurns: event.target.value })}
                />
              </div>
            ) : null}
            {draft.contactAskPolicy !== "never" ? (
              <div className="space-y-2">
                <Label htmlFor="intent-keywords">Extra buying-intent words</Label>
                <Input
                  id="intent-keywords"
                  value={draft.extraIntentKeywords}
                  disabled={disabled}
                  onChange={(event) => update({ extraIntentKeywords: event.target.value })}
                  placeholder="e.g. exchange, bulk order"
                />
                <p className="text-xs text-muted-foreground">
                  Comma separated, added to the built-in list.
                </p>
              </div>
            ) : null}
            <div className="space-y-2">
              <Label htmlFor="contact-order">Details to ask for</Label>
              <select
                id="contact-order"
                className={SELECT_CLASS}
                value={draft.contactOrder}
                disabled={disabled}
                onChange={(event) => update({ contactOrder: event.target.value })}
              >
                <option value="">Sitewide default (phone, then email)</option>
                {Object.entries(CONTACT_ORDERS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="primary-phone">Main phone</Label>
                <Input
                  id="primary-phone"
                  type="tel"
                  value={draft.primaryPhone}
                  disabled={disabled}
                  onChange={(event) => update({ primaryPhone: event.target.value })}
                  placeholder="+91 98765 43210"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="primary-email">Main email</Label>
                <Input
                  id="primary-email"
                  type="email"
                  value={draft.primaryEmail}
                  disabled={disabled}
                  onChange={(event) => update({ primaryEmail: event.target.value })}
                  placeholder="enquiry@example.com"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="primary-whatsapp">WhatsApp number</Label>
              <Input
                id="primary-whatsapp"
                type="tel"
                value={draft.primaryWhatsapp}
                disabled={disabled}
                onChange={(event) => update({ primaryWhatsapp: event.target.value })}
                placeholder="+91 98765 43210"
              />
              <p className="text-xs text-muted-foreground">
                Listed as a &ldquo;WhatsApp&rdquo; link that opens a chat.
              </p>
            </div>
            <fieldset className="space-y-2" disabled={disabled}>
              <legend className="text-sm font-medium">More contacts</legend>
              {draft.extraContacts.map((contact, index) => (
                <div key={index} className="grid grid-cols-[7rem_1fr_1fr_auto] gap-2">
                  <select
                    aria-label={`Contact ${index + 1} type`}
                    className={SELECT_CLASS}
                    value={contact.kind}
                    onChange={(event) =>
                      updateExtraContact(index, {
                        kind: event.target.value as ExtraContact["kind"],
                      })
                    }
                  >
                    {Object.entries(EXTRA_CONTACT_KIND_LABELS).map(([kind, label]) => (
                      <option key={kind} value={kind}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <Input
                    aria-label={`Contact ${index + 1} number or email`}
                    value={contact.value}
                    onChange={(event) => updateExtraContact(index, { value: event.target.value })}
                    placeholder={contact.kind === "email" ? "sales@example.com" : "+91 98765 43210"}
                  />
                  <Input
                    aria-label={`Contact ${index + 1} label`}
                    value={contact.label}
                    maxLength={40}
                    onChange={(event) => updateExtraContact(index, { label: event.target.value })}
                    placeholder="Label, e.g. Pune showroom"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Remove contact ${index + 1}`}
                    onClick={() =>
                      update({
                        extraContacts: draft.extraContacts.filter((_, i) => i !== index),
                      })
                    }
                  >
                    Remove
                  </Button>
                </div>
              ))}
              {draft.extraContacts.length < EXTRA_CONTACTS_MAX ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    update({
                      extraContacts: [
                        ...draft.extraContacts,
                        { kind: "phone", value: "", label: "" },
                      ],
                    })
                  }
                >
                  Add a contact
                </Button>
              ) : null}
            </fieldset>
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-primary"
                checked={draft.onlyConfiguredContacts}
                disabled={disabled}
                onChange={(event) => update({ onlyConfiguredContacts: event.target.checked })}
              />
              <span>
                Only show the contacts entered here
                <span className="block text-xs text-muted-foreground">
                  Otherwise phone numbers and emails found in your knowledge
                  base are added after these.
                </span>
              </span>
            </label>
            <p className="text-xs text-muted-foreground">
              The contacts above are always listed first. With none entered,
              the assistant uses the ones found in your knowledge base.
            </p>
          </CardContent>
        </Card>

        )}

        {section === "behaviour" && replyWordingCard}

        {section !== "contact" && (
        <Card size="sm">
          <CardHeader>
            <CardTitle className="text-sm">Languages</CardTitle>
            <CardDescription>
              The assistant replies in the language the visitor writes in, if
              it&apos;s allowed here.
              <span className="mt-1 block">Affects: the language of every reply.</span>
            </CardDescription>
          </CardHeader>
          <Separator />
          <CardContent className="space-y-5 pt-4">
            <fieldset className="space-y-2" disabled={disabled}>
              <legend className="text-sm font-medium">Allowed languages</legend>
              <div className="flex flex-wrap gap-4">
                {CHAT_LANGUAGES.map((language) => (
                  <label key={language} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      checked={draft.allowedLanguages.includes(language)}
                      onChange={(event) => toggleLanguage(language, event.target.checked)}
                    />
                    {LANGUAGE_LABELS[language]}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="space-y-2">
              <Label htmlFor="default-language">Fallback language</Label>
              <select
                id="default-language"
                className={SELECT_CLASS}
                value={draft.defaultLanguage}
                disabled={disabled}
                onChange={(event) => update({ defaultLanguage: event.target.value })}
              >
                <option value="">Sitewide default (English)</option>
                {draft.allowedLanguages.map((language) => (
                  <option key={language} value={language}>
                    {LANGUAGE_LABELS[language]}
                  </option>
                ))}
              </select>
              <p className="text-xs text-muted-foreground">
                Used when a message doesn&apos;t show its language, or is in
                one you haven&apos;t allowed.
              </p>
            </div>
          </CardContent>
        </Card>
        )}

        {canManage ? (
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" disabled={pending}>
              Save
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={pending}
              onClick={() => {
                if (window.confirm("Clear every setting and use the sitewide defaults?")) {
                  save(EMPTY_ORG_ASSISTANT_SETTINGS, "Using sitewide defaults");
                }
              }}
            >
              Use sitewide defaults
            </Button>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            Only owners and admins can change these settings.
          </p>
        )}
      </div>
    </form>
  );
}
