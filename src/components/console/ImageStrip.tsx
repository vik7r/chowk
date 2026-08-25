"use client";

import { useRef, useState } from "react";
import { GripVertical, ImagePlus, Loader2, Star, X } from "lucide-react";
import { cn } from "@/lib/utils/cn";

export type StripImage = { objectKey: string };

/**
 * A reorderable gallery of uploaded images.
 *
 * Position is meaning, not decoration: the first image is what the card, the
 * basket and the order row all show, so the strip makes "first" explicit with
 * a badge and lets it be dragged rather than hiding the rule.
 */
export function ImageStrip({
  images,
  onChange,
  max = 8,
  label = "Photos",
  hint,
}: {
  images: StripImage[];
  onChange: (next: StripImage[]) => void;
  max?: number;
  label?: string;
  hint?: string;
}) {
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const dragFrom = useRef<number | null>(null);

  const uploadMany = async (files: FileList) => {
    const room = max - images.length;
    if (room <= 0) {
      setError(`That's the ${max}-image limit.`);
      return;
    }

    const chosen = [...files].slice(0, room);
    setUploading(chosen.length);
    setError(null);

    // Uploaded in parallel, but collected in the order they were chosen so
    // the strip doesn't shuffle itself based on which request finished first.
    const results = await Promise.all(
      chosen.map(async (file) => {
        const body = new FormData();
        body.append("file", file);
        const response = await fetch("/api/uploads", { method: "POST", body });
        const payload = await response.json().catch(() => null);
        return response.ok
          ? { objectKey: payload.data.objectKey as string }
          : { error: payload?.error?.message ?? "Upload failed." };
      }),
    );

    setUploading(0);

    const ok = results.filter((r): r is StripImage => "objectKey" in r);
    const failed = results.find((r) => "error" in r) as { error: string } | undefined;
    if (failed) setError(failed.error);
    if (ok.length) onChange([...images, ...ok]);
  };

  const move = (from: number, to: number) => {
    if (from === to) return;
    const next = [...images];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved!);
    onChange(next);
  };

  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="label mb-0">{label}</span>
        <span className="num text-[0.6875rem]" style={{ color: "var(--ink-faint)" }}>
          {images.length}/{max}
        </span>
      </div>

      {hint && (
        <p className="mb-2 text-[0.6875rem]" style={{ color: "var(--ink-faint)" }}>{hint}</p>
      )}

      <div className="mt-2 flex flex-wrap gap-2">
        {images.map((image, index) => (
          <div
            key={image.objectKey}
            draggable
            onDragStart={() => { dragFrom.current = index; }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              if (dragFrom.current !== null) move(dragFrom.current, index);
              dragFrom.current = null;
            }}
            className={cn(
              "group relative h-20 w-20 shrink-0 cursor-grab overflow-hidden rounded-[var(--radius)]",
              "transition-transform duration-200 hover:scale-[1.04] active:cursor-grabbing",
            )}
            style={{ background: "var(--paper-sunken)", boxShadow: "var(--elev-1)" }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image.objectKey} alt="" className="h-full w-full object-cover" />

            {index === 0 && (
              <span
                className="absolute left-1 top-1 flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[0.5625rem] font-semibold"
                style={{ background: "var(--signal)", color: "#fff" }}
              >
                <Star size={8} fill="currentColor" /> Main
              </span>
            )}

            <span
              className="absolute bottom-1 left-1 opacity-0 transition-opacity group-hover:opacity-70"
              style={{ color: "#fff" }}
              aria-hidden
            >
              <GripVertical size={13} />
            </span>

            <button
              type="button"
              className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full opacity-0 transition-opacity group-hover:opacity-100"
              style={{ background: "var(--alert)", color: "#fff" }}
              onClick={() => onChange(images.filter((_, i) => i !== index))}
              aria-label="Remove image"
            >
              <X size={11} />
            </button>
          </div>
        ))}

        {Array.from({ length: uploading }, (_, i) => (
          <div key={`pending-${i}`} className="skeleton grid h-20 w-20 shrink-0 place-items-center">
            <Loader2 size={16} className="animate-spin" style={{ color: "var(--ink-faint)" }} />
          </div>
        ))}

        {images.length + uploading < max && (
          <label
            className="grid h-20 w-20 shrink-0 cursor-pointer place-items-center rounded-[var(--radius)] border border-dashed transition-colors hover:border-[var(--signal)]"
            style={{ borderColor: "var(--line-strong)", color: "var(--ink-faint)" }}
          >
            <ImagePlus size={17} />
            <input
              type="file"
              multiple
              className="sr-only"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={(e) => {
                if (e.target.files?.length) uploadMany(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
        )}
      </div>

      {error && <span className="field-error">{error}</span>}
    </div>
  );
}
