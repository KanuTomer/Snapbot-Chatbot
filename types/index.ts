import type { Database } from "./database";

type PublicEnums = Database["public"]["Enums"];

export type FaqGenerationStatus = PublicEnums["faq_generation_status"];
export type FaqSetStatus = PublicEnums["faq_set_status"];
export type ImportJobStatus = PublicEnums["import_job_status"];
/** Org access derived from the staff list: staff admins are "owner", developers "admin". */
export type OrganizationRole = "owner" | "admin" | "member";
export type ApiProvider = PublicEnums["api_provider"];
export type PlatformRole = PublicEnums["platform_role"];

// These are CHECK-constrained text columns rather than Postgres enums, so the
// generated file correctly leaves them as strings. Keep the application-level
// unions beside the rest of the public types.
export type ImportFileType = "pdf" | "docx" | "txt";
export type ImportSourceType = "url" | "file";
export type LeadStatus =
  | "new"
  | "contacted"
  | "whatsapp_initiated"
  | "converted"
  | "lost";
export type NotificationChannel = "whatsapp" | "email" | "sms" | "telegram";
export type NotificationStatus = "sent" | "failed";
export type TelegramNotifyThreshold = "warm" | "hot" | "very_hot";

export type Profile = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  platform_role?: PlatformRole;
  created_at: string;
  updated_at: string;
};

export type Organization = {
  id: string;
  name: string;
  slug: string;
  widget_key?: string | null;
  /** Off: no history, retrieval logs, qualification, geo, lead fields or contact asks. */
  analytics_enabled?: boolean;
  created_at: string;
  updated_at: string;
};

export type OrganizationWithRole = Organization & {
  role: OrganizationRole;
};

export type ActionResult<T = void> =
  | { success: true; data: T; warning?: string }
  | { success: false; error: string; code?: string };

export type ImportJob = {
  id: string;
  organization_id: string;
  user_id: string;
  source_url: string;
  status: ImportJobStatus;
  page_count: number;
  error_message: string | null;
  firecrawl_job_id: string | null;
  source_type: ImportSourceType;
  file_path: string | null;
  file_type: ImportFileType | null;
  source_key: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
};

export type ImportedPage = {
  id: string;
  import_job_id: string;
  title: string | null;
  url: string;
  markdown_content: string | null;
  source_key: string | null;
  created_at: string;
};

export type ImportJobWithPages = ImportJob & {
  pages: ImportedPage[];
};

export type KnowledgePage = ImportedPage & {
  source_url: string;
  organization_id: string;
  organization_name: string;
};

export type KnowledgeStats = {
  totalPages: number;
  totalSources: number;
  organizationCount: number;
};

export type FaqSet = {
  id: string;
  organization_id: string;
  user_id: string;
  import_job_id: string | null;
  title: string;
  status: FaqSetStatus;
  generation_status: FaqGenerationStatus;
  error_message: string | null;
  faq_count: number;
  created_at: string;
  updated_at: string;
  published_at: string | null;
};

export type Faq = {
  id: string;
  faq_set_id: string;
  organization_id: string;
  question: string;
  answer: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type FaqSetWithFaqs = FaqSet & {
  faqs: Faq[];
};

export type DocumentChunk = {
  id: string;
  organization_id: string;
  imported_page_id: string;
  import_job_id: string;
  chunk_index: number;
  content: string;
  token_count: number | null;
  page_title: string | null;
  page_url: string;
  created_at: string;
};

export type RetrievalResult = {
  id: string;
  content: string;
  chunkIndex: number;
  pageTitle: string | null;
  pageUrl: string;
  importedPageId: string;
  importJobId: string;
  similarity: number;
};

export type RagStats = {
  totalChunks: number;
  indexedPages: number;
  lastIndexedAt?: string | null;
};

export type ChatLanguage = "en" | "hi" | "hinglish";

export type ChatCitation = {
  index: number;
  pageTitle: string | null;
  pageUrl: string;
  chunkId: string;
  similarity: number;
};

export type PublicChatCitation = {
  index: number;
  pageTitle: string;
  pageUrl: string;
};

export type ChatTimingDetails = {
  prepare?: number;
  state?: number;
  cache?: number;
  cacheStatus?: "hit" | "miss" | "skip";
  embedding?: number;
  search?: number;
  geminiFirstToken?: number;
  geminiFull?: number;
  composition?: number;
  settlement?: number;
  total?: number;
};

export type ChatContactInfo = {
  emails: string[];
  phones: string[];
  tollFree: string[];
  /** Configured WhatsApp numbers, shown as wa.me links. */
  whatsapp?: string[];
  /** Labels for configured entries, keyed by the number or email as listed. */
  labels?: Record<string, string>;
};

export type ChatResponseKind = "answer" | "no_answer" | "service_unavailable";

export type ChatResponse = {
  answer: string;
  citations: ChatCitation[];
  available: boolean;
  language: ChatLanguage;
  kind: ChatResponseKind;
  contact?: ChatContactInfo;
  /**
   * Whether clients show the "reach us directly" list. The server decides, so
   * clients don't guess from the reply's wording.
   */
  showContactBlock?: boolean;
};

export type WidgetThemeId =
  | "light"
  | "dark"
  | "ocean_blue"
  | "emerald"
  | "purple"
  | "sunset_orange"
  | "custom";

export type WidgetIconPreset =
  | "chat_bubble"
  | "robot"
  | "support_agent"
  | "message_square"
  | "sparkles_ai";

export type ChatModelId =
  | "gemini-3.1-flash-lite"
  | "gemini-3.5-flash-lite"
  | "gemini-3.6-flash"
  | "gemini-2.5-flash"
  | "gemini-2.5-flash-lite";

export type WidgetThemeColors = {
  header: string;
  userBubble: string;
  button: string;
  accent: string;
  panelBg: string;
  botBubble: string;
  text: string;
  border: string;
  messagesBg: string;
};

export type WidgetBranding = {
  showPoweredBy: boolean;
  poweredByText: string | null;
  poweredByUrl: string | null;
};

export type WidgetSettings = {
  organizationId: string;
  title: string;
  theme: WidgetThemeId;
  iconPreset: WidgetIconPreset;
  iconUrl: string | null;
  /** Null: the project follows the platform default model (Admin → AI and keys). */
  chatModel: ChatModelId | null;
  welcomeMessage: string | null;
  launcherHint: string | null;
  showPoweredBy: boolean;
  poweredByText: string | null;
  poweredByUrl: string | null;
  customColors: WidgetThemeColors | null;
  /** fixed: always the theme. auto: darkColors on dark sites. */
  colorMode: WidgetColorMode;
  darkColors: WidgetThemeColors | null;
  approvedOrigins: string[];
  openAnimation: WidgetOpenAnimation;
  createdAt: string;
  updatedAt: string;
};

export type WidgetColorMode = "fixed" | "auto";

/** How the widget panel opens and closes; see WIDGET_OPEN_ANIMATIONS. */
export type WidgetOpenAnimation = "reveal" | "pop" | "slide" | "fade" | "none";

export type WidgetSuggestedFaq = {
  question: string;
  answer: string;
};

export type WidgetIconConfig =
  | { type: "preset"; preset: WidgetIconPreset }
  | { type: "custom"; url: string };

export type WidgetPublicConfig = {
  title: string;
  theme: WidgetThemeId;
  colors: WidgetThemeColors;
  colorMode: WidgetColorMode;
  /** Used on dark sites when colorMode is auto. */
  darkColors: WidgetThemeColors | null;
  icon: WidgetIconConfig;
  welcomeMessage: string;
  launcherHint?: string | null;
  suggestedFaqs: WidgetSuggestedFaq[];
  branding?: WidgetBranding;
  animation: WidgetOpenAnimation;
};

export type ChatStreamEvent =
  | { type: "delta"; data: { text: string } }
  | {
      type: "done";
      data: {
        citations: PublicChatCitation[];
        kind: ChatResponseKind;
        language: ChatLanguage;
        available: boolean;
        contact?: ChatContactInfo;
        timing?: ChatTimingDetails;
      };
    }
  | { type: "error"; data: { message: string; requestId: string } };

