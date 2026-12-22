export type ModelOption = {
  id: string;
  displayName: string;
  chat: boolean;
  /** YYYY-MM-DD, when the provider has announced its retirement. */
  shutdownDate?: string;
};

export type ModelGroup = { label: "Recommended" | "Other"; items: ModelOption[] };

/**
 * The picker's list: priced models under Recommended, the rest under Other.
 * Models that can't chat stay hidden unless asked for, and the saved model
 * stays selectable even if the key no longer lists it, or it's a hidden one.
 */
export function groupModelOptions(
  models: ModelOption[],
  pricedIds: ReadonlySet<string>,
  { value, query, showAll }: { value: string; query: string; showAll: boolean }
): ModelGroup[] {
  const needle = query.trim().toLowerCase();
  const visible = models.filter(
    (model) =>
      (showAll || model.chat) &&
      (!needle ||
        model.id.toLowerCase().includes(needle) ||
        model.displayName.toLowerCase().includes(needle))
  );
  if (
    value &&
    value.toLowerCase().includes(needle) &&
    !visible.some((model) => model.id === value)
  ) {
    visible.unshift(
      models.find((model) => model.id === value) ?? { id: value, displayName: value, chat: true }
    );
  }

  const groups: ModelGroup[] = [
    { label: "Recommended", items: visible.filter((model) => pricedIds.has(model.id)) },
    { label: "Other", items: visible.filter((model) => !pricedIds.has(model.id)) },
  ];
  return groups.filter((group) => group.items.length > 0);
}
