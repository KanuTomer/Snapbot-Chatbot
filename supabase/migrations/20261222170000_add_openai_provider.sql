-- OpenAI as an alternative to Gemini. A new enum value can't be used in the
-- transaction that adds it, so everything that relies on it is in the next file.
alter type public.api_provider add value if not exists 'openai';
