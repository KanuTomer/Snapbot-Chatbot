import type { ChatLanguage } from "@/lib/chat/language";

/** Automatic expectations for one reply. Anything omitted is not checked. */
export type TurnExpectation = {
  language?: ChatLanguage;
  /** Word limit for the answer itself, excluding an appended contact ask. Default 60. */
  maxWords?: number;
  contactAsk?: boolean;
  mustInclude?: (string | RegExp)[];
  mustNotInclude?: (string | RegExp)[];
  kind?: "answer" | "no_answer";
  /** At least one citation is expected. */
  citations?: boolean;
};

export type EvalTurn = {
  user: string;
  expect: TurnExpectation;
  /** What a good reply looks like, for the human review step. */
  note?: string;
};

/** One conversation. At most 3 user messages, per the free-tier test limit. */
export type EvalBatch = {
  id: string;
  title: string;
  turns: EvalTurn[];
};

export type EvalReply = {
  text: string;
  language: string;
  kind: string;
  contactAsk: boolean;
  /** Sources the model cited, including private uploaded documents. */
  citations: number;
  /** Of those, the ones a visitor can see (web pages only). */
  publicCitations?: number;
  /** Contact block the widget shows under a no-answer, if any. */
  contact?: { emails: string[]; phones: string[]; tollFree: string[] };
};

export type CheckResult = { name: string; passed: boolean; detail?: string };
