ALTER TABLE user_api_keys
  ADD COLUMN IF NOT EXISTS chat_model text;
