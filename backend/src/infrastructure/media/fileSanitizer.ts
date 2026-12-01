import path from "node:path";
import { fileTypeFromBuffer } from "file-type";
import sharp from "sharp";
import { BadRequestError } from "../../common/errors/AppError.js";

export type AllowedAttachmentMime =
  | "image/jpeg"
  | "image/png"
  | "image/webp"
  | "application/pdf";

const ALLOWED_MIME_TO_EXT: Record<string, { mime: AllowedAttachmentMime; ext: string }> = {
  "image/jpeg": { mime: "image/jpeg", ext: "jpg" },
  "image/png": { mime: "image/png", ext: "png" },
  "image/webp": { mime: "image/webp", ext: "webp" },
  "application/pdf": { mime: "application/pdf", ext: "pdf" },
};

export interface SanitizedAttachment {
  originalFilename: string;
  mimeType: AllowedAttachmentMime;
  ext: string;
  buffer: Buffer;
}

export function sanitizeFilename(rawName: string): string {
  const base = path.basename(rawName || "attachment");
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 180);
  return cleaned || "attachment";
}

export async function validateAndSanitizeAttachment(
  rawBuffer: Buffer,
  originalName: string,
): Promise<SanitizedAttachment> {
  if (!rawBuffer || rawBuffer.byteLength === 0) {
    throw new BadRequestError("Uploaded attachment is empty", "EMPTY_ATTACHMENT");
  }

  // Inspect actual binary magic bytes (never trust client extension or Content-Type)
  const detected = await fileTypeFromBuffer(rawBuffer);
  if (!detected || !(detected.mime in ALLOWED_MIME_TO_EXT)) {
    throw new BadRequestError(
      "Unsupported or potentially unsafe file format. Only JPG, PNG, WEBP, and PDF are allowed.",
      "UNSUPPORTED_ATTACHMENT_TYPE",
    );
  }

  const mapped = ALLOWED_MIME_TO_EXT[detected.mime]!;
  const safeName = sanitizeFilename(originalName);

  if (mapped.mime === "application/pdf") {
    const headerSlice = rawBuffer.subarray(0, 5).toString("ascii");
    if (headerSlice !== "%PDF-") {
      throw new BadRequestError("Invalid PDF header structure", "INVALID_PDF_HEADER");
    }
    return {
      originalFilename: safeName,
      mimeType: mapped.mime,
      ext: mapped.ext,
      buffer: rawBuffer,
    };
  }

  // Re-encode images via sharp to strip EXIF/GPS metadata & neutralize polyglot payloads
  try {
    let pipeline = sharp(rawBuffer, { failOn: "error" }).rotate();
    if (mapped.mime === "image/jpeg") {
      pipeline = pipeline.jpeg({ quality: 88, mozjpeg: true });
    } else if (mapped.mime === "image/png") {
      pipeline = pipeline.png({ compressionLevel: 9 });
    } else if (mapped.mime === "image/webp") {
      pipeline = pipeline.webp({ quality: 88 });
    }

    const sanitizedBuffer = await pipeline.toBuffer();
    return {
      originalFilename: safeName,
      mimeType: mapped.mime,
      ext: mapped.ext,
      buffer: sanitizedBuffer,
    };
  } catch {
    throw new BadRequestError("Corrupted or invalid image file", "INVALID_IMAGE_FILE");
  }
}
