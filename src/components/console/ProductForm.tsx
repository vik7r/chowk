"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ImagePlus, Loader2, Trash2, X } from "lucide-react";
import { ICON_CHOICES, productIcon, productTint } from "@/lib/catalogue/icon";

type Category = { id: string; name: string };
type Store = { id: string; name: string };

export type ProductDraft = {
  id?: string;
  storeId: string;
  name: string;
  brand: string;
  description: string;
  categoryId: string;
  iconEmoji: string | null;
  imageKey: string | null;
  rupees: string;
  compareRupees: string;
  unitLabel: string;
  taxPercent: string;
  sku: string;
  stock: string;
  lowStockAt: string;
  isActive: boolean;
};

/**
 * The one form behind "list a product" and "edit a product".
 *
 * Prices are typed in rupees and converted to integer paise here, at the only
 * boundary where a rupee string is allowed to exist. Everything past this
 * point — request body, service, database, docket — is paise.
 */
export function ProductForm({
  draft,
  stores,
  categories,
  mode,
}: {
  draft: ProductDraft;
  stores: Store[];
  categories: Category[];
  mode: "create" | "edit";
}) {
  const router = useRouter();
  const [form, setForm] = useState(draft);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pickerOpen, setPickerOpen] = useState(false);

  const set = <K extends keyof ProductDraft>(key: K, value: ProductDraft[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const toPaise = (rupees: string) => Math.round(Number(rupees || 0) * 100);

  const upload = async (file: File) => {
    setUploading(true);
    setError(null);
    const body = new FormData();
    body.append("file", file);

    const response = await fetch("/api/uploads", { method: "POST", body });
    const payload = await response.json().catch(() => null);
    setUploading(false);

    if (!response.ok) {
      setError(payload?.error?.message ?? "That image didn't upload.");
      return;
    }
    set("imageKey", payload.data.objectKey);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setFieldErrors({});

    const payload = {
      ...(mode === "create" ? { storeId: form.storeId } : {}),
      name: form.name,
      brand: form.brand,
      description: form.description,
      categoryId: form.categoryId,
      iconEmoji: form.iconEmoji,
      pricePaise: toPaise(form.rupees),
      comparePaise: form.compareRupees ? toPaise(form.compareRupees) : null,
      taxRateBps: Math.round(Number(form.taxPercent || 0) * 100),
      unitLabel: form.unitLabel || "unit",
      sku: form.sku,
      isActive: form.isActive,
      lowStockAt: Number(form.lowStockAt || 0),
      ...(mode === "create"
        ? {
            stock: Number(form.stock || 0),
            images: form.imageKey ? [{ objectKey: form.imageKey }] : [],
          }
        : {}),
    };

    const response = await fetch(
      mode === "create" ? "/api/products" : `/api/products/${form.id}`,
      {
        method: mode === "create" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
    );

    const result = await response.json().catch(() => null);

    if (!response.ok) {
      setBusy(false);
      const details = result?.error?.details;
      if (Array.isArray(details)) {
        setFieldErrors(
          Object.fromEntries(details.map((d: { field: string; message: string }) => [d.field, d.message])),
        );
        setError("Check the highlighted fields.");
      } else {
        setError(result?.error?.message ?? "That didn't save.");
      }
      return;
    }

    router.push("/dashboard/products");
    router.refresh();
  };

  const previewProduct = {
    id: form.id ?? "preview",
    name: form.name || "New product",
    brand: form.brand,
    iconEmoji: form.iconEmoji,
  };

  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[1fr_19rem]" noValidate>
      <div className="space-y-5">
        {/* ------------------------------------------------------- identity */}
        <section className="card p-5">
          <h2 className="text-[1.0625rem]">What is it?</h2>

          <div className="mt-4 space-y-4">
            <div>
              <label className="label" htmlFor="name">Product name</label>
              <input
                id="name" className="input" required maxLength={120}
                placeholder="Amul Butter"
                value={form.name}
                aria-invalid={Boolean(fieldErrors.name)}
                onChange={(e) => set("name", e.target.value)}
              />
              {fieldErrors.name && <span className="field-error">{fieldErrors.name}</span>}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="brand">Brand</label>
                <input
                  id="brand" className="input" maxLength={60} placeholder="Amul"
                  value={form.brand} onChange={(e) => set("brand", e.target.value)}
                />
              </div>
              <div>
                <label className="label" htmlFor="category">Category</label>
                <select
                  id="category" className="select" required
                  value={form.categoryId} onChange={(e) => set("categoryId", e.target.value)}
                >
                  <option value="" disabled>Choose one</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                {fieldErrors.categoryId && <span className="field-error">{fieldErrors.categoryId}</span>}
              </div>
            </div>

            {mode === "create" && stores.length > 1 && (
              <div>
                <label className="label" htmlFor="store">Which shop?</label>
                <select
                  id="store" className="select" required
                  value={form.storeId} onChange={(e) => set("storeId", e.target.value)}
                >
                  {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
            )}

            <div>
              <label className="label" htmlFor="description">Description</label>
              <textarea
                id="description" className="textarea" rows={3} maxLength={2000}
                placeholder="What it is, what size, why someone would pick it."
                value={form.description} onChange={(e) => set("description", e.target.value)}
              />
            </div>
          </div>
        </section>

        {/* --------------------------------------------------------- pricing */}
        <section className="card p-5">
          <h2 className="text-[1.0625rem]">Price and unit</h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="price">Selling price (₹)</label>
              <input
                id="price" className="input num" required inputMode="decimal"
                type="number" min="0.01" step="0.01" placeholder="62.00"
                value={form.rupees}
                aria-invalid={Boolean(fieldErrors.pricePaise)}
                onChange={(e) => set("rupees", e.target.value)}
              />
              {fieldErrors.pricePaise && <span className="field-error">{fieldErrors.pricePaise}</span>}
            </div>

            <div>
              <label className="label" htmlFor="compare">
                MRP / compare-at (₹) <span style={{ color: "var(--ink-faint)" }}>optional</span>
              </label>
              <input
                id="compare" className="input num" inputMode="decimal"
                type="number" min="0" step="0.01" placeholder="64.00"
                value={form.compareRupees} onChange={(e) => set("compareRupees", e.target.value)}
              />
              <span className="mt-1.5 block text-xs" style={{ color: "var(--ink-faint)" }}>
                Shown struck through. Must be above the selling price.
              </span>
            </div>

            <div>
              <label className="label" htmlFor="unit">Unit label</label>
              <input
                id="unit" className="input" maxLength={40} placeholder="100 g"
                value={form.unitLabel} onChange={(e) => set("unitLabel", e.target.value)}
              />
            </div>

            <div>
              <label className="label" htmlFor="tax">GST (%)</label>
              <input
                id="tax" className="input num" inputMode="decimal"
                type="number" min="0" max="50" step="0.5" placeholder="12"
                value={form.taxPercent} onChange={(e) => set("taxPercent", e.target.value)}
              />
            </div>
          </div>
        </section>

        {/* ----------------------------------------------------------- stock */}
        <section className="card p-5">
          <h2 className="text-[1.0625rem]">Stock</h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {mode === "create" ? (
              <div>
                <label className="label" htmlFor="stock">Opening stock</label>
                <input
                  id="stock" className="input num" type="number" min="0" step="1"
                  value={form.stock} onChange={(e) => set("stock", e.target.value)}
                />
              </div>
            ) : (
              <div className="sm:col-span-1">
                <span className="label">On the shelf</span>
                <p className="text-[0.8125rem]" style={{ color: "var(--ink-muted)" }}>
                  Change stock from the{" "}
                  <Link href="/dashboard/products" className="underline">catalogue</Link>, so
                  every movement writes a ledger row.
                </p>
              </div>
            )}

            <div>
              <label className="label" htmlFor="low">Warn me at</label>
              <input
                id="low" className="input num" type="number" min="0" step="1"
                value={form.lowStockAt} onChange={(e) => set("lowStockAt", e.target.value)}
              />
            </div>

            <div>
              <label className="label" htmlFor="sku">SKU</label>
              <input
                id="sku" className="input num" maxLength={40} placeholder="AMUL-BTR-100"
                value={form.sku} onChange={(e) => set("sku", e.target.value)}
              />
            </div>
          </div>

          <label className="mt-4 flex items-center gap-2.5 text-sm">
            <input
              type="checkbox" className="h-4 w-4"
              checked={form.isActive} onChange={(e) => set("isActive", e.target.checked)}
            />
            Sell this now (uncheck to keep it off the shelf)
          </label>
        </section>
      </div>

      {/* ------------------------------------------------------ side: look */}
      <div className="space-y-5 lg:sticky lg:top-6 lg:self-start">
        <section className="card p-5">
          <h2 className="text-[1.0625rem]">How it looks</h2>

          <div className="mt-4 flex items-center gap-4">
            <div
              className="h-20 w-20 shrink-0 overflow-hidden rounded-[var(--radius)]"
              style={{ containerType: "inline-size" }}
            >
              {form.imageKey ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={form.imageKey} alt="" className="h-full w-full object-cover" />
              ) : (
                <div
                  className="grid h-full w-full place-items-center"
                  style={{ background: productTint(form.id ?? form.name ?? "preview") }}
                >
                  <span style={{ fontSize: "42cqw", lineHeight: 1 }}>
                    {productIcon(previewProduct)}
                  </span>
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{form.name || "New product"}</p>
              <p className="num text-xs" style={{ color: "var(--ink-faint)" }}>
                {form.unitLabel || "unit"} · ₹{form.rupees || "0.00"}
              </p>
              <p className="mt-1 text-[0.6875rem]" style={{ color: "var(--ink-faint)" }}>
                {form.iconEmoji
                  ? "Using your chosen icon"
                  : form.imageKey
                    ? "Using the uploaded photo"
                    : "Icon picked from the name"}
              </p>
            </div>
          </div>

          {/* Upload is optional by design: the icon above is already a real
              identity, so no shop is blocked on having photography. */}
          <div className="mt-4 flex flex-wrap gap-2">
            <label className="btn btn-secondary btn-sm cursor-pointer">
              {uploading ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}
              {uploading ? "Uploading…" : form.imageKey ? "Replace photo" : "Upload photo"}
              <input
                type="file" className="sr-only" accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) upload(file);
                  e.target.value = "";
                }}
              />
            </label>

            {form.imageKey && (
              <button
                type="button" className="btn btn-ghost btn-sm"
                onClick={() => set("imageKey", null)}
                style={{ color: "var(--alert)" }}
              >
                <Trash2 size={14} /> Remove
              </button>
            )}

            <button
              type="button" className="btn btn-secondary btn-sm"
              onClick={() => setPickerOpen((v) => !v)}
            >
              Choose icon
            </button>

            {form.iconEmoji && (
              <button
                type="button" className="btn btn-ghost btn-sm"
                onClick={() => set("iconEmoji", null)}
              >
                <X size={14} /> Auto
              </button>
            )}
          </div>

          {pickerOpen && (
            <div
              className="mt-3 grid max-h-52 grid-cols-8 gap-1 overflow-y-auto rounded-[var(--radius)] p-2"
              style={{ background: "var(--paper-sunken)" }}
            >
              {ICON_CHOICES.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  className="grid h-8 w-8 place-items-center rounded-[var(--radius-sm)] text-lg transition-colors"
                  style={{
                    background: form.iconEmoji === emoji ? "var(--signal-wash)" : "transparent",
                    outline: form.iconEmoji === emoji ? "2px solid var(--signal)" : undefined,
                  }}
                  onClick={() => { set("iconEmoji", emoji); setPickerOpen(false); }}
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}

          <p className="mt-3 text-xs" style={{ color: "var(--ink-faint)" }}>
            Photos are stored on this server. Point <span className="num">STORAGE_*</span> at
            object storage before running more than one instance.
          </p>
        </section>

        <div>
          {error && (
            <p
              className="mb-3 rounded-[var(--radius)] p-3 text-[0.8125rem]"
              style={{ background: "var(--alert-wash)", color: "var(--alert)" }}
              role="alert"
            >
              {error}
            </p>
          )}

          <button type="submit" className="btn btn-primary btn-lg press sheen w-full" disabled={busy || uploading}>
            {busy && <Loader2 size={16} className="animate-spin" />}
            {busy ? "Saving…" : mode === "create" ? "List this product" : "Save changes"}
          </button>

          <Link href="/dashboard/products" className="btn btn-ghost mt-2 w-full">
            Cancel
          </Link>
        </div>
      </div>
    </form>
  );
}
