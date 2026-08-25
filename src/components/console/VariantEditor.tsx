"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Layers, Loader2, Plus, Trash2 } from "lucide-react";
import { ImageStrip, type StripImage } from "@/components/console/ImageStrip";
import { formatPaise } from "@/lib/pricing/cart-pricing";

export type VariantRow = {
  id?: string | null;
  name: string;
  value: string;
  deltaRupees: string;
  sku: string;
  stock: string;
  images: StripImage[];
  /** Committed stock, from the server. Editing it here would be a lie —
      variant stock moves through the ledger, like everything else. */
  reserved?: number;
  locked?: boolean;
};

/**
 * Options for one product: "Size: 500 g", "Size: 5 kg".
 *
 * A variant carries its own price difference, its own stock and its own
 * photographs. The price shown is always base + delta, computed live here so
 * the retailer sees the number the customer will see rather than doing the
 * arithmetic in their head.
 */
export function VariantEditor({
  productId,
  basePricePaise,
  initialVariants,
  initialImages,
}: {
  productId: string;
  basePricePaise: number;
  initialVariants: VariantRow[];
  initialImages: StripImage[];
}) {
  const router = useRouter();
  const [images, setImages] = useState<StripImage[]>(initialImages);
  const [rows, setRows] = useState<VariantRow[]>(initialVariants);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const update = (index: number, patch: Partial<VariantRow>) =>
    setRows((rs) => rs.map((r, i) => (i === index ? { ...r, ...patch } : r)));

  const add = () =>
    setRows((rs) => [
      ...rs,
      {
        // Reuse the option name already in play — a product almost never mixes
        // "Size" and "Colour" on its first two rows.
        name: rs[0]?.name || "Size",
        value: "",
        deltaRupees: "0",
        sku: "",
        stock: "0",
        images: [],
      },
    ]);

  const save = async () => {
    setBusy(true);
    setError(null);
    setSaved(false);

    const response = await fetch(`/api/products/${productId}/variants`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        images,
        variants: rows.map((row) => ({
          id: row.id ?? null,
          name: row.name,
          value: row.value,
          priceDeltaPaise: Math.round(Number(row.deltaRupees || 0) * 100),
          sku: row.sku || null,
          stock: Number(row.stock || 0),
          images: row.images,
        })),
      }),
    });

    const result = await response.json().catch(() => null);
    setBusy(false);

    if (!response.ok) {
      const details = result?.error?.details;
      setError(
        Array.isArray(details)
          ? details.map((d: { field: string; message: string }) => d.message).join(" ")
          : result?.error?.message ?? "Those options didn't save.",
      );
      return;
    }

    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    router.refresh();
  };

  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Layers size={16} style={{ color: "var(--ink-faint)" }} />
        <h2 className="text-[1.0625rem]">Options and photos</h2>
        <span className="num text-xs" style={{ color: "var(--ink-faint)" }}>
          {rows.length} {rows.length === 1 ? "option" : "options"}
        </span>
      </div>

      <div className="mt-4">
        <ImageStrip
          images={images}
          onChange={setImages}
          label="Product photos"
          hint="Shown for every option. The first is the one on the card, in the basket and on the order."
        />
      </div>

      <div className="rule-fade my-5" />

      {rows.length === 0 ? (
        <p className="text-[0.8125rem]" style={{ color: "var(--ink-muted)" }}>
          No options — this product sells as a single line, with the stock and price above.
          Add one if it comes in sizes, weights or flavours.
        </p>
      ) : (
        <div className="space-y-4">
          {rows.map((row, index) => {
            const delta = Math.round(Number(row.deltaRupees || 0) * 100);
            return (
              <div
                key={row.id ?? `new-${index}`}
                className="rounded-[var(--radius)] border p-4"
                style={{ borderColor: "var(--line-strong)", background: "var(--paper-sunken)" }}
              >
                <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
                  <div>
                    <label className="label">Option</label>
                    <input
                      className="input h-9 text-sm" maxLength={40} placeholder="Size"
                      value={row.name}
                      onChange={(e) => update(index, { name: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="label">Value</label>
                    <input
                      className="input h-9 text-sm" maxLength={40} placeholder="500 g"
                      value={row.value}
                      onChange={(e) => update(index, { value: e.target.value })}
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ color: "var(--alert)" }}
                      onClick={() => setRows((rs) => rs.filter((_, i) => i !== index))}
                      title={
                        row.locked
                          ? "This option has been ordered — removing it hides it, keeping past orders intact"
                          : "Remove this option"
                      }
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="label">Price difference (₹)</label>
                    <input
                      className="input num h-9 text-sm" type="number" step="0.01"
                      value={row.deltaRupees}
                      onChange={(e) => update(index, { deltaRupees: e.target.value })}
                    />
                    <span className="num mt-1 block text-[0.6875rem]" style={{ color: "var(--fresh)" }}>
                      sells at {formatPaise(basePricePaise + delta)}
                    </span>
                  </div>
                  <div>
                    <label className="label">
                      {row.id ? "Stock" : "Opening stock"}
                    </label>
                    <input
                      className="input num h-9 text-sm" type="number" min="0" step="1"
                      value={row.stock}
                      disabled={Boolean(row.id)}
                      onChange={(e) => update(index, { stock: e.target.value })}
                    />
                    {row.id && (
                      <span className="mt-1 block text-[0.6875rem]" style={{ color: "var(--ink-faint)" }}>
                        Adjust from the catalogue, so it hits the ledger
                        {row.reserved ? ` · ${row.reserved} reserved` : ""}
                      </span>
                    )}
                  </div>
                  <div>
                    <label className="label">SKU</label>
                    <input
                      className="input num h-9 text-sm" maxLength={40}
                      value={row.sku}
                      onChange={(e) => update(index, { sku: e.target.value })}
                    />
                  </div>
                </div>

                <div className="mt-3">
                  <ImageStrip
                    images={row.images}
                    onChange={(next) => update(index, { images: next })}
                    max={6}
                    label="Photos for this option"
                    hint="Optional. Shown only while this option is selected."
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-secondary btn-sm" onClick={add}>
          <Plus size={14} /> Add an option
        </button>

        <button
          type="button"
          className="btn btn-primary btn-sm press"
          onClick={save}
          disabled={busy}
        >
          {busy ? <Loader2 size={14} className="animate-spin" />
            : saved ? <Check size={14} /> : null}
          {busy ? "Saving…" : saved ? "Saved" : "Save options and photos"}
        </button>
      </div>

      {error && <p className="field-error" role="alert">{error}</p>}
    </section>
  );
}
