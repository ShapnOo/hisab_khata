import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { env } from "../../config/env.js";
import { ForbiddenError, NotFoundError } from "../../common/errors/AppError.js";

const resolvedBaseDir = path.resolve(env.LOCAL_STORAGE_PATH);

function resolveSafeKeyPath(storageKey: string): string {
  const normalized = path.normalize(storageKey).replace(/^(\.\.(\/|\\|$))+/, "");
  const fullPath = path.resolve(resolvedBaseDir, normalized);
  if (!fullPath.startsWith(resolvedBaseDir + path.sep)) {
    throw new ForbiddenError("Invalid storage key path", "PATH_TRAVERSAL_BLOCKED");
  }
  return fullPath;
}

export async function savePrivateFile(
  subFolder: string,
  ext: string,
  buffer: Buffer,
): Promise<{ storageKey: string; sizeBytes: number; sha256Checksum: string }> {
  const now = new Date();
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const fileName = `${crypto.randomUUID()}.${ext}`;
  const storageKey = path.posix.join(subFolder, yyyy, mm, fileName);
  const fullPath = resolveSafeKeyPath(storageKey);

  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, buffer, { mode: 0o600 });

  const sha256Checksum = crypto.createHash("sha256").update(buffer).digest("hex");
  return {
    storageKey,
    sizeBytes: buffer.byteLength,
    sha256Checksum,
  };
}

export async function readPrivateFile(storageKey: string): Promise<Buffer> {
  const fullPath = resolveSafeKeyPath(storageKey);
  try {
    return await fs.readFile(fullPath);
  } catch {
    throw new NotFoundError("Attachment file not found on storage", "ATTACHMENT_FILE_MISSING");
  }
}

export async function deletePrivateFileQuietly(storageKey: string): Promise<void> {
  try {
    const fullPath = resolveSafeKeyPath(storageKey);
    await fs.unlink(fullPath);
  } catch {
    // Ignore cleanup errors
  }
}
