import { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { route, created, AppError } from "@/server/http/handler";
import { requirePermission } from "@/lib/auth/context";
import { rateLimit, limitKey } from "@/server/http/rate-limit";
import { UPLOAD_DIR } from "@/lib/storage/local";

/**
 * Image upload, local-disk adapter.
 *
 * The S3/R2 path in `.env.example` is the production story; this is what makes
 * the feature usable before any of that is provisioned. Files land in
 * `public/uploads` and the returned key is root-relative, which `publicUrl()`
 * passes straight through.
 *
 * Not durable across a container rebuild and not shared between instances —
 * fine for one box, wrong for a fleet. Point `STORAGE_*` at real object
 * storage and swap the write below when that day comes.
 */

const MAX_BYTES = 4 * 1024 * 1024;

// Allow-list by both MIME and magic bytes. A `Content-Type` header is a claim
// made by the uploader, not evidence.
const TYPES: Record<string, { ext: string; magic: number[][] }> = {
  "image/jpeg": { ext: "jpg", magic: [[0xff, 0xd8, 0xff]] },
  "image/png": { ext: "png", magic: [[0x89, 0x50, 0x4e, 0x47]] },
  "image/webp": { ext: "webp", magic: [[0x52, 0x49, 0x46, 0x46]] },
  "image/gif": { ext: "gif", magic: [[0x47, 0x49, 0x46, 0x38]] },
};

function looksLikeType(bytes: Uint8Array, magics: number[][]): boolean {
  return magics.some((magic) => magic.every((byte, i) => bytes[i] === byte));
}

export const POST = route(async (req: NextRequest) => {
  const actor = await requirePermission("product:create");
  rateLimit(limitKey("upload", actor.id), { windowMs: 60_000, max: 20 });

  const form = await req.formData();
  const file = form.get("file");

  if (!(file instanceof File)) {
    throw new AppError("Attach a file to upload.", 400, "NO_FILE");
  }
  if (file.size === 0) {
    throw new AppError("That file is empty.", 400, "EMPTY_FILE");
  }
  if (file.size > MAX_BYTES) {
    throw new AppError("Images must be 4 MB or smaller.", 413, "FILE_TOO_LARGE");
  }

  const spec = TYPES[file.type];
  if (!spec) {
    throw new AppError("Upload a JPEG, PNG, WebP or GIF.", 415, "UNSUPPORTED_TYPE");
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!looksLikeType(bytes, spec.magic)) {
    throw new AppError("That file isn't the image type it claims to be.", 415, "TYPE_MISMATCH");
  }

  // The filename is generated, never taken from the upload — a user-supplied
  // name is how "../../" and double extensions get onto disk.
  const name = `${randomUUID()}.${spec.ext}`;
  await mkdir(UPLOAD_DIR, { recursive: true });
  await writeFile(path.join(UPLOAD_DIR, name), bytes);

  return created({ objectKey: `/uploads/${name}`, bytes: file.size });
});
