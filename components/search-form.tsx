"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function SearchForm({
  large = false,
  initialQuery = "",
}: {
  large?: boolean;
  initialQuery?: string;
}) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = query.trim();
    router.push(value ? `/search?q=${encodeURIComponent(value)}` : "/search");
  }

  return (
    <form className={`search-form${large ? " search-form-large" : ""}`} onSubmit={submit} role="search">
      <Search aria-hidden="true" size={large ? 21 : 18} />
      <input
        aria-label="Search photographs, tags, or photographers"
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search photographs, tags, places…"
        value={query}
      />
      <button className="search-submit" type="submit">Search</button>
    </form>
  );
}
