/**
 * Kept apart from `api.ts` so code that only needs the error shape (the QueryClient, tests) does not create the API
 * client. Import it from `@/lib/query/api` in feature code.
 */
/** Everything that can go wrong with a call, in one shape. `friendlyError()` turns it into kind words. */
export class ApiProblem extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: unknown;
  /** true when the request never reached the server (no signal) */
  readonly offline: boolean;

  constructor({ status, code, message, details, offline = false }: { status: number; code?: string; message?: string; details?: unknown; offline?: boolean }) {
    super(message ?? (offline ? "offline" : `request failed (${status})`));
    this.name = "ApiProblem";
    this.status = status;
    this.code = code;
    this.details = details;
    this.offline = offline;
  }
}
