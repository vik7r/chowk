import { NextRequest, NextResponse } from "next/server";
import { readFile, stat } from "node:fs/promises";
import { CONTENT_TYPES, isUploadKey, uploadPath } from "@/lib/storage/local";

type Params = { params: Promise<{ file: string }> };

/**
 * Serves an uploaded image from `UPLOAD_DIR`.
 *
 * Next's static handler only serves `public/`, which is part of the build
 * output and therefore replaced on every deploy. Reading through a route
 * means the bytes can live on a mounted volume that survives, and the URL
 * (`/uploads/<key>`) stays the same either way — so nothing stored in the
 * database has to change when the storage does.
 */
export async function GET(_req: NextRequest, { params }: Params) {
  const { file } = await params;

  // Shape check first: only generated `<uuid>.<ext>` names are addressable, so
  // a crafted path cannot escape the directory. Anything else is simply absent.
  if (!isUploadKey(file)) {
    return new NextResponse("Not found", { status: 404 });
  }

  try {
    const full = uploadPath(file);
    const info = await stat(full);
    if (!info.isFile()) return new NextResponse("Not found", { status: 404 });

    const bytes = await readFile(full);
    const ext = file.split(".").pop()!;

    return new NextResponse(bytes as unknown as BodyInit, {
      headers: {
        "content-type": CONTENT_TYPES[ext] ?? "application/octet-stream",
        "content-length": String(info.size),
        // The name contains a UUID and the bytes never change under it, so
        // this is safe to cache hard. Replacing an image mints a new key.
        "cache-control": "public, max-age=31536000, immutable",
        "x-content-type-options": "nosniff",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
