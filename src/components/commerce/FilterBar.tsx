"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useCallback } from "react";
import { SlidersHorizontal, X } from "lucide-react";

type Option = { label: string; value: string };

/**
 * Filters live in the URL, not in component state.
 *
 * That is deliberate: a filtered view is then something you can bookmark, send
 * to someone, or reach with the Back button, and the server component below
 * can render it directly without a client round trip.
 */
export function FilterBar({
  categories,
  sorts,
  showToggles = true,
}: {
  categories: Option[];
  sorts: Option[];
  showToggles?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const set = useCallback(
    (key: string, value: string | null) => {
      const next = new URLSearchParams(params.toString());
      if (value === null || value === "" || next.get(key) === value) next.delete(key);
      else next.set(key, value);
      next.delete("page");
      router.push(`${pathname}?${next.toString()}`, { scroll: false });
    },
    [params, pathname, router],
  );

  const category = params.get("category");
  const sort = params.get("sort") ?? sorts[0]?.value;
  const openNow = params.get("open") === "1";
  const offers = params.get("offers") === "1";
  const dirty = Boolean(category || openNow || offers || params.get("sort"));

  return (
    <div className="flex flex-wrap items-center gap-2">
      {showToggles && (
        <>
          <button
            type="button"
            className="chip"
            data-active={openNow ? "true" : undefined}
            onClick={() => set("open", openNow ? null : "1")}
          >
            Open now
          </button>
          <button
            type="button"
            className="chip"
            data-active={offers ? "true" : undefined}
            onClick={() => set("offers", offers ? null : "1")}
          >
            Has an offer
          </button>
          <span className="mx-0.5 h-5 w-px" style={{ background: "var(--line-strong)" }} aria-hidden />
        </>
      )}

      {categories.map((option) => (
        <button
          key={option.value}
          type="button"
          className="chip"
          data-active={category === option.value ? "true" : undefined}
          onClick={() => set("category", option.value)}
        >
          {option.label}
        </button>
      ))}

      <div className="ml-auto flex items-center gap-2">
        {dirty && (
          <button
            type="button"
            className="chip"
            onClick={() => router.push(pathname, { scroll: false })}
          >
            <X size={13} /> Clear
          </button>
        )}

        <label className="flex items-center gap-1.5">
          <SlidersHorizontal size={14} style={{ color: "var(--ink-faint)" }} />
          <span className="sr-only">Sort by</span>
          <select
            className="select h-9 w-auto text-[0.8125rem]"
            value={sort}
            onChange={(event) => set("sort", event.target.value)}
          >
            {sorts.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}
