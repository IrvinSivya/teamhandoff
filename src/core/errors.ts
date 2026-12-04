/**
 * Errors caused by the user's input or setup (not bugs). The CLI prints their
 * message and exits 2, without a stack trace.
 */
export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}
