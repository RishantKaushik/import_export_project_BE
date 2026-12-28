/**
 * An error that is safe to show to the caller, with its HTTP status.
 * Anything else that is thrown is reported as a generic 500.
 */
export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
    this.name = "AppError";
  }
}
