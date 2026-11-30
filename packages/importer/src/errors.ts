/**
 * A problem with the uploaded file that the user can fix (wrong file type, missing data…).
 * The message is shown to the user, so keep it short and plain.
 */
export class ImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImportError';
  }
}
