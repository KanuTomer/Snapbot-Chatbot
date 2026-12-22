-- OpenAI projects are indexed with the large embedding model, which matches
-- Hindi questions to English content far better than the small one.
insert into public.ai_model_prices (model, input_usd_per_million, output_usd_per_million, source)
values ('text-embedding-3-large', 0.13, 0, 'OpenAI pricing, 22 Dec 2026')
on conflict (model) do nothing;

delete from public.ai_model_prices where model = 'text-embedding-3-small';
