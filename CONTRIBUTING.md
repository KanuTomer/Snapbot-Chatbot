# Contributing

Bug reports, ideas and pull requests are welcome. For a large change, open an
issue first so we can agree on the approach.

1. Set up the project with the [quick start](README.md#quick-start), using a
   development Supabase project, never production.
2. Create a branch and keep the change focused. Add or update tests for changed
   behaviour.
3. Run the checks CI runs: `npm test`, `npm run typecheck`, `npm run lint` and
   `npm run build`.
4. Open a pull request that says what changed, why, and how you checked it.

**Database changes:** add a new timestamped file in `supabase/migrations`; do
not edit one that has been released. Then update `types/database.ts` with
`npm run supabase:types`.

**Test data:** use made-up names, `example.com` addresses and synthetic content.
Never commit credentials, real conversations or customer details.

Contributions are licensed under the [MIT License](LICENSE).
