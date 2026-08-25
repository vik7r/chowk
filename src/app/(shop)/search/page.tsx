import Link from "next/link";
import type { Metadata } from "next";
import { Search as SearchIcon, SlidersHorizontal } from "lucide-react";
import { searchProducts } from "@/server/services/discovery";
import { listCategories } from "@/server/services/storefront";
import { currentLocation } from "@/lib/location/current";
import { ProductCard } from "@/components/commerce/ProductCard";
import { FilterBar } from "@/components/commerce/FilterBar";
import { SearchBar } from "@/components/chrome/SearchBar";
import { Reveal } from "@/components/ui/Motion";
import { EmptyState } from "@/components/ui/EmptyState";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Search" };

const SORTS = [
  { label: "Most relevant", value: "relevance" },
  { label: "Price: low to high", value: "price_asc" },
  { label: "Price: high to low", value: "price_desc" },
  { label: "Best rated", value: "rating" },
];

const PRICE_BANDS = [
  { label: "Under ₹50", min: 0, max: 5_000 },
  { label: "₹50 – ₹150", min: 5_000, max: 15_000 },
  { label: "₹150 – ₹500", min: 15_000, max: 50_000 },
  { label: "Over ₹500", min: 50_000, max: undefined },
];

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const centre = await currentLocation();
  const term = params.q?.trim() ?? "";
  const page = Math.max(Number(params.page ?? 1) || 1, 1);
  const band = PRICE_BANDS.find((b) => b.label === params.price);

  const [results, categories] = await Promise.all([
    searchProducts({
      term,
      centre,
      radiusKm: 12,
      categorySlug: params.category,
      minPricePaise: band?.min,
      maxPricePaise: band?.max,
      sort: (params.sort as "relevance" | undefined) ?? "relevance",
      page,
      perPage: 24,
    }),
    listCategories(),
  ]);

  // A one-hit search leaves most of the grid empty. Rather than pad it with
  // whitespace, offer what the shops nearby actually stock — the same data
  // the home page ranks, minus anything already on screen.
  const sparse = results.products.length < 4 && page === 1;
  const suggestions = sparse
    ? (await searchProducts({ term: "", centre, radiusKm: 12, perPage: 12, sort: "rating" }))
        .products.filter((p) => !results.products.some((hit) => hit.id === p.id))
        .slice(0, 8)
    : [];

  const buildHref = (overrides: Record<string, string | undefined>) => {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries({ ...params, ...overrides })) {
      if (value) next.set(key, value);
    }
    return `/search?${next.toString()}`;
  };

  return (
    <div className="mx-auto max-w-shell px-4 py-10 sm:px-6">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <span className="eyebrow">Across every shop near {centre.label}</span>
          <h1 className="mt-1.5 text-[2rem] leading-tight">
            {term ? (
              <>
                Results for <span className="text-gradient">{term}</span>
              </>
            ) : (
              "Everything on the lane"
            )}
          </h1>
          <p className="num mt-1.5 text-sm" style={{ color: "var(--ink-muted)" }}>
            {results.products.length === 0 ? "No" : results.products.length} products
            {results.hasMore ? " on this page" : ""}
            {term ? " · spelling forgiven" : ""}
          </p>
        </div>

        <SearchBar className="w-full lg:max-w-sm" />
      </div>

      <div className="mt-7 grid gap-8 lg:grid-cols-[14rem_1fr]">
        {/* Sidebar filters. Real links, so every filtered view is shareable. */}
        <aside className="hidden lg:block">
          <div className="sticky top-[calc(var(--header-h)+1.5rem)] space-y-5">
            <div className="card p-2">
              <p className="eyebrow flex items-center gap-1.5 px-2.5 py-1.5">
                <SlidersHorizontal size={12} /> Category
              </p>
              <Link href={buildHref({ category: undefined })} className="side-link"
                    data-active={!params.category ? "true" : undefined}>
                All categories
              </Link>
              {categories.map((category) => (
                <Link
                  key={category.id}
                  href={buildHref({ category: category.slug })}
                  className="side-link"
                  data-active={params.category === category.slug ? "true" : undefined}
                >
                  <span aria-hidden>{category.icon ?? "•"}</span>
                  <span className="truncate">{category.name}</span>
                  <span className="num ml-auto text-xs">{category._count.products}</span>
                </Link>
              ))}
            </div>

            <div className="card p-2">
              <p className="eyebrow px-2.5 py-1.5">Price</p>
              <Link href={buildHref({ price: undefined })} className="side-link"
                    data-active={!params.price ? "true" : undefined}>
                Any price
              </Link>
              {PRICE_BANDS.map((option) => (
                <Link
                  key={option.label}
                  href={buildHref({ price: option.label })}
                  className="side-link"
                  data-active={params.price === option.label ? "true" : undefined}
                >
                  {option.label}
                </Link>
              ))}
            </div>

            <div className="card p-4">
              <p className="eyebrow">How search works</p>
              <p className="mt-2 text-[0.8125rem] leading-relaxed" style={{ color: "var(--ink-muted)" }}>
                Names, brands and descriptions are matched exactly, then again by
                trigram similarity — so <span className="num">buter</span> still
                finds Amul Butter. Only shops that reach your pin are searched.
              </p>
            </div>
          </div>
        </aside>

        <div className="min-w-0">
          <div className="lg:hidden">
            <FilterBar
              categories={categories.map((c) => ({ label: c.name, value: c.slug }))}
              sorts={SORTS}
              showToggles={false}
            />
          </div>

          <div className="mb-5 hidden items-center justify-end lg:flex">
            <FilterBar categories={[]} sorts={SORTS} showToggles={false} />
          </div>

          {results.products.length === 0 ? (
            <div className="card">
              <EmptyState
                icon={<SearchIcon size={22} />}
                title={term ? `Nothing matched “${term}”` : "No products here"}
                description="Try fewer words, a different category, or widen the price range."
                action={{ label: "Clear filters", href: "/search" }}
              />
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
                {results.products.map((product, index) => (
                  <Reveal key={product.id} delay={Math.min(index, 8) * 35}>
                    <ProductCard product={product} showStore />
                  </Reveal>
                ))}
              </div>

              {suggestions.length > 0 && (
                <section className="mt-12">
                  <div className="flex items-end justify-between gap-3">
                    <div>
                      <span className="eyebrow">While you&apos;re here</span>
                      <h2 className="mt-1 text-[1.25rem]">Popular near {centre.label}</h2>
                    </div>
                    <span className="num text-xs" style={{ color: "var(--ink-faint)" }}>
                      {suggestions.length} picks
                    </span>
                  </div>
                  <div className="rule-fade mt-3" />

                  <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
                    {suggestions.map((product, index) => (
                      <Reveal key={product.id} delay={Math.min(index, 6) * 35}>
                        <ProductCard product={product} showStore />
                      </Reveal>
                    ))}
                  </div>
                </section>
              )}

              {(page > 1 || results.hasMore) && (
                <nav className="mt-9 flex items-center justify-center gap-3">
                  {page > 1 && (
                    <Link href={buildHref({ page: String(page - 1) })} className="btn btn-secondary">
                      Previous
                    </Link>
                  )}
                  <span className="num text-sm" style={{ color: "var(--ink-muted)" }}>
                    Page {page}
                  </span>
                  {results.hasMore && (
                    <Link href={buildHref({ page: String(page + 1) })} className="btn btn-secondary">
                      Next
                    </Link>
                  )}
                </nav>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
