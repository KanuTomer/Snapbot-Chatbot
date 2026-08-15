-- Public buckets can serve objects without a SELECT policy. Removing these
-- broad policies prevents clients from listing or mutating arbitrary paths;
-- the authorized application route performs writes with the service role.
drop policy if exists "Public read widget icons" on storage.objects;
drop policy if exists "Org admins can upload widget icons" on storage.objects;
drop policy if exists "Org admins can update widget icons" on storage.objects;
drop policy if exists "Org admins can delete widget icons" on storage.objects;
