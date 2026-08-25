import path from "node:path";

/**
 * Where uploaded images live on disk.
 *
 * Not `public/` — a platform like Render replaces the whole filesystem on
 * every deploy, so anything written inside the build output is gone the next
 * time you ship. Pointing `UPLOAD_DIR` at a mounted volume is what makes an
 * upload outlive a deploy, and that has to be a path *outside* the app
 * directory for the mount to be possible at all.
 *
 * Files are served back by the `/uploads/[file]` route rather than by the
 * static handler, so the storage location is a deployment decision instead of
 * a hard-coded folder.
 */
export const UPLOAD_DIR =
  process.env.UPLOAD_DIR?.trim() || path.join(process.cwd(), "var", "uploads");

/**
 * Generated names only: `<uuid>.<ext>`. Every read validates against this
 * before touching the filesystem, so a crafted key cannot walk out of the
 * upload directory — the check is on the shape, not on stripping "..".
 */
const KEY = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|gif)$/;

export function isUploadKey(name: string): boolean {
  return KEY.test(name);
}

export const CONTENT_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

/** Absolute path for a validated key. Throws rather than guess. */
export function uploadPath(name: string): string {
  if (!isUploadKey(name)) throw new Error("Not an upload key");
  return path.join(UPLOAD_DIR, name);
}
