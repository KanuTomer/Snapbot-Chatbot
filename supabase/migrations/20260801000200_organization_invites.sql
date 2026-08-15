-- Apply in Supabase SQL editor
CREATE TYPE invite_status AS ENUM ('pending', 'accepted', 'declined', 'expired');

CREATE TABLE organization_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email text NOT NULL,
  role organization_role NOT NULL DEFAULT 'member',
  token text NOT NULL UNIQUE,
  invited_by uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  status invite_status NOT NULL DEFAULT 'pending',
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX organization_invites_org_id_idx ON organization_invites(organization_id);
CREATE INDEX organization_invites_token_idx ON organization_invites(token);
CREATE INDEX organization_invites_email_idx ON organization_invites(email);

ALTER TABLE organization_invites ENABLE ROW LEVEL SECURITY;
