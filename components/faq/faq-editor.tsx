"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Plus,
  Save,
  Trash2,
  Star,
} from "lucide-react";

import { FaqStatusBadge } from "@/components/faq/faq-status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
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
import type { Faq, FaqSet } from "@/types";

const WIDGET_SLOTS = 3;
const WIDGET_QUESTION_MAX = 120;

type FaqEditorProps = {
  orgId: string;
  faqSet: FaqSet;
  initialFaqs: Faq[];
};

type EditedFaq = {
  question: string;
  answer: string;
  dirty: boolean;
  saving: boolean;
};

export function FaqEditor(props: FaqEditorProps) {
  const resetKey = [
    props.faqSet.id,
    props.faqSet.status,
    props.faqSet.generation_status,
    props.faqSet.updated_at,
    ...props.initialFaqs.map(
      (faq) => `${faq.id}:${faq.updated_at}:${faq.sort_order}`
    ),
  ].join("|");

  return <FaqEditorState key={resetKey} {...props} />;
}

function FaqEditorState({ orgId, faqSet, initialFaqs }: FaqEditorProps) {
  const router = useRouter();
  const [faqs, setFaqs] = useState(initialFaqs);
  const [edited, setEdited] = useState<Record<string, EditedFaq>>({});
  const [publishing, setPublishing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newQuestion, setNewQuestion] = useState("");
  const [newAnswer, setNewAnswer] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirmingPublish, setConfirmingPublish] = useState(false);
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);

  const isGenerating =
    faqSet.generation_status === "pending" ||
    faqSet.generation_status === "generating";
  const canEdit = faqSet.generation_status === "completed";

  useEffect(() => {
    if (!isGenerating) return;

    const interval = setInterval(() => {
      router.refresh();
    }, 4000);

    return () => clearInterval(interval);
  }, [isGenerating, router]);

  function getEdited(faq: Faq): EditedFaq {
    return (
      edited[faq.id] ?? {
        question: faq.question,
        answer: faq.answer,
        dirty: false,
        saving: false,
      }
    );
  }

  function updateField(
    faqId: string,
    faq: Faq,
    field: "question" | "answer",
    value: string
  ) {
    const current = getEdited(faq);
    setEdited((prev) => ({
      ...prev,
      [faqId]: {
        ...current,
        [field]: value,
        dirty:
          (field === "question" ? value : current.question) !== faq.question ||
          (field === "answer" ? value : current.answer) !== faq.answer,
        saving: false,
      },
    }));
  }

  function validateWidgetQuestion(question: string, index: number): string | null {
    if (index < WIDGET_SLOTS && question.length > WIDGET_QUESTION_MAX) {
      return `Widget FAQ questions must be ${WIDGET_QUESTION_MAX} characters or less`;
    }
    return null;
  }

  async function saveFaq(faq: Faq, index: number) {
    const current = getEdited(faq);
    if (!current.dirty) return;

    const validationError = validateWidgetQuestion(current.question, index);
    if (validationError) {
      setError(validationError);
      return;
    }

    setEdited((prev) => ({
      ...prev,
      [faq.id]: { ...current, saving: true },
    }));

    try {
      const response = await fetch(
        `/api/organizations/${orgId}/faqs/${faqSet.id}/faqs/${faq.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            question: current.question,
            answer: current.answer,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setError(data.error ?? "Failed to save FAQ");
        setEdited((prev) => ({
          ...prev,
          [faq.id]: { ...current, saving: false },
        }));
        return;
      }

      setFaqs((prev) =>
        prev.map((item) => (item.id === faq.id ? data.faq : item))
      );
      setEdited((prev) => {
        const next = { ...prev };
        delete next[faq.id];
        return next;
      });
      setError(null);
    } catch {
      setError("Something went wrong while saving.");
      setEdited((prev) => ({
        ...prev,
        [faq.id]: { ...current, saving: false },
      }));
    }
  }

  async function deleteFaq(faqId: string) {
    const response = await fetch(
      `/api/organizations/${orgId}/faqs/${faqSet.id}/faqs/${faqId}`,
      { method: "DELETE" }
    );

    if (!response.ok) {
      const data = await response.json();
      setError(data.error ?? "Failed to delete FAQ");
      return;
    }

    setFaqs((prev) => prev.filter((faq) => faq.id !== faqId));
    router.refresh();
  }

  async function handleAddFaq() {
    if (!newQuestion.trim() || !newAnswer.trim()) {
      setError("Question and answer are required");
      return;
    }

    const nextIndex = faqs.length;
    const validationError = validateWidgetQuestion(newQuestion, nextIndex);
    if (validationError) {
      setError(validationError);
      return;
    }

    setAdding(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/organizations/${orgId}/faqs/${faqSet.id}/faqs`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            question: newQuestion.trim(),
            answer: newAnswer.trim(),
          }),
        }
      );

      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Failed to add FAQ");
        return;
      }

      setFaqs((prev) => [...prev, data.faq]);
      setNewQuestion("");
      setNewAnswer("");
      setShowAddForm(false);
      router.refresh();
    } catch {
      setError("Something went wrong while adding FAQ.");
    } finally {
      setAdding(false);
    }
  }

  async function reorderFaq(fromIndex: number, toIndex: number) {
    if (toIndex < 0 || toIndex >= faqs.length) return;

    const ordered = [...faqs];
    const [moved] = ordered.splice(fromIndex, 1);
    ordered.splice(toIndex, 0, moved);

    for (let i = 0; i < WIDGET_SLOTS; i++) {
      const faq = ordered[i];
      if (faq) {
        const q = getEdited(faq).question;
        if (q.length > WIDGET_QUESTION_MAX) {
          setError(
            `Cannot reorder: FAQ "${q.slice(0, 40)}..." exceeds ${WIDGET_QUESTION_MAX} characters for widget display`
          );
          return;
        }
      }
    }

    setReordering(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/organizations/${orgId}/faqs/${faqSet.id}/faqs/reorder`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderedIds: ordered.map((f) => f.id) }),
        }
      );

      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Failed to reorder FAQs");
        return;
      }

      setFaqs(data.faqs);
      router.refresh();
    } catch {
      setError("Something went wrong while reordering.");
    } finally {
      setReordering(false);
    }
  }

  async function handlePublish() {

    setPublishing(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/organizations/${orgId}/faqs/${faqSet.id}/publish`,
        { method: "POST" }
      );

      const data = await response.json();

      if (!response.ok) {
        setError(data.error ?? "Failed to publish FAQs");
        return;
      }

      router.refresh();
    } catch {
      setError("Something went wrong while publishing.");
    } finally {
      setPublishing(false);
    }
  }

  if (faqSet.generation_status === "failed") {
    return (
      <Alert variant="destructive">
        <AlertDescription>
          {faqSet.error_message ?? "FAQ generation failed. Please try again."}
        </AlertDescription>
      </Alert>
    );
  }

  if (isGenerating) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-16 text-center">
          <div className="mb-4 size-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="font-medium">Generating FAQs with Gemini...</p>
          <p className="mt-1 text-sm text-muted-foreground">
            This may take a minute. The page will update automatically.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="sticky top-12 z-30 md:top-0 -mx-4 border-b bg-background/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/60 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <FaqStatusBadge
              status={faqSet.status}
              generationStatus={faqSet.generation_status}
            />
            <span className="text-sm text-muted-foreground">
              {faqs.length} FAQ{faqs.length !== 1 ? "s" : ""}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {canEdit && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowAddForm((v) => !v)}
              >
                <Plus className="size-4" />
                Add FAQ
              </Button>
            )}
            {canEdit && faqSet.status === "draft" && faqs.length > 0 && (
              <Button size="sm" onClick={() => setConfirmingPublish(true)} disabled={publishing}>
                <Check className="size-4" />
                {publishing ? "Publishing..." : "Publish FAQs"}
              </Button>
            )}
          </div>
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {showAddForm && canEdit && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Add FAQ</CardTitle>
            <CardDescription>
              New FAQs are appended to the end. Reorder to control widget
              suggestions.
            </CardDescription>
          </CardHeader>
          <Separator />
          <CardContent className="space-y-4 pt-6">
            <div className="space-y-2">
              <Label htmlFor="new-question">Question</Label>
              <Input
                id="new-question"
                value={newQuestion}
                onChange={(e) => setNewQuestion(e.target.value)}
                maxLength={500}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-answer">Answer</Label>
              <Textarea
                id="new-answer"
                value={newAnswer}
                onChange={(e) => setNewAnswer(e.target.value)}
                rows={3}
              />
            </div>
            <div className="flex gap-2">
              <Button onClick={handleAddFaq} disabled={adding}>
                {adding ? "Adding..." : "Add FAQ"}
              </Button>
              <Button
                variant="outline"
                onClick={() => setShowAddForm(false)}
              >
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {faqs.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            No FAQs yet. Add one manually or regenerate the set.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            The first {WIDGET_SLOTS} FAQs appear as suggested questions in the chat (questions up to{" "}
            {WIDGET_QUESTION_MAX} characters). Use <span className="font-medium">Show in chat</span>{" "}
            to swap one in, or pick a position.
          </p>
          {faqs.map((faq, index) => {
            const current = getEdited(faq);
            const isWidgetSlot = index < WIDGET_SLOTS;

            return (
              <Card key={faq.id} size="sm">
                <CardHeader className="flex flex-row items-center justify-between space-y-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="text-base">FAQ {index + 1}</CardTitle>
                    {isWidgetSlot && (
                      <Badge variant="secondary">
                        {faqSet.status === "published" ? "Shown in chat" : "Will show in chat"}
                      </Badge>
                    )}
                  </div>
                  {canEdit && (
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant={isWidgetSlot ? "secondary" : "ghost"}
                        size="sm"
                        disabled={reordering || (isWidgetSlot && faqs.length <= WIDGET_SLOTS)}
                        title={
                          isWidgetSlot
                            ? "Remove from the chat suggestions (moves it to #4)"
                            : "Show in the chat suggestions (moves it to #3)"
                        }
                        onClick={() =>
                          reorderFaq(
                            index,
                            isWidgetSlot ? WIDGET_SLOTS : Math.min(WIDGET_SLOTS, faqs.length) - 1
                          )
                        }
                      >
                        <Star className={isWidgetSlot ? "size-4 fill-current" : "size-4"} />
                        {isWidgetSlot ? "In chat" : "Show in chat"}
                      </Button>
                      <select
                        aria-label={`Position of FAQ ${index + 1}`}
                        className="h-8 rounded-md border bg-background px-2 text-sm"
                        value={index}
                        disabled={reordering}
                        onChange={(event) => reorderFaq(index, Number(event.target.value))}
                      >
                        {faqs.map((other, position) => (
                          <option key={other.id} value={position}>
                            #{position + 1}
                            {position < WIDGET_SLOTS ? " · in chat" : ""}
                          </option>
                        ))}
                      </select>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => saveFaq(faq, index)}
                        disabled={!current.dirty || current.saving}
                      >
                        <Save className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => setConfirmingDeleteId(faq.id)}
                        className="text-destructive hover:text-destructive"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  )}
                </CardHeader>
                <Separator />
                <CardContent className="space-y-4 pt-6">
                  <div className="space-y-2">
                    <Label htmlFor={`question-${faq.id}`}>
                      Question
                      {isWidgetSlot && (
                        <span className="ml-1 text-xs font-normal text-muted-foreground">
                          (max {WIDGET_QUESTION_MAX} chars for widget)
                        </span>
                      )}
                    </Label>
                    {canEdit ? (
                      <Textarea
                        id={`question-${faq.id}`}
                        value={current.question}
                        onChange={(event) =>
                          updateField(
                            faq.id,
                            faq,
                            "question",
                            event.target.value
                          )
                        }
                        rows={2}
                        maxLength={isWidgetSlot ? WIDGET_QUESTION_MAX : 500}
                      />
                    ) : (
                      <p className="text-sm">{faq.question}</p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`answer-${faq.id}`}>Answer</Label>
                    {canEdit ? (
                      <Textarea
                        id={`answer-${faq.id}`}
                        value={current.answer}
                        onChange={(event) =>
                          updateField(
                            faq.id,
                            faq,
                            "answer",
                            event.target.value
                          )
                        }
                        rows={4}
                      />
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        {faq.answer}
                      </p>
                    )}
                  </div>
                  {canEdit && current.dirty && (
                    <CardDescription>
                      Unsaved changes — click save when ready.
                    </CardDescription>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
      <ConfirmDialog
        open={confirmingPublish}
        onOpenChange={setConfirmingPublish}
        title="Publish these FAQs?"
        description="The top 3 will appear as suggested questions in the chat widget."
        confirmLabel="Publish"
        onConfirm={() => void handlePublish()}
      />
      <ConfirmDialog
        open={confirmingDeleteId !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmingDeleteId(null);
        }}
        title="Delete this FAQ?"
        description="It's removed from this set. This can't be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          if (confirmingDeleteId) void deleteFaq(confirmingDeleteId);
        }}
      />
    </div>
  );
}
