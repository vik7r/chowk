"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2, Search, Store as StoreIcon, Package } from "lucide-react";
import { cn } from "@/lib/utils/cn";

type Suggestion = {
  products: { id: string; name: string; slug: string; store: { slug: string; name: string } }[];
  stores: { id: string; name: string; slug: string }[];
};

/**
 * Typeahead over products and shops.
 *
 * Debounced at 180ms and every in-flight request is aborted when the next
 * keystroke lands, so a fast typist can't race an early response back over a
 * later one — the classic autocomplete bug where results flicker backwards.
 */
export function SearchBar({ className, autoFocus = false }: { className?: string; autoFocus?: boolean }) {
  const router = useRouter();
  const [term, setTerm] = useState("");
  const [results, setResults] = useState<Suggestion | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (term.trim().length < 2) {
      setResults(null);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const response = await fetch(
          `/api/products/search?q=${encodeURIComponent(term)}&perPage=5`,
          { signal: controller.signal },
        );
        const body = await response.json();
        const products = (body?.data?.products ?? []).slice(0, 5);
        setResults({
          products,
          stores: dedupeStores(products),
        });
      } catch {
        // Aborted or offline — leave whatever was on screen alone.
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [term]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (!boxRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!term.trim()) return;
    setOpen(false);
    router.push(`/search?q=${encodeURIComponent(term.trim())}`);
  };

  const hasResults = (results?.products.length ?? 0) > 0;

  return (
    <div ref={boxRef} className={cn("relative", className)}>
      <form onSubmit={submit}>
        <div className="relative">
          <Search
            size={16}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"
            style={{ color: "var(--ink-faint)" }}
          />
          <input
            className="input pl-10 pr-10"
            placeholder="Search shops and products…"
            value={term}
            autoFocus={autoFocus}
            onChange={(e) => { setTerm(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
            aria-label="Search shops and products"
            autoComplete="off"
          />
          {loading && (
            <Loader2
              size={15}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 animate-spin"
              style={{ color: "var(--ink-faint)" }}
            />
          )}
        </div>
      </form>

      {open && term.trim().length >= 2 && (
        <div
          className="glass rise absolute left-0 right-0 top-[calc(100%+0.5rem)] z-50 overflow-hidden p-1.5"
          style={{ boxShadow: "var(--elev-4)" }}
        >
          {!hasResults && !loading && (
            <p className="px-3 py-6 text-center text-sm" style={{ color: "var(--ink-muted)" }}>
              Nothing matched <span className="font-medium">{term}</span>.
              <br />
              <span className="text-[0.8125rem]">Spelling is forgiven — try fewer letters.</span>
            </p>
          )}

          {hasResults && (
            <>
              <p className="eyebrow px-3 pb-1 pt-1.5">Products</p>
              {results!.products.map((product) => (
                <Link
                  key={product.id}
                  href={`/store/${product.store.slug}?highlight=${product.id}`}
                  className="side-link"
                  onClick={() => setOpen(false)}
                >
                  <Package size={15} style={{ color: "var(--ink-faint)" }} />
                  <span className="min-w-0 flex-1 truncate">{product.name}</span>
                  <span className="truncate text-xs" style={{ color: "var(--ink-faint)" }}>
                    {product.store.name}
                  </span>
                </Link>
              ))}

              {results!.stores.length > 0 && (
                <>
                  <div className="rule-fade my-1.5" />
                  <p className="eyebrow px-3 pb-1">Shops</p>
                  {results!.stores.map((store) => (
                    <Link
                      key={store.id}
                      href={`/store/${store.slug}`}
                      className="side-link"
                      onClick={() => setOpen(false)}
                    >
                      <StoreIcon size={15} style={{ color: "var(--ink-faint)" }} />
                      {store.name}
                    </Link>
                  ))}
                </>
              )}

              <div className="rule-fade my-1.5" />
              <button type="button" onClick={submit} className="side-link w-full font-medium" style={{ color: "var(--signal)" }}>
                <Search size={15} />
                See all results for “{term}”
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** The same shop backs several hits; the shop list should still show it once. */
function dedupeStores(products: Suggestion["products"]) {
  const seen = new Map<string, { id: string; name: string; slug: string }>();
  for (const product of products) {
    if (!seen.has(product.store.slug)) {
      seen.set(product.store.slug, {
        id: product.store.slug,
        name: product.store.name,
        slug: product.store.slug,
      });
    }
  }
  return [...seen.values()].slice(0, 3);
}
