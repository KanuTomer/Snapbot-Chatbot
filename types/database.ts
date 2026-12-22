export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      ai_model_prices: {
        Row: {
          input_usd_per_million: number
          model: string
          output_usd_per_million: number
          source: string | null
          updated_at: string
        }
        Insert: {
          input_usd_per_million: number
          model: string
          output_usd_per_million?: number
          source?: string | null
          updated_at?: string
        }
        Update: {
          input_usd_per_million?: number
          model?: string
          output_usd_per_million?: number
          source?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      ai_usage_events: {
        Row: {
          cost_usd: number | null
          created_at: string
          id: number
          input_tokens: number
          kind: string
          model: string
          organization_id: string
          output_tokens: number
          source: string
          thinking_tokens: number
          tokens_estimated: boolean
        }
        Insert: {
          source?: string
          cost_usd?: number | null
          created_at?: string
          id?: never
          input_tokens?: number
          kind: string
          model: string
          organization_id: string
          output_tokens?: number
          thinking_tokens?: number
          tokens_estimated?: boolean
        }
        Update: {
          cost_usd?: number | null
          created_at?: string
          id?: never
          input_tokens?: number
          kind?: string
          model?: string
          organization_id?: string
          output_tokens?: number
          thinking_tokens?: number
          tokens_estimated?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "ai_usage_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_daily_rollups: {
        Row: {
          created_at: string
          date: string
          metrics: Json
          organization_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          date: string
          metrics?: Json
          organization_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          date?: string
          metrics?: Json
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "analytics_daily_rollups_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      api_rate_limit_buckets: {
        Row: {
          bucket_key: string
          request_count: number
          window_start: string
        }
        Insert: {
          bucket_key: string
          request_count?: number
          window_start: string
        }
        Update: {
          bucket_key?: string
          request_count?: number
          window_start?: string
        }
        Relationships: []
      }
      chat_answer_cache: {
        Row: {
          answer: string
          citations: Json
          created_at: string
          expires_at: string
          fingerprint: string
          id: string
          organization_id: string
          question_hash: string
        }
        Insert: {
          answer: string
          citations?: Json
          created_at?: string
          expires_at: string
          fingerprint: string
          id?: string
          organization_id: string
          question_hash: string
        }
        Update: {
          answer?: string
          citations?: Json
          created_at?: string
          expires_at?: string
          fingerprint?: string
          id?: string
          organization_id?: string
          question_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_answer_cache_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_conversations: {
        Row: {
          created_at: string
          id: string
          last_message_at: string
          lead_score_snapshot: number | null
          message_count: number
          organization_id: string
          sentiment_snapshot: string | null
          session_id: string | null
          source: string
          started_at: string
          updated_at: string
          visitor_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          last_message_at?: string
          lead_score_snapshot?: number | null
          message_count?: number
          organization_id: string
          sentiment_snapshot?: string | null
          session_id?: string | null
          source?: string
          started_at?: string
          updated_at?: string
          visitor_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          last_message_at?: string
          lead_score_snapshot?: number | null
          message_count?: number
          organization_id?: string
          sentiment_snapshot?: string | null
          session_id?: string | null
          source?: string
          started_at?: string
          updated_at?: string
          visitor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_conversations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_conversations_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "widget_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_conversations_visitor_id_fkey"
            columns: ["visitor_id"]
            isOneToOne: false
            referencedRelation: "widget_visitors"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          intent: string | null
          language: string | null
          lead_score_snapshot: number | null
          message_type: string
          organization_id: string
          request_id: string | null
          response_kind: string | null
          retrieved_chunks: Json
          sentiment_snapshot: string | null
          session_id: string | null
          similarity: number | null
          visitor_id: string | null
        }
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          intent?: string | null
          language?: string | null
          lead_score_snapshot?: number | null
          message_type: string
          organization_id: string
          request_id?: string | null
          response_kind?: string | null
          retrieved_chunks?: Json
          sentiment_snapshot?: string | null
          session_id?: string | null
          similarity?: number | null
          visitor_id?: string | null
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          intent?: string | null
          language?: string | null
          lead_score_snapshot?: number | null
          message_type?: string
          organization_id?: string
          request_id?: string | null
          response_kind?: string | null
          retrieved_chunks?: Json
          sentiment_snapshot?: string | null
          session_id?: string | null
          similarity?: number | null
          visitor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "chat_request_reservations"
            referencedColumns: ["request_id"]
          },
          {
            foreignKeyName: "chat_messages_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "widget_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_visitor_id_fkey"
            columns: ["visitor_id"]
            isOneToOne: false
            referencedRelation: "widget_visitors"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_request_reservations: {
        Row: {
          completed_at: string | null
          created_at: string
          credit_cost: number
          dashboard_session_id: string | null
          expires_at: string
          message_cost: number
          organization_id: string
          period: string
          release_reason: string | null
          released_at: string | null
          request_id: string
          session_id: string | null
          status: string
          surface: string
          updated_at: string
          visitor_id: string | null
          widget_key_version: number | null
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          credit_cost?: number
          dashboard_session_id?: string | null
          expires_at: string
          message_cost?: number
          organization_id: string
          period: string
          release_reason?: string | null
          released_at?: string | null
          request_id: string
          session_id?: string | null
          status?: string
          surface: string
          updated_at?: string
          visitor_id?: string | null
          widget_key_version?: number | null
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          credit_cost?: number
          dashboard_session_id?: string | null
          expires_at?: string
          message_cost?: number
          organization_id?: string
          period?: string
          release_reason?: string | null
          released_at?: string | null
          request_id?: string
          session_id?: string | null
          status?: string
          surface?: string
          updated_at?: string
          visitor_id?: string | null
          widget_key_version?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_request_reservations_dashboard_session_id_fkey"
            columns: ["dashboard_session_id"]
            isOneToOne: false
            referencedRelation: "dashboard_chat_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_request_reservations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_request_reservations_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "widget_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_request_reservations_visitor_id_fkey"
            columns: ["visitor_id"]
            isOneToOne: false
            referencedRelation: "widget_visitors"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_request_results: {
        Row: {
          created_at: string
          organization_id: string
          postprocess_attempts: number
          postprocess_available_at: string
          postprocess_completed_at: string | null
          postprocess_dead_letter_reason: string | null
          postprocess_dead_lettered_at: string | null
          postprocess_defer_attempts: number
          postprocess_last_error_class: string | null
          postprocess_payload: Json
          postprocess_state: Json
          queue_message_id: number | null
          request_id: string
          result_payload: Json
          session_id: string | null
          updated_at: string
          visitor_id: string | null
        }
        Insert: {
          created_at?: string
          organization_id: string
          postprocess_attempts?: number
          postprocess_available_at?: string
          postprocess_completed_at?: string | null
          postprocess_dead_letter_reason?: string | null
          postprocess_dead_lettered_at?: string | null
          postprocess_defer_attempts?: number
          postprocess_last_error_class?: string | null
          postprocess_payload?: Json
          postprocess_state?: Json
          queue_message_id?: number | null
          request_id: string
          result_payload?: Json
          session_id?: string | null
          updated_at?: string
          visitor_id?: string | null
        }
        Update: {
          created_at?: string
          organization_id?: string
          postprocess_attempts?: number
          postprocess_available_at?: string
          postprocess_completed_at?: string | null
          postprocess_dead_letter_reason?: string | null
          postprocess_dead_lettered_at?: string | null
          postprocess_defer_attempts?: number
          postprocess_last_error_class?: string | null
          postprocess_payload?: Json
          postprocess_state?: Json
          queue_message_id?: number | null
          request_id?: string
          result_payload?: Json
          session_id?: string | null
          updated_at?: string
          visitor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_request_results_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_request_results_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "chat_request_reservations"
            referencedColumns: ["request_id"]
          },
          {
            foreignKeyName: "chat_request_results_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "widget_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_request_results_visitor_id_fkey"
            columns: ["visitor_id"]
            isOneToOne: false
            referencedRelation: "widget_visitors"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_session_memory: {
        Row: {
          created_at: string
          dashboard_session_id: string | null
          dashboard_user_id: string | null
          expires_at: string
          id: string
          organization_id: string
          turns: Json
          updated_at: string
          visitor_id: string | null
          widget_session_id: string | null
        }
        Insert: {
          created_at?: string
          dashboard_session_id?: string | null
          dashboard_user_id?: string | null
          expires_at?: string
          id?: string
          organization_id: string
          turns?: Json
          updated_at?: string
          visitor_id?: string | null
          widget_session_id?: string | null
        }
        Update: {
          created_at?: string
          dashboard_session_id?: string | null
          dashboard_user_id?: string | null
          expires_at?: string
          id?: string
          organization_id?: string
          turns?: Json
          updated_at?: string
          visitor_id?: string | null
          widget_session_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_session_memory_dashboard_session_id_fkey"
            columns: ["dashboard_session_id"]
            isOneToOne: false
            referencedRelation: "dashboard_chat_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_session_memory_dashboard_user_id_fkey"
            columns: ["dashboard_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_session_memory_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_session_memory_visitor_id_fkey"
            columns: ["visitor_id"]
            isOneToOne: false
            referencedRelation: "widget_visitors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_session_memory_widget_session_id_fkey"
            columns: ["widget_session_id"]
            isOneToOne: false
            referencedRelation: "widget_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      chunk_retrieval_logs: {
        Row: {
          chunk_id: string
          created_at: string
          id: string
          message_id: string | null
          organization_id: string
          page_id: string
          request_id: string | null
          similarity: number | null
          was_cited: boolean
        }
        Insert: {
          chunk_id: string
          created_at?: string
          id?: string
          message_id?: string | null
          organization_id: string
          page_id: string
          request_id?: string | null
          similarity?: number | null
          was_cited?: boolean
        }
        Update: {
          chunk_id?: string
          created_at?: string
          id?: string
          message_id?: string | null
          organization_id?: string
          page_id?: string
          request_id?: string | null
          similarity?: number | null
          was_cited?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "chunk_retrieval_logs_chunk_id_fkey"
            columns: ["chunk_id"]
            isOneToOne: false
            referencedRelation: "document_chunks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chunk_retrieval_logs_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chunk_retrieval_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chunk_retrieval_logs_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "imported_pages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chunk_retrieval_logs_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "chat_request_reservations"
            referencedColumns: ["request_id"]
          },
        ]
      }
      dashboard_chat_sessions: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          last_active_at: string
          organization_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          expires_at?: string
          id: string
          last_active_at?: string
          organization_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          last_active_at?: string
          organization_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dashboard_chat_sessions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dashboard_chat_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      document_chunks: {
        Row: {
          chunk_index: number
          content: string
          created_at: string
          embedding: string
          id: string
          import_job_id: string
          imported_page_id: string
          organization_id: string
          page_title: string | null
          page_url: string
          token_count: number | null
        }
        Insert: {
          chunk_index: number
          content: string
          created_at?: string
          embedding: string
          id?: string
          import_job_id: string
          imported_page_id: string
          organization_id: string
          page_title?: string | null
          page_url: string
          token_count?: number | null
        }
        Update: {
          chunk_index?: number
          content?: string
          created_at?: string
          embedding?: string
          id?: string
          import_job_id?: string
          imported_page_id?: string
          organization_id?: string
          page_title?: string | null
          page_url?: string
          token_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "document_chunks_import_job_id_fkey"
            columns: ["import_job_id"]
            isOneToOne: false
            referencedRelation: "import_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_chunks_imported_page_id_fkey"
            columns: ["imported_page_id"]
            isOneToOne: false
            referencedRelation: "imported_pages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_chunks_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      faq_sets: {
        Row: {
          created_at: string
          error_message: string | null
          faq_count: number
          generation_status: Database["public"]["Enums"]["faq_generation_status"]
          id: string
          import_job_id: string | null
          organization_id: string
          published_at: string | null
          status: Database["public"]["Enums"]["faq_set_status"]
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          error_message?: string | null
          faq_count?: number
          generation_status?: Database["public"]["Enums"]["faq_generation_status"]
          id?: string
          import_job_id?: string | null
          organization_id: string
          published_at?: string | null
          status?: Database["public"]["Enums"]["faq_set_status"]
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          faq_count?: number
          generation_status?: Database["public"]["Enums"]["faq_generation_status"]
          id?: string
          import_job_id?: string | null
          organization_id?: string
          published_at?: string | null
          status?: Database["public"]["Enums"]["faq_set_status"]
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "faq_sets_import_job_id_fkey"
            columns: ["import_job_id"]
            isOneToOne: false
            referencedRelation: "import_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faq_sets_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faq_sets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      faqs: {
        Row: {
          answer: string
          created_at: string
          faq_set_id: string
          id: string
          organization_id: string
          question: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          answer: string
          created_at?: string
          faq_set_id: string
          id?: string
          organization_id: string
          question: string
          sort_order: number
          updated_at?: string
        }
        Update: {
          answer?: string
          created_at?: string
          faq_set_id?: string
          id?: string
          organization_id?: string
          question?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "faqs_faq_set_id_fkey"
            columns: ["faq_set_id"]
            isOneToOne: false
            referencedRelation: "faq_sets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faqs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      geoip_cache: {
        Row: {
          expires_at: string
          ip_hash: string
          payload: Json
        }
        Insert: {
          expires_at: string
          ip_hash: string
          payload: Json
        }
        Update: {
          expires_at?: string
          ip_hash?: string
          payload?: Json
        }
        Relationships: []
      }
      import_jobs: {
        Row: {
          completed_at: string | null
          created_at: string
          error_message: string | null
          file_path: string | null
          file_type: string | null
          firecrawl_job_id: string | null
          id: string
          organization_id: string
          page_count: number
          source_key: string | null
          source_type: string
          source_url: string
          status: Database["public"]["Enums"]["import_job_status"]
          updated_at: string
          user_id: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          error_message?: string | null
          file_path?: string | null
          file_type?: string | null
          firecrawl_job_id?: string | null
          id?: string
          organization_id: string
          page_count?: number
          source_key?: string | null
          source_type?: string
          source_url: string
          status?: Database["public"]["Enums"]["import_job_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          error_message?: string | null
          file_path?: string | null
          file_type?: string | null
          firecrawl_job_id?: string | null
          id?: string
          organization_id?: string
          page_count?: number
          source_key?: string | null
          source_type?: string
          source_url?: string
          status?: Database["public"]["Enums"]["import_job_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "import_jobs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "import_jobs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      imported_pages: {
        Row: {
          created_at: string
          id: string
          import_job_id: string
          markdown_content: string | null
          source_key: string | null
          title: string | null
          url: string
        }
        Insert: {
          created_at?: string
          id?: string
          import_job_id: string
          markdown_content?: string | null
          source_key?: string | null
          title?: string | null
          url: string
        }
        Update: {
          created_at?: string
          id?: string
          import_job_id?: string
          markdown_content?: string | null
          source_key?: string | null
          title?: string | null
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "imported_pages_import_job_id_fkey"
            columns: ["import_job_id"]
            isOneToOne: false
            referencedRelation: "import_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      kb_insights_snapshots: {
        Row: {
          computed_at: string
          organization_id: string
          payload: Json
        }
        Insert: {
          computed_at?: string
          organization_id: string
          payload?: Json
        }
        Update: {
          computed_at?: string
          organization_id?: string
          payload?: Json
        }
        Relationships: [
          {
            foreignKeyName: "kb_insights_snapshots_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_score_jobs: {
        Row: {
          attempts: number
          completed_at: string | null
          conversation_id: string | null
          created_at: string
          error_message: string | null
          id: string
          organization_id: string
          qualification_turn_id: string
          run_after: string
          session_id: string | null
          started_at: string | null
          status: string
          visitor_id: string
        }
        Insert: {
          attempts?: number
          completed_at?: string | null
          conversation_id?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          organization_id: string
          qualification_turn_id: string
          run_after?: string
          session_id?: string | null
          started_at?: string | null
          status?: string
          visitor_id: string
        }
        Update: {
          attempts?: number
          completed_at?: string | null
          conversation_id?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          organization_id?: string
          qualification_turn_id?: string
          run_after?: string
          session_id?: string | null
          started_at?: string | null
          status?: string
          visitor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_score_jobs_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_score_jobs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_score_jobs_qualification_turn_id_fkey"
            columns: ["qualification_turn_id"]
            isOneToOne: false
            referencedRelation: "qualification_turns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_score_jobs_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "widget_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_score_jobs_visitor_id_fkey"
            columns: ["visitor_id"]
            isOneToOne: false
            referencedRelation: "widget_visitors"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_score_results: {
        Row: {
          computed_at: string
          confidence: number
          conversation_id: string | null
          id: string
          last_notified_at: string | null
          last_notified_category: string | null
          lead_category: string
          missing_qualification_data: Json
          model_version: string | null
          negative_signals: Json
          organization_id: string
          positive_signals: Json
          reason: string | null
          score: number
          session_id: string | null
          visitor_id: string
        }
        Insert: {
          computed_at?: string
          confidence?: number
          conversation_id?: string | null
          id?: string
          last_notified_at?: string | null
          last_notified_category?: string | null
          lead_category: string
          missing_qualification_data?: Json
          model_version?: string | null
          negative_signals?: Json
          organization_id: string
          positive_signals?: Json
          reason?: string | null
          score: number
          session_id?: string | null
          visitor_id: string
        }
        Update: {
          computed_at?: string
          confidence?: number
          conversation_id?: string | null
          id?: string
          last_notified_at?: string | null
          last_notified_category?: string | null
          lead_category?: string
          missing_qualification_data?: Json
          model_version?: string | null
          negative_signals?: Json
          organization_id?: string
          positive_signals?: Json
          reason?: string | null
          score?: number
          session_id?: string | null
          visitor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_score_results_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_score_results_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_score_results_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "widget_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_score_results_visitor_id_fkey"
            columns: ["visitor_id"]
            isOneToOne: false
            referencedRelation: "widget_visitors"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_logs: {
        Row: {
          channel: string
          created_at: string
          created_by: string | null
          error: string | null
          id: string
          organization_id: string
          payload: Json
          status: string
          visitor_id: string | null
        }
        Insert: {
          channel: string
          created_at?: string
          created_by?: string | null
          error?: string | null
          id?: string
          organization_id: string
          payload?: Json
          status?: string
          visitor_id?: string | null
        }
        Update: {
          channel?: string
          created_at?: string
          created_by?: string | null
          error?: string | null
          id?: string
          organization_id?: string
          payload?: Json
          status?: string
          visitor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notification_logs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_logs_visitor_id_fkey"
            columns: ["visitor_id"]
            isOneToOne: false
            referencedRelation: "widget_visitors"
            referencedColumns: ["id"]
          },
        ]
      }
      org_spend_clears: {
        Row: {
          cleared_at: string
          cleared_by: string | null
          id: string
          organization_id: string
        }
        Insert: {
          cleared_at?: string
          cleared_by?: string | null
          id?: string
          organization_id: string
        }
        Update: {
          cleared_at?: string
          cleared_by?: string | null
          id?: string
          organization_id?: string
        }
        Relationships: []
      }
      org_spend_settings: {
        Row: {
          cycle_day: number
          cycle_mode: string
          organization_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          cycle_day?: number
          cycle_mode?: string
          organization_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          cycle_day?: number
          cycle_mode?: string
          organization_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      org_spend_windows: {
        Row: {
          id: string
          organization_id: string
          paused_at: string | null
          paused_by: string | null
          started_at: string
          started_by: string | null
        }
        Insert: {
          id?: string
          organization_id: string
          paused_at?: string | null
          paused_by?: string | null
          started_at?: string
          started_by?: string | null
        }
        Update: {
          id?: string
          organization_id?: string
          paused_at?: string | null
          paused_by?: string | null
          started_at?: string
          started_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "org_spend_windows_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_assistant_settings: {
        Row: {
          allowed_languages: string[] | null
          assistant_instructions: string | null
          business_description: string | null
          contact_ask_after_turns: number | null
          contact_ask_policy: string | null
          contact_fields: string[] | null
          contact_source: string | null
          default_language: string | null
          extra_contacts: Json | null
          extra_intent_keywords: string[] | null
          messages: Json
          organization_id: string
          persona: string | null
          primary_email: string | null
          primary_phone: string | null
          primary_whatsapp: string | null
          product_terms: string[] | null
          reply_length: string | null
          updated_at: string
        }
        Insert: {
          allowed_languages?: string[] | null
          assistant_instructions?: string | null
          business_description?: string | null
          contact_ask_after_turns?: number | null
          contact_ask_policy?: string | null
          contact_fields?: string[] | null
          contact_source?: string | null
          default_language?: string | null
          extra_contacts?: Json | null
          extra_intent_keywords?: string[] | null
          messages?: Json
          organization_id: string
          persona?: string | null
          primary_email?: string | null
          primary_phone?: string | null
          primary_whatsapp?: string | null
          product_terms?: string[] | null
          reply_length?: string | null
          updated_at?: string
        }
        Update: {
          allowed_languages?: string[] | null
          assistant_instructions?: string | null
          business_description?: string | null
          contact_ask_after_turns?: number | null
          contact_ask_policy?: string | null
          contact_fields?: string[] | null
          contact_source?: string | null
          default_language?: string | null
          extra_contacts?: Json | null
          extra_intent_keywords?: string[] | null
          messages?: Json
          organization_id?: string
          persona?: string | null
          primary_email?: string | null
          primary_phone?: string | null
          primary_whatsapp?: string | null
          product_terms?: string[] | null
          reply_length?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_assistant_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          analytics_enabled: boolean
          created_at: string
          id: string
          knowledge_revision: number
          name: string
          slug: string
          updated_at: string
          widget_key: string | null
          widget_key_version: number
        }
        Insert: {
          analytics_enabled?: boolean
          created_at?: string
          id?: string
          knowledge_revision?: number
          name: string
          slug: string
          updated_at?: string
          widget_key?: string | null
          widget_key_version?: number
        }
        Update: {
          analytics_enabled?: boolean
          created_at?: string
          id?: string
          knowledge_revision?: number
          name?: string
          slug?: string
          updated_at?: string
          widget_key?: string | null
          widget_key_version?: number
        }
        Relationships: []
      }
      platform_assistant_settings: {
        Row: {
          buying_intent_terms: string[] | null
          contact_ask_max_per_chat: number
          contact_ask_skip_first_reply: boolean
          detailed_max_sentences: number
          detailed_max_words: number
          id: boolean
          max_bullets: number
          max_output_tokens: number
          messages: Json
          persona: string | null
          retrieval_chunk_limit: number
          retrieval_similarity_threshold: number
          short_max_sentences: number
          short_max_words: number
          style_rules: string[]
          updated_at: string
        }
        Insert: {
          buying_intent_terms?: string[] | null
          contact_ask_max_per_chat?: number
          contact_ask_skip_first_reply?: boolean
          detailed_max_sentences?: number
          detailed_max_words?: number
          id?: boolean
          max_bullets?: number
          max_output_tokens?: number
          messages?: Json
          persona?: string | null
          retrieval_chunk_limit?: number
          retrieval_similarity_threshold?: number
          short_max_sentences?: number
          short_max_words?: number
          style_rules?: string[]
          updated_at?: string
        }
        Update: {
          buying_intent_terms?: string[] | null
          contact_ask_max_per_chat?: number
          contact_ask_skip_first_reply?: boolean
          detailed_max_sentences?: number
          detailed_max_words?: number
          id?: boolean
          max_bullets?: number
          max_output_tokens?: number
          messages?: Json
          persona?: string | null
          retrieval_chunk_limit?: number
          retrieval_similarity_threshold?: number
          short_max_sentences?: number
          short_max_words?: number
          style_rules?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          full_name: string | null
          id: string
          platform_role: Database["public"]["Enums"]["platform_role"]
          razorpay_customer_id: string | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id: string
          platform_role?: Database["public"]["Enums"]["platform_role"]
          razorpay_customer_id?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          platform_role?: Database["public"]["Enums"]["platform_role"]
          razorpay_customer_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      provider_configs: {
        Row: {
          active: boolean
          created_at: string
          encrypted_key: string
          id: string
          last_validated_at: string | null
          provider: Database["public"]["Enums"]["api_provider"]
          updated_at: string
          validation_error_code: string | null
          validation_status: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          encrypted_key: string
          id?: string
          last_validated_at?: string | null
          provider: Database["public"]["Enums"]["api_provider"]
          updated_at?: string
          validation_error_code?: string | null
          validation_status?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          encrypted_key?: string
          id?: string
          last_validated_at?: string | null
          provider?: Database["public"]["Enums"]["api_provider"]
          updated_at?: string
          validation_error_code?: string | null
          validation_status?: string
        }
        Relationships: []
      }
      qualification_turns: {
        Row: {
          analysis_model: string | null
          answer_message_id: string | null
          answer_text: string
          budget_signals: Json
          buying_stage: string | null
          contact_sharing_detection: Json
          conversation_id: string | null
          created_at: string
          customer_problems: Json
          demo_interest: boolean
          enterprise_signals: Json
          id: string
          intent: string | null
          interest_level: string | null
          keywords: Json
          missing_lead_information: Json
          organization_id: string
          pricing_interest: boolean
          purchase_signals: Json
          question_message_id: string | null
          question_text: string
          recommended_next_question: string | null
          recommended_qualification_strategy: string | null
          request_id: string | null
          sentiment: string | null
          session_id: string | null
          summary: string | null
          visitor_id: string | null
        }
        Insert: {
          analysis_model?: string | null
          answer_message_id?: string | null
          answer_text: string
          budget_signals?: Json
          buying_stage?: string | null
          contact_sharing_detection?: Json
          conversation_id?: string | null
          created_at?: string
          customer_problems?: Json
          demo_interest?: boolean
          enterprise_signals?: Json
          id?: string
          intent?: string | null
          interest_level?: string | null
          keywords?: Json
          missing_lead_information?: Json
          organization_id: string
          pricing_interest?: boolean
          purchase_signals?: Json
          question_message_id?: string | null
          question_text: string
          recommended_next_question?: string | null
          recommended_qualification_strategy?: string | null
          request_id?: string | null
          sentiment?: string | null
          session_id?: string | null
          summary?: string | null
          visitor_id?: string | null
        }
        Update: {
          analysis_model?: string | null
          answer_message_id?: string | null
          answer_text?: string
          budget_signals?: Json
          buying_stage?: string | null
          contact_sharing_detection?: Json
          conversation_id?: string | null
          created_at?: string
          customer_problems?: Json
          demo_interest?: boolean
          enterprise_signals?: Json
          id?: string
          intent?: string | null
          interest_level?: string | null
          keywords?: Json
          missing_lead_information?: Json
          organization_id?: string
          pricing_interest?: boolean
          purchase_signals?: Json
          question_message_id?: string | null
          question_text?: string
          recommended_next_question?: string | null
          recommended_qualification_strategy?: string | null
          request_id?: string | null
          sentiment?: string | null
          session_id?: string | null
          summary?: string | null
          visitor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "qualification_turns_answer_message_id_fkey"
            columns: ["answer_message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qualification_turns_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qualification_turns_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qualification_turns_question_message_id_fkey"
            columns: ["question_message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qualification_turns_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "chat_request_reservations"
            referencedColumns: ["request_id"]
          },
          {
            foreignKeyName: "qualification_turns_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "widget_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qualification_turns_visitor_id_fkey"
            columns: ["visitor_id"]
            isOneToOne: false
            referencedRelation: "widget_visitors"
            referencedColumns: ["id"]
          },
        ]
      }
      staff: {
        Row: {
          created_at: string
          disabled_at: string | null
          disabled_by: string | null
          display_name: string | null
          email: string
          invited_by: string | null
          role: string
        }
        Insert: {
          created_at?: string
          disabled_at?: string | null
          disabled_by?: string | null
          display_name?: string | null
          email: string
          invited_by?: string | null
          role?: string
        }
        Update: {
          created_at?: string
          disabled_at?: string | null
          disabled_by?: string | null
          display_name?: string | null
          email?: string
          invited_by?: string | null
          role?: string
        }
        Relationships: []
      }
      system_settings: {
        Row: {
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          value?: Json
        }
        Update: {
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      telegram_integrations: {
        Row: {
          chat_id: string | null
          connect_token: string | null
          connect_token_expires_at: string | null
          created_at: string
          is_active: boolean
          notify_threshold: string
          organization_id: string
          updated_at: string
        }
        Insert: {
          chat_id?: string | null
          connect_token?: string | null
          connect_token_expires_at?: string | null
          created_at?: string
          is_active?: boolean
          notify_threshold?: string
          organization_id: string
          updated_at?: string
        }
        Update: {
          chat_id?: string | null
          connect_token?: string | null
          connect_token_expires_at?: string | null
          created_at?: string
          is_active?: boolean
          notify_threshold?: string
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "telegram_integrations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      visitor_profiles: {
        Row: {
          budget: string | null
          company: string | null
          contact_preferences: Json
          conversation_language: string | null
          conversation_stage: string | null
          country: string | null
          created_at: string
          current_solution: string | null
          decision_maker: string | null
          demo_preference: string | null
          email: string | null
          id: string
          industry: string | null
          last_buying_stage: string | null
          last_intent: string | null
          last_interest_level: string | null
          last_sentiment: string | null
          lead_notes: string | null
          lead_status: string
          lead_status_updated_at: string | null
          name: string | null
          organization_id: string
          pending_intent: Json | null
          phone: string | null
          phone_e164: string | null
          profile_completeness: number
          qualification_ignored_count: number
          team_size: string | null
          timeline: string | null
          updated_at: string
          updated_from_turn_id: string | null
          use_case: string | null
          visitor_id: string
        }
        Insert: {
          budget?: string | null
          company?: string | null
          contact_preferences?: Json
          conversation_language?: string | null
          conversation_stage?: string | null
          country?: string | null
          created_at?: string
          current_solution?: string | null
          decision_maker?: string | null
          demo_preference?: string | null
          email?: string | null
          id?: string
          industry?: string | null
          last_buying_stage?: string | null
          last_intent?: string | null
          last_interest_level?: string | null
          last_sentiment?: string | null
          lead_notes?: string | null
          lead_status?: string
          lead_status_updated_at?: string | null
          name?: string | null
          organization_id: string
          pending_intent?: Json | null
          phone?: string | null
          phone_e164?: string | null
          profile_completeness?: number
          qualification_ignored_count?: number
          team_size?: string | null
          timeline?: string | null
          updated_at?: string
          updated_from_turn_id?: string | null
          use_case?: string | null
          visitor_id: string
        }
        Update: {
          budget?: string | null
          company?: string | null
          contact_preferences?: Json
          conversation_language?: string | null
          conversation_stage?: string | null
          country?: string | null
          created_at?: string
          current_solution?: string | null
          decision_maker?: string | null
          demo_preference?: string | null
          email?: string | null
          id?: string
          industry?: string | null
          last_buying_stage?: string | null
          last_intent?: string | null
          last_interest_level?: string | null
          last_sentiment?: string | null
          lead_notes?: string | null
          lead_status?: string
          lead_status_updated_at?: string | null
          name?: string | null
          organization_id?: string
          pending_intent?: Json | null
          phone?: string | null
          phone_e164?: string | null
          profile_completeness?: number
          qualification_ignored_count?: number
          team_size?: string | null
          timeline?: string | null
          updated_at?: string
          updated_from_turn_id?: string | null
          use_case?: string | null
          visitor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "visitor_profiles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visitor_profiles_updated_from_turn_id_fkey"
            columns: ["updated_from_turn_id"]
            isOneToOne: false
            referencedRelation: "qualification_turns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visitor_profiles_visitor_id_fkey"
            columns: ["visitor_id"]
            isOneToOne: false
            referencedRelation: "widget_visitors"
            referencedColumns: ["id"]
          },
        ]
      }
      widget_sessions: {
        Row: {
          asn: string | null
          browser: string | null
          city: string | null
          country: string | null
          created_at: string
          current_page: string | null
          device: string | null
          geo_timezone: string | null
          id: string
          ip_address: string | null
          is_proxy: boolean
          is_vpn: boolean
          isp: string | null
          landing_page: string | null
          language: string | null
          last_active_at: string
          latitude: number | null
          longitude: number | null
          organization_id: string
          os: string | null
          referrer: string | null
          region: string | null
          timezone: string | null
          utm_campaign: string | null
          utm_content: string | null
          utm_medium: string | null
          utm_source: string | null
          utm_term: string | null
          visitor_id: string
          widget_id: string
        }
        Insert: {
          asn?: string | null
          browser?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          current_page?: string | null
          device?: string | null
          geo_timezone?: string | null
          id?: string
          ip_address?: string | null
          is_proxy?: boolean
          is_vpn?: boolean
          isp?: string | null
          landing_page?: string | null
          language?: string | null
          last_active_at?: string
          latitude?: number | null
          longitude?: number | null
          organization_id: string
          os?: string | null
          referrer?: string | null
          region?: string | null
          timezone?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
          visitor_id: string
          widget_id: string
        }
        Update: {
          asn?: string | null
          browser?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          current_page?: string | null
          device?: string | null
          geo_timezone?: string | null
          id?: string
          ip_address?: string | null
          is_proxy?: boolean
          is_vpn?: boolean
          isp?: string | null
          landing_page?: string | null
          language?: string | null
          last_active_at?: string
          latitude?: number | null
          longitude?: number | null
          organization_id?: string
          os?: string | null
          referrer?: string | null
          region?: string | null
          timezone?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
          visitor_id?: string
          widget_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "widget_sessions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "widget_sessions_visitor_id_fkey"
            columns: ["visitor_id"]
            isOneToOne: false
            referencedRelation: "widget_visitors"
            referencedColumns: ["id"]
          },
        ]
      }
      widget_last_seen: {
        Row: {
          first_seen_at: string
          last_seen_at: string
          organization_id: string
          origin: string
        }
        Insert: {
          first_seen_at?: string
          last_seen_at?: string
          organization_id: string
          origin: string
        }
        Update: {
          first_seen_at?: string
          last_seen_at?: string
          organization_id?: string
          origin?: string
        }
        Relationships: [
          {
            foreignKeyName: "widget_last_seen_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      widget_settings: {
        Row: {
          approved_origins: string[]
          chat_model: string | null
          color_mode: string
          created_at: string
          custom_colors: Json | null
          dark_colors: Json | null
          icon_preset: string
          icon_url: string | null
          launcher_hint: string | null
          open_animation: string
          organization_id: string
          powered_by_text: string | null
          powered_by_url: string | null
          show_powered_by: boolean
          theme: string
          title: string
          updated_at: string
          welcome_message: string | null
        }
        Insert: {
          approved_origins?: string[]
          chat_model?: string | null
          created_at?: string
          color_mode?: string
          custom_colors?: Json | null
          dark_colors?: Json | null
          icon_preset?: string
          icon_url?: string | null
          launcher_hint?: string | null
          open_animation?: string
          organization_id: string
          powered_by_text?: string | null
          powered_by_url?: string | null
          show_powered_by?: boolean
          theme?: string
          title?: string
          updated_at?: string
          welcome_message?: string | null
        }
        Update: {
          approved_origins?: string[]
          chat_model?: string | null
          created_at?: string
          color_mode?: string
          custom_colors?: Json | null
          dark_colors?: Json | null
          icon_preset?: string
          icon_url?: string | null
          launcher_hint?: string | null
          open_animation?: string
          organization_id?: string
          powered_by_text?: string | null
          powered_by_url?: string | null
          show_powered_by?: boolean
          theme?: string
          title?: string
          updated_at?: string
          welcome_message?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "widget_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      widget_visitors: {
        Row: {
          anonymous_cookie: string
          asn: string | null
          city: string | null
          country: string | null
          created_at: string
          first_visit_at: string
          geo_looked_up_at: string | null
          geo_timezone: string | null
          id: string
          ip_address: string | null
          is_proxy: boolean
          is_returning: boolean
          is_vpn: boolean
          isp: string | null
          last_visit_at: string
          latitude: number | null
          longitude: number | null
          organization_id: string
          region: string | null
          updated_at: string
          visit_count: number
          widget_id: string
        }
        Insert: {
          anonymous_cookie: string
          asn?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          first_visit_at?: string
          geo_looked_up_at?: string | null
          geo_timezone?: string | null
          id?: string
          ip_address?: string | null
          is_proxy?: boolean
          is_returning?: boolean
          is_vpn?: boolean
          isp?: string | null
          last_visit_at?: string
          latitude?: number | null
          longitude?: number | null
          organization_id: string
          region?: string | null
          updated_at?: string
          visit_count?: number
          widget_id: string
        }
        Update: {
          anonymous_cookie?: string
          asn?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          first_visit_at?: string
          geo_looked_up_at?: string | null
          geo_timezone?: string | null
          id?: string
          ip_address?: string | null
          is_proxy?: boolean
          is_returning?: boolean
          is_vpn?: boolean
          isp?: string | null
          last_visit_at?: string
          latitude?: number | null
          longitude?: number | null
          organization_id?: string
          region?: string | null
          updated_at?: string
          visit_count?: number
          widget_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "widget_visitors_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      ack_chat_postprocess: { Args: { p_msg_id: number }; Returns: Json }
      ai_spend_by_organization: {
        Args: never
        Returns: {
          current_window_usd: number
          organization_id: string
          running_since: string | null
          tracked_usd: number
        }[]
      }
      bump_knowledge_revision: {
        Args: { p_organization_id: string }
        Returns: number
      }
      claim_chat_postprocess: {
        Args: { p_visibility_timeout_seconds?: number }
        Returns: Json
      }
      cleanup_rate_limit_buckets: {
        Args: { p_older_than_hours?: number }
        Returns: number
      }
      complete_chat_request:
        | {
            Args: { p_postprocess: Json; p_request_id: string; p_state: Json }
            Returns: Json
          }
        | {
            Args: {
              p_memory: Json
              p_postprocess: Json
              p_request_id: string
              p_state: Json
            }
            Returns: Json
          }
      configure_chat_postprocess_cron: {
        Args: {
          p_vercel_protection_bypass?: string
          p_worker_base_url: string
          p_worker_token: string
        }
        Returns: Json
      }
      create_organization_for_user: {
        Args: {
          p_authenticated_user_id: string
          p_base_slug: string
          p_org_name: string
        }
        Returns: Json
      }
      defer_chat_postprocess: {
        Args: {
          p_msg_id: number
          p_reason: string
          p_retry_delay_seconds?: number
        }
        Returns: Json
      }
      disable_chat_postprocess_cron: {
        Args: { p_delete_secrets?: boolean }
        Returns: Json
      }
      fail_chat_postprocess: {
        Args: {
          p_error_class: string
          p_msg_id: number
          p_retry_delay_seconds?: number
        }
        Returns: Json
      }
      get_chat_postprocess_cron_status: { Args: never; Returns: Json }
      get_widget_public_config: {
        Args: { p_organization_id: string; p_widget_key: string }
        Returns: Json
      }
      increment_rate_limit_bucket: {
        Args: {
          p_bucket_key: string
          p_limit: number
          p_window_seconds: number
        }
        Returns: Json
      }
      is_active_staff: { Args: never; Returns: boolean }
      is_platform_admin: { Args: never; Returns: boolean }
      mark_chat_postprocess_stage: {
        Args: {
          p_error_class?: string
          p_request_id: string
          p_stage: string
          p_success: boolean
        }
        Returns: Json
      }
      match_document_chunks: {
        Args: {
          filter_import_job_id?: string
          match_count?: number
          match_organization_id: string
          match_threshold?: number
          query_embedding: string
        }
        Returns: {
          chunk_index: number
          content: string
          id: string
          import_job_id: string
          imported_page_id: string
          page_title: string
          page_url: string
          similarity: number
        }[]
      }
      auth_user_id_for_email: {
        Args: { p_email: string }
        Returns: string
      }
      current_staff_role: { Args: never; Returns: string }
      record_widget_seen: {
        Args: { p_organization_id: string; p_origin: string }
        Returns: undefined
      }
      org_ai_spend_summary: {
        Args: { p_days?: number; p_organization_id: string }
        Returns: Json
      }
      prepare_dashboard_chat:
        | {
            Args: {
              p_authenticated_user_id: string
              p_dashboard_session_id: string
              p_organization_id: string
              p_request_id: string
              p_reservation_ttl_seconds?: number
            }
            Returns: Json
          }
        | {
            Args: {
              p_authenticated_user_id: string
              p_organization_id: string
              p_request_id: string
              p_reservation_ttl_seconds?: number
            }
            Returns: Json
          }
      prepare_widget_chat: {
        Args: {
          p_ip_hash: string
          p_ip_limit: number
          p_org_limit: number
          p_organization_id: string
          p_origin: string
          p_request_id: string
          p_session_hash: string
          p_session_id: string
          p_session_limit: number
          p_visitor_id: string
          p_widget_key: string
          p_widget_key_version: number
        }
        Returns: Json
      }
      release_chat_request: {
        Args: { p_reason: string; p_request_id: string }
        Returns: Json
      }
      requeue_synthetic_qualification_postprocess_dead_letters: {
        Args: { p_organization_id: string; p_request_ids: string[] }
        Returns: Json
      }
      verify_widget_key: {
        Args: { p_organization_id: string; p_widget_key: string }
        Returns: boolean
      }
    }
    Enums: {
      api_provider: "gemini" | "firecrawl" | "openai"
      faq_generation_status: "pending" | "generating" | "completed" | "failed"
      faq_set_status: "draft" | "published"
      import_job_status: "pending" | "processing" | "completed" | "failed"
      platform_role: "user" | "admin"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      api_provider: ["gemini", "firecrawl", "openai"],
      faq_generation_status: ["pending", "generating", "completed", "failed"],
      faq_set_status: ["draft", "published"],
      import_job_status: ["pending", "processing", "completed", "failed"],
      platform_role: ["user", "admin"],
    },
  },
} as const
