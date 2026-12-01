export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: string[],
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export const badRequest = (message: string, details?: string[]): HttpError =>
  new HttpError(400, "BAD_REQUEST", message, details);

export const notFound = (message: string): HttpError =>
  new HttpError(404, "NOT_FOUND", message);

export const conflict = (code: string, message: string): HttpError =>
  new HttpError(409, code, message);

export const unprocessable = (code: string, message: string): HttpError =>
  new HttpError(422, code, message);
