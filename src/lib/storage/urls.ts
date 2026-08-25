/**
 * Object storage keys are opaque. Public assets resolve through the CDN;
 * private ones (documents, review photos awaiting moderation) are only ever
 * reachable through a short-lived signed URL minted server-side.
 */
const PUBLIC_BASE = process.env.NEXT_PUBLIC_STORAGE_URL ?? "";

export function publicUrl(key: string | null | undefined): string | null {
  if (!key) return null;
  if (key.startsWith("http")) return key;
  // A root-relative key is already served by this app — the local upload
  // adapter writes into public/uploads and stores "/uploads/…". Sending it
  // through the CDN base would produce a URL that 404s.
  if (key.startsWith("/")) return key;
  // No CDN configured: a key we cannot resolve is better reported as absent
  // than turned into a broken "/<key>" that renders as a torn image.
  if (!PUBLIC_BASE) return null;
  return `${PUBLIC_BASE.replace(/\/$/, "")}/${key.replace(/^\//, "")}`;
}

export function imageUrl(key: string | null | undefined, width?: number): string | null {
  const url = publicUrl(key);
  if (!url) return null;
  // Locally served files are the original bytes; there is no resizing proxy
  // in front of them, so the transform query would just be noise.
  if (url.startsWith("/")) return url;
  return width ? `${url}?w=${width}&q=80&fm=webp` : url;
}
