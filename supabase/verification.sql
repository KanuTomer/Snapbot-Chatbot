-- Run after migrations and synthetic seed. Every security boolean with
-- `anon_can_`/`authenticated_can_` should be false; service checks should be true.
-- The Cron job/Vault count remain false/zero until the candidate preview is
-- deployed and `npm run cron:chat -- configure` is run.
select jsonb_build_object(
  'public_tables_without_rls', (
    select count(*)
      from pg_catalog.pg_class c
      join pg_catalog.pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public'
       and c.relkind = 'r'
       and not c.relrowsecurity
  ),
  'synthetic_organizations', (
    select count(*) from public.organizations where slug = 'acme-hiring'
  ),
  'synthetic_pages', (
    select count(*)
      from public.imported_pages ip
      join public.import_jobs ij on ij.id = ip.import_job_id
     where ij.organization_id = '20000000-0000-4000-8000-000000000001'
  ),
  'approved_origins_column', exists (
    select 1 from information_schema.columns
     where table_schema = 'public'
       and table_name = 'widget_settings'
       and column_name = 'approved_origins'
  ),
  'widget_key_version_column', exists (
    select 1 from information_schema.columns
     where table_schema = 'public'
       and table_name = 'organizations'
       and column_name = 'widget_key_version'
  ),
  'visitor_profile_contact_preferences_column', exists (
    select 1 from information_schema.columns
     where table_schema = 'public'
       and table_name = 'visitor_profiles'
       and column_name = 'contact_preferences'
  ),
  'chat_session_memory_table', to_regclass('public.chat_session_memory') is not null,
  'dashboard_chat_sessions_table', to_regclass('public.dashboard_chat_sessions') is not null,
  'chat_session_memory_expiry_cron', exists (
    select 1 from cron.job
     where jobname = 'snapbot-chat-memory-expiry-daily'
       and schedule = '17 3 * * *'
       and active
  ),
  'chat_postprocess_queue', exists (
    select 1 from pgmq.meta where queue_name = 'chat_postprocess'
  ),
  'chat_postprocess_queue_minimizer_trigger', exists (
    select 1
      from pg_catalog.pg_trigger t
      join pg_catalog.pg_class c on c.oid = t.tgrelid
      join pg_catalog.pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public'
       and c.relname = 'chat_request_results'
       and t.tgname = 'chat_request_results_minimize_queue_message'
       and not t.tgisinternal
  ),
  'chat_postprocess_nonminimal_messages', (
    select count(*)
      from (
        select message from pgmq.q_chat_postprocess
        union all
        select message from pgmq.a_chat_postprocess
      ) queued
     where case
       when pg_catalog.jsonb_typeof(message) = 'object' then
         (
           select pg_catalog.count(*)
             from pg_catalog.jsonb_object_keys(message)
         ) <> 1
         or not (message ? 'requestId')
         or pg_catalog.jsonb_typeof(message->'requestId') <> 'string'
       else true
     end
  ),
  'knowledge_invalidation_trigger_count', (
    select count(*)
      from pg_catalog.pg_trigger t
      join pg_catalog.pg_class c on c.oid = t.tgrelid
      join pg_catalog.pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public'
       and c.relname = 'document_chunks'
       and t.tgname in (
         'document_chunks_invalidate_knowledge_insert',
         'document_chunks_invalidate_knowledge_delete',
         'document_chunks_invalidate_knowledge_update'
       )
       and not t.tgisinternal
  ),
  'anon_can_bump_knowledge_revision', has_function_privilege(
    'anon', 'public.bump_knowledge_revision(uuid)', 'EXECUTE'
  ),
  'service_can_bump_knowledge_revision', has_function_privilege(
    'service_role', 'public.bump_knowledge_revision(uuid)', 'EXECUTE'
  ),
  'pg_cron_extension', exists (
    select 1 from pg_catalog.pg_extension where extname = 'pg_cron'
  ),
  'pg_net_extension', exists (
    select 1 from pg_catalog.pg_extension where extname = 'pg_net'
  ),
  'chat_postprocess_cron_job', exists (
    select 1 from cron.job
     where jobname = 'snapbot-chat-postprocess-every-minute'
       and schedule = '* * * * *'
       and active
  ),
  'chat_postprocess_cron_command_embeds_runtime_values', exists (
    select 1 from cron.job
     where jobname = 'snapbot-chat-postprocess-every-minute'
       and (
         command ilike '%https://%'
         or command ilike '%bearer%'
         or command ilike '%vercel-protection%'
       )
  ),
  'chat_postprocess_vault_secret_names', (
    select count(*) from vault.secrets
     where name in (
       'snapbot_chat_postprocess_worker_url',
       'snapbot_chat_postprocess_worker_token',
       'snapbot_chat_postprocess_vercel_bypass'
     )
  ),
  'chat_postprocess_dead_letter_columns', (
    select count(*)
      from information_schema.columns
     where table_schema = 'public'
       and table_name = 'chat_request_results'
       and column_name in (
         'postprocess_dead_lettered_at',
         'postprocess_dead_letter_reason',
         'postprocess_defer_attempts'
       )
  ),
  'reservation_rls', (
    select relrowsecurity from pg_catalog.pg_class
     where oid = 'public.chat_request_reservations'::regclass
  ),
  'result_rls', (
    select relrowsecurity from pg_catalog.pg_class
     where oid = 'public.chat_request_results'::regclass
  ),
  'anon_can_read_reservations', has_table_privilege(
    'anon', 'public.chat_request_reservations', 'SELECT'
  ),
  'authenticated_can_read_reservations', has_table_privilege(
    'authenticated', 'public.chat_request_reservations', 'SELECT'
  ),
  'anon_can_read_results', has_table_privilege(
    'anon', 'public.chat_request_results', 'SELECT'
  ),
  'authenticated_can_read_results', has_table_privilege(
    'authenticated', 'public.chat_request_results', 'SELECT'
  ),
  'anon_can_read_chat_session_memory', has_table_privilege(
    'anon', 'public.chat_session_memory', 'SELECT'
  ),
  'authenticated_can_read_chat_session_memory', has_table_privilege(
    'authenticated', 'public.chat_session_memory', 'SELECT'
  ),
  'anon_can_read_dashboard_chat_sessions', has_table_privilege(
    'anon', 'public.dashboard_chat_sessions', 'SELECT'
  ),
  'authenticated_can_read_dashboard_chat_sessions', has_table_privilege(
    'authenticated', 'public.dashboard_chat_sessions', 'SELECT'
  ),
  'authenticated_can_insert_organizations', has_table_privilege(
    'authenticated', 'public.organizations', 'INSERT'
  ),
  'old_create_organization_rpc_exists', (
    to_regprocedure('public.create_organization(text,text)') is not null
  )) || jsonb_build_object(
  'authenticated_can_create_organization_for_user', has_function_privilege(
    'authenticated',
    'public.create_organization_for_user(uuid,text,text)',
    'EXECUTE'
  ),
  'service_can_create_organization_for_user', has_function_privilege(
    'service_role',
    'public.create_organization_for_user(uuid,text,text)',
    'EXECUTE'
  ),
  'authenticated_can_update_profiles_table', has_table_privilege(
    'authenticated', 'public.profiles', 'UPDATE'
  ),
  'authenticated_can_update_profile_full_name', has_column_privilege(
    'authenticated', 'public.profiles', 'full_name', 'UPDATE'
  ),
  'authenticated_can_update_profile_platform_role', has_column_privilege(
    'authenticated', 'public.profiles', 'platform_role', 'UPDATE'
  ),
  'anon_can_prepare_widget', has_function_privilege(
    'anon',
    'public.prepare_widget_chat(uuid,uuid,text,text,integer,uuid,uuid,text,text,integer,integer,integer)',
    'EXECUTE'
  ),
  'service_can_prepare_widget', has_function_privilege(
    'service_role',
    'public.prepare_widget_chat(uuid,uuid,text,text,integer,uuid,uuid,text,text,integer,integer,integer)',
    'EXECUTE'
  ),
  'anon_can_prepare_dashboard', has_function_privilege(
    'anon', 'public.prepare_dashboard_chat(uuid,uuid,uuid,integer)', 'EXECUTE'
  ),
  'service_can_prepare_dashboard', has_function_privilege(
    'service_role', 'public.prepare_dashboard_chat(uuid,uuid,uuid,integer)', 'EXECUTE'
  ),
  'anon_can_prepare_dashboard_with_session', has_function_privilege(
    'anon', 'public.prepare_dashboard_chat(uuid,uuid,uuid,uuid,integer)', 'EXECUTE'
  ),
  'service_can_prepare_dashboard_with_session', has_function_privilege(
    'service_role', 'public.prepare_dashboard_chat(uuid,uuid,uuid,uuid,integer)', 'EXECUTE'
  ),
  'anon_can_complete_chat', has_function_privilege(
    'anon', 'public.complete_chat_request(uuid,jsonb,jsonb)', 'EXECUTE'
  ),
  'service_can_complete_chat', has_function_privilege(
    'service_role', 'public.complete_chat_request(uuid,jsonb,jsonb)', 'EXECUTE'
  ),
  'anon_can_complete_chat_with_memory', has_function_privilege(
    'anon', 'public.complete_chat_request(uuid,jsonb,jsonb,jsonb)', 'EXECUTE'
  ),
  'service_can_complete_chat_with_memory', has_function_privilege(
    'service_role', 'public.complete_chat_request(uuid,jsonb,jsonb,jsonb)', 'EXECUTE'
  ),
  'anon_can_release_chat', has_function_privilege(
    'anon', 'public.release_chat_request(uuid,text)', 'EXECUTE'
  ),
  'service_can_release_chat', has_function_privilege(
    'service_role', 'public.release_chat_request(uuid,text)', 'EXECUTE'
  ),
  'anon_can_claim_postprocess', has_function_privilege(
    'anon', 'public.claim_chat_postprocess(integer)', 'EXECUTE'
  ),
  'service_can_claim_postprocess', has_function_privilege(
    'service_role', 'public.claim_chat_postprocess(integer)', 'EXECUTE'
  ),
  'anon_can_ack_postprocess', has_function_privilege(
    'anon', 'public.ack_chat_postprocess(bigint)', 'EXECUTE'
  ),
  'service_can_ack_postprocess', has_function_privilege(
    'service_role', 'public.ack_chat_postprocess(bigint)', 'EXECUTE'
  ),
  'anon_can_fail_postprocess', has_function_privilege(
    'anon', 'public.fail_chat_postprocess(bigint,text,integer)', 'EXECUTE'
  ),
  'service_can_fail_postprocess', has_function_privilege(
    'service_role', 'public.fail_chat_postprocess(bigint,text,integer)', 'EXECUTE'
  ),
  'anon_can_defer_postprocess', has_function_privilege(
    'anon', 'public.defer_chat_postprocess(bigint,text,integer)', 'EXECUTE'
  ),
  'service_can_defer_postprocess', has_function_privilege(
    'service_role', 'public.defer_chat_postprocess(bigint,text,integer)', 'EXECUTE'
  ),
  'anon_can_requeue_synthetic_qualification_postprocess', has_function_privilege(
    'anon',
    'public.requeue_synthetic_qualification_postprocess_dead_letters(uuid,uuid[])',
    'EXECUTE'
  ),
  'service_can_requeue_synthetic_qualification_postprocess', has_function_privilege(
    'service_role',
    'public.requeue_synthetic_qualification_postprocess_dead_letters(uuid,uuid[])',
    'EXECUTE'
  ),
  'anon_can_mark_postprocess_stage', has_function_privilege(
    'anon', 'public.mark_chat_postprocess_stage(uuid,text,boolean,text)', 'EXECUTE'
  ),
  'service_can_mark_postprocess_stage', has_function_privilege(
    'service_role', 'public.mark_chat_postprocess_stage(uuid,text,boolean,text)', 'EXECUTE'
  )) || jsonb_build_object(
  'anon_can_configure_postprocess_cron', has_function_privilege(
    'anon', 'public.configure_chat_postprocess_cron(text,text,text)', 'EXECUTE'
  ),
  'authenticated_can_configure_postprocess_cron', has_function_privilege(
    'authenticated', 'public.configure_chat_postprocess_cron(text,text,text)', 'EXECUTE'
  ),
  'service_can_configure_postprocess_cron', has_function_privilege(
    'service_role', 'public.configure_chat_postprocess_cron(text,text,text)', 'EXECUTE'
  ),
  'old_configure_postprocess_cron_signature_exists', (
    to_regprocedure('public.configure_chat_postprocess_cron(text,text)') is not null
  ),
  'anon_can_disable_postprocess_cron', has_function_privilege(
    'anon', 'public.disable_chat_postprocess_cron(boolean)', 'EXECUTE'
  ),
  'authenticated_can_disable_postprocess_cron', has_function_privilege(
    'authenticated', 'public.disable_chat_postprocess_cron(boolean)', 'EXECUTE'
  ),
  'service_can_disable_postprocess_cron', has_function_privilege(
    'service_role', 'public.disable_chat_postprocess_cron(boolean)', 'EXECUTE'
  ),
  'anon_can_read_postprocess_cron_status', has_function_privilege(
    'anon', 'public.get_chat_postprocess_cron_status()', 'EXECUTE'
  ),
  'authenticated_can_read_postprocess_cron_status', has_function_privilege(
    'authenticated', 'public.get_chat_postprocess_cron_status()', 'EXECUTE'
  ),
  'service_can_read_postprocess_cron_status', has_function_privilege(
    'service_role', 'public.get_chat_postprocess_cron_status()', 'EXECUTE'
  ),
  'private_dispatcher_service_exposure', has_function_privilege(
    'service_role', 'private.dispatch_chat_postprocess_worker()', 'EXECUTE'
  ),
  'private_reservation_cleanup_service_exposure', has_function_privilege(
    'service_role',
    'private.refund_expired_chat_reservations_global(integer)',
    'EXECUTE'
  ),
  'old_prepare_signature_exists', (
    to_regprocedure('public.prepare_widget_chat(uuid,text,uuid,integer)') is not null
  ),
  'chat_message_request_unique_index', exists (
    select 1 from pg_catalog.pg_indexes
     where schemaname = 'public'
       and indexname = 'chat_messages_request_type_unique'
  ),
  'one_session_in_flight_index', exists (
    select 1 from pg_catalog.pg_indexes
     where schemaname = 'public'
       and indexname = 'chat_request_reservations_one_session_in_flight'
  ),
  'expired_reservation_cleanup_index', exists (
    select 1 from pg_catalog.pg_indexes
     where schemaname = 'public'
       and indexname = 'chat_request_reservations_expired_cleanup_idx'
  ),
  'postprocess_dead_letter_index', exists (
    select 1 from pg_catalog.pg_indexes
     where schemaname = 'public'
       and indexname = 'chat_request_results_dead_lettered_idx'
  ),
  'qualification_request_unique_index', exists (
    select 1 from pg_catalog.pg_indexes
     where schemaname = 'public'
       and indexname = 'qualification_turns_request_unique'
  ),
  'retrieval_request_chunk_unique_index', exists (
    select 1 from pg_catalog.pg_indexes
     where schemaname = 'public'
       and indexname = 'chunk_retrieval_logs_request_chunk_unique'
  ),
  'kb_upload_browser_policies', (
    select count(*)
      from pg_catalog.pg_policies
     where schemaname = 'storage'
       and tablename = 'objects'
       and policyname in (
         'Authenticated users can read kb uploads',
         'Authenticated users can upload kb uploads',
         'Authenticated users can update kb uploads',
         'Authenticated users can delete kb uploads'
       )
  ),
  'anon_can_vector_search', has_function_privilege(
    'anon',
    'public.match_document_chunks(extensions.vector,uuid,integer,double precision,uuid)',
    'EXECUTE'
  ),
  'service_can_vector_search', has_function_privilege(
    'service_role',
    'public.match_document_chunks(extensions.vector,uuid,integer,double precision,uuid)',
    'EXECUTE'
  ),
  'anon_can_verify_widget_key', has_function_privilege(
    'anon', 'public.verify_widget_key(uuid,text)', 'EXECUTE'
  ),
  'service_can_verify_widget_key', has_function_privilege(
    'service_role', 'public.verify_widget_key(uuid,text)', 'EXECUTE'
  ),
  'anon_can_get_widget_config', has_function_privilege(
    'anon', 'public.get_widget_public_config(uuid,text)', 'EXECUTE'
  ),
  'service_can_get_widget_config', has_function_privilege(
    'service_role', 'public.get_widget_public_config(uuid,text)', 'EXECUTE'
  ),
  'platform_assistant_settings_rows', (
    select count(*) from public.platform_assistant_settings
  ),
  'anon_can_read_platform_assistant_settings', has_table_privilege(
    'anon', 'public.platform_assistant_settings', 'SELECT'
  ),
  'anon_can_read_org_assistant_settings', has_table_privilege(
    'anon', 'public.organization_assistant_settings', 'SELECT'
  ),
  'authenticated_can_load_assistant_settings', has_function_privilege(
    'authenticated', 'private.load_assistant_settings(uuid)', 'EXECUTE'
  ),
  'authenticated_can_prepare_widget_chat_with_memory', has_function_privilege(
    'authenticated',
    'private.prepare_widget_chat_with_memory(uuid,uuid,text,text,integer,uuid,uuid,text,text,integer,integer,integer)',
    'EXECUTE'
  ),
  'authenticated_can_prepare_dashboard_chat_base', has_function_privilege(
    'authenticated', 'private.prepare_dashboard_chat_base(uuid,uuid,uuid,integer)', 'EXECUTE'
  ),
  'platform_assistant_extended_columns', (
    select count(*) from information_schema.columns
     where table_schema = 'public'
       and table_name = 'platform_assistant_settings'
       and column_name in (
         'persona', 'messages', 'buying_intent_terms', 'contact_ask_skip_first_reply',
         'contact_ask_max_per_chat', 'retrieval_chunk_limit', 'retrieval_similarity_threshold'
       )
  ),
  'org_assistant_extended_columns', (
    select count(*) from information_schema.columns
     where table_schema = 'public'
       and table_name = 'organization_assistant_settings'
       and column_name in ('persona', 'messages')
  ),
  -- True until an admin edits these settings.
  'platform_assistant_new_columns_at_defaults', (
    select persona is null and messages = '{}'::jsonb and buying_intent_terms is null
       and contact_ask_skip_first_reply and contact_ask_max_per_chat = 1
       and retrieval_chunk_limit = 5 and retrieval_similarity_threshold = 0.50
      from public.platform_assistant_settings
  ),
  'anon_can_read_platform_assistant_messages', has_column_privilege(
    'anon', 'public.platform_assistant_settings', 'messages', 'SELECT'
  ),
  'anon_can_read_org_assistant_messages', has_column_privilege(
    'anon', 'public.organization_assistant_settings', 'messages', 'SELECT'
  ),
  'widget_open_animation_column', exists (
    select 1 from information_schema.columns
     where table_schema = 'public'
       and table_name = 'widget_settings'
       and column_name = 'open_animation'
  ),
  'lead_status_allows_whatsapp_initiated_only', (
    select pg_get_constraintdef(oid) like '%whatsapp_initiated%'
       and pg_get_constraintdef(oid) not like '%whatsapp_sent%'
      from pg_constraint
     where conname = 'visitor_profiles_lead_status_check'
  ),
  'org_contact_control_columns', (
    select count(*) from information_schema.columns
     where table_schema = 'public'
       and table_name = 'organization_assistant_settings'
       and column_name in ('primary_whatsapp', 'extra_contacts', 'contact_source')
  )
) as verification;
