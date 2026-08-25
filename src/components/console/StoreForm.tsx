"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Crosshair, Loader2 } from "lucide-react";
import { KNOWN_AREAS } from "@/lib/location/areas";

type Category = { id: string; name: string; icon: string | null };

/**
 * Opening a shop.
 *
 * The coordinates matter more than anything else on this form: every distance,
 * ETA and "delivers to you" decision on the storefront is computed from them.
 * So the form insists on a real pin — device location or a named
 * neighbourhood — rather than letting someone type two zeroes and land the
 * shop in the Gulf of Guinea.
 */
export function StoreForm({
  categories,
  ownerName,
  contactPhone,
  legalName,
}: {
  categories: Category[];
  ownerName: string;
  contactPhone: string;
  legalName: string;
}) {
  const router = useRouter();
  const [form, setForm] = useState({
    name: "",
    categoryId: categories[0]?.id ?? "",
    description: "",
    line1: "",
    line2: "",
    city: "Mumbai",
    state: "Maharashtra",
    pincode: "",
    lat: null as number | null,
    lng: null as number | null,
    pinLabel: "",
    deliveryRadiusKm: "3",
    minOrderRupees: "150",
    deliveryFeeRupees: "25",
  });
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const useDeviceLocation = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        setForm((f) => ({
          ...f,
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          pinLabel: "Your current location",
        }));
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (form.lat === null || form.lng === null) {
      setError("Drop a pin first — the shop can't be found without one.");
      return;
    }

    setBusy(true);
    setError(null);
    setFieldErrors({});

    const response = await fetch("/api/stores", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: form.name,
        legalName,
        ownerName,
        contactPhone,
        categoryId: form.categoryId,
        description: form.description,
        line1: form.line1,
        line2: form.line2,
        city: form.city,
        state: form.state,
        pincode: form.pincode,
        lat: form.lat,
        lng: form.lng,
        deliveryRadiusKm: Number(form.deliveryRadiusKm || 3),
        minOrderPaise: Math.round(Number(form.minOrderRupees || 0) * 100),
        deliveryFeePaise: Math.round(Number(form.deliveryFeeRupees || 0) * 100),
      }),
    });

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
        setError(result?.error?.message ?? "That shop didn't open.");
      }
      return;
    }

    router.push("/dashboard/shops");
    router.refresh();
  };

  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[1fr_18rem]" noValidate>
      <div className="space-y-5">
        <section className="card p-5">
          <h2 className="text-[1.0625rem]">The shop</h2>

          <div className="mt-4 space-y-4">
            <div>
              <label className="label" htmlFor="name">Shop name</label>
              <input
                id="name" className="input" required maxLength={80}
                placeholder="Kamat Kirana Stores"
                value={form.name}
                aria-invalid={Boolean(fieldErrors.name)}
                onChange={(e) => set("name", e.target.value)}
              />
              {fieldErrors.name && <span className="field-error">{fieldErrors.name}</span>}
            </div>

            <div>
              <label className="label" htmlFor="category">What do you sell?</label>
              <select
                id="category" className="select" required
                value={form.categoryId} onChange={(e) => set("categoryId", e.target.value)}
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.icon ? `${c.icon}  ` : ""}{c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="label" htmlFor="description">Description</label>
              <textarea
                id="description" className="textarea" rows={2} maxLength={600}
                placeholder="Three generations on the same corner."
                value={form.description} onChange={(e) => set("description", e.target.value)}
              />
            </div>
          </div>
        </section>

        <section className="card p-5">
          <h2 className="text-[1.0625rem]">Where is it?</h2>

          <div className="mt-4 space-y-4">
            <div>
              <label className="label" htmlFor="line1">Street address</label>
              <input
                id="line1" className="input" required maxLength={160}
                placeholder="11, Main Road"
                value={form.line1}
                aria-invalid={Boolean(fieldErrors.line1)}
                onChange={(e) => set("line1", e.target.value)}
              />
              {fieldErrors.line1 && <span className="field-error">{fieldErrors.line1}</span>}
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="label" htmlFor="city">City</label>
                <input id="city" className="input" required value={form.city}
                       onChange={(e) => set("city", e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="state">State</label>
                <input id="state" className="input" required value={form.state}
                       onChange={(e) => set("state", e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="pincode">PIN code</label>
                <input
                  id="pincode" className="input num" required inputMode="numeric" maxLength={6}
                  placeholder="400028"
                  value={form.pincode}
                  aria-invalid={Boolean(fieldErrors.pincode)}
                  onChange={(e) => set("pincode", e.target.value)}
                />
                {fieldErrors.pincode && <span className="field-error">{fieldErrors.pincode}</span>}
              </div>
            </div>

            <div>
              <span className="label">Map pin</span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button" className="btn btn-secondary btn-sm"
                  onClick={useDeviceLocation} disabled={locating}
                >
                  {locating ? <Loader2 size={14} className="animate-spin" /> : <Crosshair size={14} />}
                  {locating ? "Finding you…" : "Use my location"}
                </button>

                <select
                  className="select h-9 w-auto text-[0.8125rem]"
                  value={form.pinLabel}
                  onChange={(e) => {
                    const area = KNOWN_AREAS.find((a) => a.label === e.target.value);
                    if (area) setForm((f) => ({ ...f, lat: area.lat, lng: area.lng, pinLabel: area.label }));
                  }}
                >
                  <option value="">or pick a neighbourhood…</option>
                  {KNOWN_AREAS.map((a) => <option key={a.label} value={a.label}>{a.label}</option>)}
                </select>
              </div>

              {form.lat !== null && form.lng !== null ? (
                <p className="num mt-2 text-xs" style={{ color: "var(--fresh)" }}>
                  Pinned at {form.lat.toFixed(4)}, {form.lng.toFixed(4)}
                  {form.pinLabel ? ` · ${form.pinLabel}` : ""}
                </p>
              ) : (
                <p className="mt-2 text-xs" style={{ color: "var(--ink-faint)" }}>
                  Required. Distance, ETA and delivery range are all computed from this.
                </p>
              )}
            </div>
          </div>
        </section>

        <section className="card p-5">
          <h2 className="text-[1.0625rem]">How you fulfil</h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label" htmlFor="radius">Delivery radius (km)</label>
              <input
                id="radius" className="input num" type="number" min="0.5" max="25" step="0.5"
                value={form.deliveryRadiusKm} onChange={(e) => set("deliveryRadiusKm", e.target.value)}
              />
            </div>
            <div>
              <label className="label" htmlFor="min">Minimum order (₹)</label>
              <input
                id="min" className="input num" type="number" min="0" step="1"
                value={form.minOrderRupees} onChange={(e) => set("minOrderRupees", e.target.value)}
              />
            </div>
            <div>
              <label className="label" htmlFor="fee">Delivery fee (₹)</label>
              <input
                id="fee" className="input num" type="number" min="0" step="1"
                value={form.deliveryFeeRupees} onChange={(e) => set("deliveryFeeRupees", e.target.value)}
              />
            </div>
          </div>

          <p className="mt-3 text-xs" style={{ color: "var(--ink-faint)" }}>
            Opening hours default to 8am–9:30pm, with a shorter Sunday. Both delivery and
            pickup are on.
          </p>
        </section>
      </div>

      <div className="lg:sticky lg:top-6 lg:self-start">
        <section className="card p-5">
          <span className="eyebrow">Registered to</span>
          <p className="mt-1.5 text-sm font-semibold">{legalName}</p>
          <p className="text-[0.8125rem]" style={{ color: "var(--ink-muted)" }}>
            {ownerName} · <span className="num">{contactPhone}</span>
          </p>
          <p className="mt-3 text-xs" style={{ color: "var(--ink-faint)" }}>
            Your retailer registration is already approved, so this shop goes live as soon
            as you open it.
          </p>
        </section>

        {error && (
          <p
            className="mt-3 rounded-[var(--radius)] p-3 text-[0.8125rem]"
            style={{ background: "var(--alert-wash)", color: "var(--alert)" }}
            role="alert"
          >
            {error}
          </p>
        )}

        <button type="submit" className="btn btn-primary btn-lg press sheen mt-4 w-full" disabled={busy}>
          {busy && <Loader2 size={16} className="animate-spin" />}
          {busy ? "Opening…" : "Open this shop"}
        </button>

        <Link href="/dashboard/shops" className="btn btn-ghost mt-2 w-full">Cancel</Link>
      </div>
    </form>
  );
}
