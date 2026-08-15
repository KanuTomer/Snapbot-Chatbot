"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";

import { orgKnowledgeHref } from "@/lib/knowledge/org-knowledge-href";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type KnowledgeSearchFormProps = {
  basePath?: string;
  orgId?: string;
  initialQuery?: string;
};

export function KnowledgeSearchForm(props: KnowledgeSearchFormProps) {
  const resetKey = `${props.basePath ?? "/knowledge"}:${props.orgId ?? ""}:${
    props.initialQuery ?? ""
  }`;

  return <KnowledgeSearchFormFields key={resetKey} {...props} />;
}

function KnowledgeSearchFormFields({
  basePath = "/knowledge",
  orgId,
  initialQuery = "",
}: KnowledgeSearchFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(initialQuery);

  function navigate(nextQuery: string) {
    if (orgId) {
      router.push(orgKnowledgeHref(orgId, nextQuery));
      return;
    }

    const trimmedQuery = nextQuery.trim();
    const params = new URLSearchParams(searchParams.toString());

    if (trimmedQuery) {
      params.set("query", trimmedQuery);
    } else {
      params.delete("query");
    }

    const queryString = params.toString();
    router.push(queryString ? `${basePath}?${queryString}` : basePath);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    navigate(query);
  }

  function handleClear() {
    setQuery("");
    navigate("");
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2 sm:flex-row">
      <div className="relative flex-1">
        <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          name="query"
          type="search"
          placeholder="Search by title, URL, or content..."
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="pl-9"
        />
      </div>
      <div className="flex gap-2">
        <Button type="submit">Search</Button>
        {initialQuery && (
          <Button type="button" variant="outline" onClick={handleClear}>
            Clear
          </Button>
        )}
      </div>
    </form>
  );
}
