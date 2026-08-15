/** PostgreSQL pgvector text input accepted by PostgREST and generated types. */
export function toPgVector(values: number[]): string {
  return `[${values.join(",")}]`;
}
