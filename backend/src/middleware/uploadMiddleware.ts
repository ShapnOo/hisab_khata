import multer from "multer";
import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env.js";
import { BadRequestError } from "../common/errors/AppError.js";

const uploader = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MAX_ATTACHMENT_SIZE_BYTES,
    files: env.MAX_ATTACHMENTS_PER_PURCHASE,
  },
});

export function uploadAttachmentsMiddleware(fieldName = "attachments") {
  const middleware = uploader.array(fieldName, env.MAX_ATTACHMENTS_PER_PURCHASE);

  return (req: Request, res: Response, next: NextFunction): void => {
    middleware(req, res, (err: unknown) => {
      if (!err) {
        next();
        return;
      }
      if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
          next(
            new BadRequestError(
              `Attachment exceeds maximum allowed size of ${Math.round(env.MAX_ATTACHMENT_SIZE_BYTES / 1024 / 1024)} MB`,
              "ATTACHMENT_TOO_LARGE",
            ),
          );
          return;
        }
        if (err.code === "LIMIT_FILE_COUNT") {
          next(
            new BadRequestError(
              `Maximum ${env.MAX_ATTACHMENTS_PER_PURCHASE} attachments allowed per request`,
              "TOO_MANY_ATTACHMENTS",
            ),
          );
          return;
        }
        next(new BadRequestError(err.message, "UPLOAD_ERROR"));
        return;
      }
      next(err);
    });
  };
}
