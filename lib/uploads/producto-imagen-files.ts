import "server-only";

import { put } from "@vercel/blob";
import { randomUUID } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import sharp from "sharp";

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_EDGE = 1600;
const WEBP_QUALITY = 80;

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

function blobToken(): string | undefined {
  // En self-host (Marte) siempre disco; Blob solo en Vercel.
  if (process.env.VERCEL !== "1") return undefined;
  return process.env.BLOB_READ_WRITE_TOKEN?.trim() || undefined;
}

/** Redimensiona y comprime a WebP. */
async function compressToWebp(input: Buffer): Promise<Buffer> {
  return sharp(input, { animated: false })
    .rotate()
    .resize({
      width: MAX_EDGE,
      height: MAX_EDGE,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: WEBP_QUALITY })
    .toBuffer();
}

/**
 * Sube imágenes y devuelve URLs públicas.
 * Siempre comprime a WebP (~1600px, calidad 80).
 * - Vercel + `BLOB_READ_WRITE_TOKEN`: Vercel Blob.
 * - Self-host: disco `public/uploads/productos/` (servido por `server.js`).
 */
export async function saveProductoImagenUploads(files: File[]): Promise<string[]> {
  const out: string[] = [];
  if (files.length === 0) return out;

  const token = blobToken();
  const hayArchivos = files.some((f) => f instanceof File && f.size > 0);

  if (process.env.VERCEL === "1" && hayArchivos && !token) {
    throw new Error(
      "Falta BLOB_READ_WRITE_TOKEN en este proyecto de Vercel. Storage → tu Blob → conectá al proyecto " +
        "o agregá la variable en Settings → Environment Variables (Production) y redeploy."
    );
  }

  const dir = path.join(process.cwd(), "public", "uploads", "productos");
  if (!token) {
    await mkdir(dir, { recursive: true });
  }

  let skippedTooBig = 0;
  let skippedType = 0;
  let skippedCompress = 0;

  for (const file of files) {
    if (!(file instanceof File) || file.size <= 0) continue;
    if (file.size > MAX_BYTES) {
      skippedTooBig += 1;
      continue;
    }
    if (!ALLOWED.has(file.type)) {
      skippedType += 1;
      continue;
    }

    const raw = Buffer.from(await file.arrayBuffer());
    let compressed: Buffer;
    try {
      compressed = await compressToWebp(raw);
    } catch {
      skippedCompress += 1;
      continue;
    }

    const name = `${randomUUID()}.webp`;

    if (token) {
      const result = await put(`productos/${name}`, compressed, {
        access: "public",
        token,
        contentType: "image/webp",
      });
      out.push(result.url);
    } else {
      await writeFile(path.join(dir, name), compressed);
      out.push(`/uploads/productos/${name}`);
    }
  }

  if (hayArchivos && out.length === 0) {
    if (skippedTooBig > 0) {
      throw new Error("Las imágenes superan el máximo de 5 MB. Comprimilas o elegí otra foto.");
    }
    if (skippedType > 0) {
      throw new Error("Formato no permitido. Usá JPG, PNG, WebP o GIF.");
    }
    if (skippedCompress > 0) {
      throw new Error("No se pudo procesar la imagen. Probá con otro archivo.");
    }
    throw new Error("No se pudo guardar ninguna imagen.");
  }

  return out;
}

export function collectImageFilesFromFormData(formData: FormData, fieldName: string): File[] {
  const raw = formData.getAll(fieldName);
  return raw.filter((x): x is File => x instanceof File && x.size > 0);
}
