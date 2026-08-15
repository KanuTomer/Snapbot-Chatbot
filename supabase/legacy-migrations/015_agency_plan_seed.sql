-- Ensure agency plan has feature flags enabled (adjust numeric limits in admin as needed)
update public.plans
set
  allow_white_label = true,
  allow_api_access = true,
  allow_managed_api = true,
  allow_custom_api = false
where slug = 'agency';
