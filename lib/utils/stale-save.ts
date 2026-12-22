/**
 * Settings pages send the `updated_at` they loaded, exactly as the database
 * returned it. A save only applies while it still matches, so a page left
 * open in another tab can't overwrite newer values.
 */
export const STALE_SETTINGS_CODE = "changed_since_load";
export const STALE_SETTINGS_MESSAGE =
  "These settings were changed elsewhere since you opened this page. Reload to see the latest, then save again.";
