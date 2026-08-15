-- The validator calls private normalization helpers. Run this immutable,
-- side-effect-free boolean function as its owner so API roles need no execute
-- permission on the rest of the private helper graph.
alter function private.widget_origin_patterns_valid(text[]) security definer;
alter function private.widget_origin_patterns_valid(text[]) set search_path = '';
