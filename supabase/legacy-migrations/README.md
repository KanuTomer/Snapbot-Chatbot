# Legacy migration archive

These SQL files are preserved as a read-only audit record of the pre-normalized
SnapBot schema history. They are **not** the migration source for a new
installation and must not be applied alongside the canonical chain.

For every new or existing Supabase project, use the uniquely timestamped files
in [`../migrations`](../migrations). They contain the dependency-ordered schema
history, security fixes, streaming-chat pipeline, queue support, and current
privileged-function grants.

The archive remains in the repository so maintainers can trace older names and
review how the normalized migration chain was derived. Do not edit, reorder, or
run these files as part of normal deployment.
