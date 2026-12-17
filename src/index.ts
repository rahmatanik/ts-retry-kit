export type Jitter = "none" | "full" | "equal";

export interface RetryOptions {
  /** Number of retries after the first attempt (default 3). */
  retries?: number;
  /** Base delay in ms (default 200). */
  minDelay?: number;
  /** Upper bound for a single delay in ms (default 10_000). */
  maxDelay?: number;
  /** Multiplier per attempt (default 2). */
  factor?: number;
  jitter?: Jitter;
  /** Return false to stop retrying for a given error. */
  shouldRetry?: (error: unknown, attempt: number) => boolean | Promise<boolean>;
  /** Called before waiting for the next attempt. */
  onRetry?: (info: { error: unknown; attempt: number; delay: number }) => void;
  signal?: AbortSignal;
  /** Injectable random source for deterministic tests. */
  random?: () => number;
}

export class RetryError extends Error {
  attempts: number;
  errors: unknown[];
  constructor(attempts: number, errors: unknown[]) {
    super(`Operation failed after ${attempts} attempt(s)`);
    this.name = "RetryError";
    this.attempts = attempts;
    this.errors = errors;
  }
  get lastError(): unknown {
    return this.errors[this.errors.length - 1];
  }
}

/** Delay for a given (1-based) retry number. */
export function computeDelay(retry: number, opts: RetryOptions = {}): number {
  const { minDelay = 200, maxDelay = 10_000, factor = 2, jitter = "full", random = Math.random } = opts;
  const exp = Math.min(maxDelay, minDelay * Math.pow(factor, retry - 1));
  switch (jitter) {
    case "none":
      return exp;
    case "equal":
      return exp / 2 + random() * (exp / 2);
    case "full":
    default:
      return random() * exp;
  }
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal!.reason);
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/** Retry an async operation. The callback receives the 1-based attempt number. */
export async function retry<T>(fn: (attempt: number) => Promise<T>, opts: RetryOptions = {}): Promise<T> {
  const retries = opts.retries ?? 3;
  const errors: unknown[] = [];
  for (let attempt = 1; attempt <= retries + 1; attempt++) {
    if (opts.signal?.aborted) throw opts.signal.reason;
    try {
      return await fn(attempt);
    } catch (error) {
      errors.push(error);
      const isLast = attempt > retries;
      if (isLast) break;
      if (opts.shouldRetry && !(await opts.shouldRetry(error, attempt))) break;
      const delay = computeDelay(attempt, opts);
      opts.onRetry?.({ error, attempt, delay });
      await sleep(delay, opts.signal);
    }
  }
  throw new RetryError(errors.length, errors);
}

/** Retry only on network errors, 429 and 5xx responses. Works with fetch-style errors carrying `status`. */
export function isRetryableHttpError(error: unknown): boolean {
  const status = (error as { status?: number })?.status;
  if (typeof status !== "number") return true; // network/transport failure
  return status === 408 || status === 429 || status >= 500;
}
