import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getProductDetail, relatedProducts } from "@/server/services/storefront";
import { currentLocation } from "@/lib/location/current";
import { ProductDetail } from "@/components/commerce/ProductDetail";
import { ProductCard } from "@/components/commerce/ProductCard";
import { Reveal } from "@/components/ui/Motion";

export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string; product: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug, product } = await params;
  const centre = await currentLocation();
  const found = await getProductDetail(slug, product, centre).catch(() => null);

  return found
    ? {
        title: found.name,
        description:
          found.seoDescription ??
          found.description ??
          `${found.name} from ${found.store.name}, delivered from your street.`,
      }
    : { title: "Product" };
}

export default async function ProductPage({ params }: { params: Params }) {
  const { slug, product: productSlug } = await params;
  const centre = await currentLocation();

  const product = await getProductDetail(slug, productSlug, centre).catch(() => null);
  if (!product) notFound();

  const related = await relatedProducts(product.storeId, product.id);

  return (
    <div className="mx-auto max-w-shell px-4 py-8 sm:px-6">
      <Link href={`/store/${slug}`} className="btn btn-ghost btn-sm -ml-2 mb-5">
        <ArrowLeft size={15} /> {product.store.name}
      </Link>

      <ProductDetail
        product={{
          id: product.id,
          name: product.name,
          brand: product.brand,
          description: product.description,
          unitLabel: product.unitLabel,
          pricePaise: product.pricePaise,
          comparePaise: product.comparePaise,
          taxRateBps: product.taxRateBps,
          iconEmoji: product.iconEmoji,
          availableStock: product.availableStock,
          images: product.images.map((i) => ({ objectKey: i.objectKey })),
          category: product.category,
          variants: product.variants.map((v) => ({
            id: v.id,
            name: v.name,
            value: v.value,
            priceDeltaPaise: v.priceDeltaPaise,
            availableStock: v.availableStock,
            images: v.images.map((i) => ({ objectKey: i.objectKey })),
          })),
        }}
        storeSlug={product.store.slug}
        storeName={product.store.name}
        deliversToYou={product.servesYou}
        etaMins={product.etaMins}
      />

      {related.length > 0 && (
        <Reveal as="section" className="mt-16">
          <div className="flex items-end justify-between gap-3">
            <div>
              <span className="eyebrow">Same counter</span>
              <h2 className="mt-1 text-[1.25rem]">More from {product.store.name}</h2>
            </div>
            <Link href={`/store/${slug}`} className="btn btn-secondary btn-sm">
              See the whole shelf
            </Link>
          </div>
          <div className="rule-fade mt-3" />

          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
            {related.map((item, index) => (
              <Reveal key={item.id} delay={Math.min(index, 5) * 40}>
                <ProductCard product={item} storeSlug={slug} />
              </Reveal>
            ))}
          </div>
        </Reveal>
      )}
    </div>
  );
}
