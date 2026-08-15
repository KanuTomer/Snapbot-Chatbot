/**
 * Public conversation orchestrator entry.
 * Handlers continue to call answerQuestion(); that delegates here when enabled.
 */
export {
  answerQuestion,
  orchestrateAnswer,
  answerQuestionLegacy,
  type AnswerOptions,
} from "@/lib/chat/answer";
