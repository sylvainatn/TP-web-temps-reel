import type { ErrorRequestHandler, RequestHandler } from "express";
import { HttpError } from "../errors";

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({
    error: {
      code: "NOT_FOUND",
      message: `Route ${req.method} ${req.path} introuvable`,
    },
  });
};

type BodyParserError = { status?: number; type?: string };

function isBodyParserError(err: unknown): err is Error & BodyParserError {
  return (
    err instanceof Error && typeof (err as BodyParserError).type === "string"
  );
}

export const errorHandler: ErrorRequestHandler = (
  err: unknown,
  _req,
  res,
  next,
) => {
  if (res.headersSent) {
    res.end();
    next();
    return;
  }
  if (err instanceof HttpError) {
    res.status(err.status).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
    return;
  }
  if (isBodyParserError(err)) {
    const status = err.status ?? 400;
    res.status(status).json({
      error: {
        code: status === 413 ? "PAYLOAD_TOO_LARGE" : "BAD_REQUEST",
        message:
          status === 413
            ? "Corps de requête trop volumineux"
            : "Corps JSON invalide",
      },
    });
    return;
  }
  console.error("[error]", err);
  res.status(500).json({
    error: { code: "INTERNAL_ERROR", message: "Erreur interne du serveur" },
  });
};
