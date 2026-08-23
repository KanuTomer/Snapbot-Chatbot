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
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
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
          billing_user_id: string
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
          subscription_id: string
          surface: string
          updated_at: string
          visitor_id: string | null
          widget_key_version: number | null
        }
        Insert: {
          billing_user_id: string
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
          subscription_id: string
          surface: string
          updated_at?: string
          visitor_id?: string | null
          widget_key_version?: number | null
        }
        Update: {
          billing_user_id?: string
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
          subscription_id?: string
          surface?: string
          updated_at?: string
          visitor_id?: string | null
          widget_key_version?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_request_reservations_billing_user_id_fkey"
            columns: ["billing_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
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
            foreignKeyName: "chat_request_reservations_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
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
      chat_usage_events: {
        Row: {
          created_at: string
          credit_cost: number
          organization_id: string
          period: string
          request_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          credit_cost?: number
          organization_id: string
          period: string
          request_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          credit_cost?: number
          organization_id?: string
          period?: string
          request_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_usage_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_usage_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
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
      credit_transactions: {
        Row: {
          amount: number
          balance_after: number
          created_at: string
          id: string
          metadata: Json
          organization_id: string | null
          reason: string
          user_id: string
        }
        Insert: {
          amount: number
          balance_after: number
          created_at?: string
          id?: string
          metadata?: Json
          organization_id?: string | null
          reason: string
          user_id: string
        }
        Update: {
          amount?: number
          balance_after?: number
          created_at?: string
          id?: string
          metadata?: Json
          organization_id?: string | null
          reason?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "credit_transactions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_transactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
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
      invoices: {
        Row: {
          amount_inr: number
          created_at: string
          description: string | null
          id: string
          razorpay_invoice_id: string | null
          razorpay_payment_id: string | null
          status: Database["public"]["Enums"]["payment_status"]
          subscription_id: string | null
          user_id: string
        }
        Insert: {
          amount_inr: number
          created_at?: string
          description?: string | null
          id?: string
          razorpay_invoice_id?: string | null
          razorpay_payment_id?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          subscription_id?: string | null
          user_id: string
        }
        Update: {
          amount_inr?: number
          created_at?: string
          description?: string | null
          id?: string
          razorpay_invoice_id?: string | null
          razorpay_payment_id?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          subscription_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoices_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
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
      organization_invites: {
        Row: {
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string
          organization_id: string
          role: Database["public"]["Enums"]["organization_role"]
          status: Database["public"]["Enums"]["invite_status"]
          token: string
        }
        Insert: {
          created_at?: string
          email: string
          expires_at: string
          id?: string
          invited_by: string
          organization_id: string
          role?: Database["public"]["Enums"]["organization_role"]
          status?: Database["public"]["Enums"]["invite_status"]
          token: string
        }
        Update: {
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string
          organization_id?: string
          role?: Database["public"]["Enums"]["organization_role"]
          status?: Database["public"]["Enums"]["invite_status"]
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_invites_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_invites_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_members: {
        Row: {
          created_at: string
          id: string
          organization_id: string
          role: Database["public"]["Enums"]["organization_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          organization_id: string
          role?: Database["public"]["Enums"]["organization_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          organization_id?: string
          role?: Database["public"]["Enums"]["organization_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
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
      payments: {
        Row: {
          amount_inr: number
          created_at: string
          id: string
          invoice_id: string | null
          metadata: Json
          razorpay_order_id: string | null
          razorpay_payment_id: string | null
          status: Database["public"]["Enums"]["payment_status"]
          user_id: string
        }
        Insert: {
          amount_inr: number
          created_at?: string
          id?: string
          invoice_id?: string | null
          metadata?: Json
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          user_id: string
        }
        Update: {
          amount_inr?: number
          created_at?: string
          id?: string
          invoice_id?: string | null
          metadata?: Json
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      plans: {
        Row: {
          active: boolean
          allow_api_access: boolean
          allow_custom_api: boolean
          allow_managed_api: boolean
          allow_white_label: boolean
          billing_interval: string
          created_at: string
          credits_monthly: number
          id: string
          max_chatbots: number
          max_faq_generations: number
          max_messages: number
          max_pages: number
          max_resyncs: number
          max_team_members: number
          max_websites: number
          name: string
          price_inr: number
          razorpay_plan_id: string | null
          slug: string
          trial_days: number
          updated_at: string
        }
        Insert: {
          active?: boolean
          allow_api_access?: boolean
          allow_custom_api?: boolean
          allow_managed_api?: boolean
          allow_white_label?: boolean
          billing_interval?: string
          created_at?: string
          credits_monthly?: number
          id?: string
          max_chatbots?: number
          max_faq_generations?: number
          max_messages?: number
          max_pages?: number
          max_resyncs?: number
          max_team_members?: number
          max_websites?: number
          name: string
          price_inr?: number
          razorpay_plan_id?: string | null
          slug: string
          trial_days?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          allow_api_access?: boolean
          allow_custom_api?: boolean
          allow_managed_api?: boolean
          allow_white_label?: boolean
          billing_interval?: string
          created_at?: string
          credits_monthly?: number
          id?: string
          max_chatbots?: number
          max_faq_generations?: number
          max_messages?: number
          max_pages?: number
          max_resyncs?: number
          max_team_members?: number
          max_websites?: number
          name?: string
          price_inr?: number
          razorpay_plan_id?: string | null
          slug?: string
          trial_days?: number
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
          suspended_at: string | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id: string
          platform_role?: Database["public"]["Enums"]["platform_role"]
          razorpay_customer_id?: string | null
          suspended_at?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          platform_role?: Database["public"]["Enums"]["platform_role"]
          razorpay_customer_id?: string | null
          suspended_at?: string | null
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
      subscriptions: {
        Row: {
          auto_renew: boolean
          billing_period_start: string | null
          created_at: string
          credits_remaining: number
          expires_at: string | null
          grace_ends_at: string | null
          id: string
          metadata: Json
          plan_id: string
          razorpay_plan_id: string | null
          razorpay_subscription_id: string | null
          starts_at: string
          status: Database["public"]["Enums"]["subscription_status"]
          trial_ends_at: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          auto_renew?: boolean
          billing_period_start?: string | null
          created_at?: string
          credits_remaining?: number
          expires_at?: string | null
          grace_ends_at?: string | null
          id?: string
          metadata?: Json
          plan_id: string
          razorpay_plan_id?: string | null
          razorpay_subscription_id?: string | null
          starts_at?: string
          status?: Database["public"]["Enums"]["subscription_status"]
          trial_ends_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          auto_renew?: boolean
          billing_period_start?: string | null
          created_at?: string
          credits_remaining?: number
          expires_at?: string | null
          grace_ends_at?: string | null
          id?: string
          metadata?: Json
          plan_id?: string
          razorpay_plan_id?: string | null
          razorpay_subscription_id?: string | null
          starts_at?: string
          status?: Database["public"]["Enums"]["subscription_status"]
          trial_ends_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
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
      usage_tracking: {
        Row: {
          crawls_used: number
          created_at: string
          credits_used: number
          faq_generations_used: number
          id: string
          messages_used: number
          pages_indexed: number
          period: string
          resyncs_used: number
          updated_at: string
          user_id: string
        }
        Insert: {
          crawls_used?: number
          created_at?: string
          credits_used?: number
          faq_generations_used?: number
          id?: string
          messages_used?: number
          pages_indexed?: number
          period: string
          resyncs_used?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          crawls_used?: number
          created_at?: string
          credits_used?: number
          faq_generations_used?: number
          id?: string
          messages_used?: number
          pages_indexed?: number
          period?: string
          resyncs_used?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "usage_tracking_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_api_keys: {
        Row: {
          active: boolean
          chat_model: string | null
          created_at: string
          encrypted_key: string
          id: string
          key_hint: string | null
          last_validated_at: string | null
          provider: Database["public"]["Enums"]["api_provider"]
          updated_at: string
          user_id: string
          validation_error_code: string | null
          validation_status: string
        }
        Insert: {
          active?: boolean
          chat_model?: string | null
          created_at?: string
          encrypted_key: string
          id?: string
          key_hint?: string | null
          last_validated_at?: string | null
          provider: Database["public"]["Enums"]["api_provider"]
          updated_at?: string
          user_id: string
          validation_error_code?: string | null
          validation_status?: string
        }
        Update: {
          active?: boolean
          chat_model?: string | null
          created_at?: string
          encrypted_key?: string
          id?: string
          key_hint?: string | null
          last_validated_at?: string | null
          provider?: Database["public"]["Enums"]["api_provider"]
          updated_at?: string
          user_id?: string
          validation_error_code?: string | null
          validation_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_api_keys_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_api_tokens: {
        Row: {
          created_at: string
          id: string
          last_used_at: string | null
          name: string
          scopes: string[]
          token_hash: string
          token_prefix: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          last_used_at?: string | null
          name: string
          scopes?: string[]
          token_hash: string
          token_prefix: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          last_used_at?: string | null
          name?: string
          scopes?: string[]
          token_hash?: string
          token_prefix?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_api_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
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
      webhook_events: {
        Row: {
          event_type: string
          id: string
          processed_at: string
        }
        Insert: {
          event_type: string
          id: string
          processed_at?: string
        }
        Update: {
          event_type?: string
          id?: string
          processed_at?: string
        }
        Relationships: []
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
      widget_settings: {
        Row: {
          approved_origins: string[]
          chat_model: string
          created_at: string
          custom_colors: Json | null
          icon_preset: string
          icon_url: string | null
          launcher_hint: string | null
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
          chat_model?: string
          created_at?: string
          custom_colors?: Json | null
          icon_preset?: string
          icon_url?: string | null
          launcher_hint?: string | null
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
          chat_model?: string
          created_at?: string
          custom_colors?: Json | null
          icon_preset?: string
          icon_url?: string | null
          launcher_hint?: string | null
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
      has_organization_role: {
        Args: {
          allowed_roles: Database["public"]["Enums"]["organization_role"][]
          org_id: string
        }
        Returns: boolean
      }
      increment_rate_limit_bucket: {
        Args: {
          p_bucket_key: string
          p_limit: number
          p_window_seconds: number
        }
        Returns: Json
      }
      is_organization_member: { Args: { org_id: string }; Returns: boolean }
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
      record_chat_usage: {
        Args: {
          p_credit_cost?: number
          p_organization_id: string
          p_period: string
          p_request_id: string
          p_user_id: string
        }
        Returns: boolean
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
      api_provider: "gemini" | "firecrawl"
      faq_generation_status: "pending" | "generating" | "completed" | "failed"
      faq_set_status: "draft" | "published"
      import_job_status: "pending" | "processing" | "completed" | "failed"
      invite_status: "pending" | "accepted" | "declined" | "expired"
      organization_role: "owner" | "admin" | "member"
      payment_status: "pending" | "captured" | "failed" | "refunded"
      platform_role: "user" | "admin"
      subscription_status:
        | "trialing"
        | "active"
        | "past_due"
        | "cancelled"
        | "expired"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      api_provider: ["gemini", "firecrawl"],
      faq_generation_status: ["pending", "generating", "completed", "failed"],
      faq_set_status: ["draft", "published"],
      import_job_status: ["pending", "processing", "completed", "failed"],
      invite_status: ["pending", "accepted", "declined", "expired"],
      organization_role: ["owner", "admin", "member"],
      payment_status: ["pending", "captured", "failed", "refunded"],
      platform_role: ["user", "admin"],
      subscription_status: [
        "trialing",
        "active",
        "past_due",
        "cancelled",
        "expired",
      ],
    },
  },
} as const
