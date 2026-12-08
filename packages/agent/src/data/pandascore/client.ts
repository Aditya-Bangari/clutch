import type { z } from "zod";

export class PandaScoreError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** Seconds to wait, from the Retry-After header on 429s. */
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "PandaScoreError";
  }
}

type Params = Record<string, string | number | undefined>;

export interface PandaScoreClientOptions {
  token: string;
  baseUrl?: string;
  fetch?: typeof fetch;
  now?: () => number;
  /** Max cached responses kept in memory. */
  maxEntries?: number;
}

/**
 * Thin, cached PandaScore REST client. Server-side only: the token is private.
 *
 * The free plan allows 60 requests/min and 1,000/hour, so every GET is cached
 * in memory for a TTL chosen by the caller, and identical in-flight requests
 * share one promise. Failed requests are never cached.
 */
export class PandaScoreClient {
  private readonly cache = new Map<string, { expires: number; value: Promise<unknown> }>();
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => number;
  private readonly maxEntries: number;

  constructor(private readonly opts: PandaScoreClientOptions) {
    this.baseUrl = opts.baseUrl ?? "https://api.pandascore.co";
    this.fetchImpl = opts.fetch ?? fetch;
    this.now = opts.now ?? Date.now;
    this.maxEntries = opts.maxEntries ?? 500;
  }

  get<T>(path: string, params: Params, schema: z.ZodType<T>, ttlMs: number): Promise<T> {
    const url = new URL(path, this.baseUrl);
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined) url.searchParams.set(k, String(v));
    }
    url.searchParams.sort(); // stable cache keys
    const key = url.toString();

    const hit = this.cache.get(key);
    if (hit && hit.expires > this.now()) return hit.value as Promise<T>;

    const value = this.request(url, schema);
    this.cache.delete(key); // re-insert so Map order = age
    this.cache.set(key, { expires: this.now() + ttlMs, value });
    value.catch(() => this.cache.delete(key));
    while (this.cache.size > this.maxEntries) {
      this.cache.delete(this.cache.keys().next().value!);
    }
    return value;
  }

  private async request<T>(url: URL, schema: z.ZodType<T>): Promise<T> {
    const res = await this.fetchImpl(url, {
      headers: { Authorization: `Bearer ${this.opts.token}`, Accept: "application/json" },
    });
    if (!res.ok) {
      let detail = "";
      try {
        detail = ((await res.json()) as { error?: string }).error ?? "";
      } catch {
        // body wasn't JSON
      }
      const retry = res.headers.get("retry-after");
      throw new PandaScoreError(
        describeStatus(res.status, detail, retry),
        res.status,
        retry ? Number(retry) : undefined,
      );
    }
    return schema.parse(await res.json());
  }
}

function describeStatus(status: number, detail: string, retry: string | null): string {
  switch (status) {
    case 401:
      return "PandaScore rejected the token (401). Check PANDASCORE_TOKEN.";
    case 403:
      return "This PandaScore endpoint isn't included in our plan (403).";
    case 429:
      return `PandaScore rate limit hit${retry ? `, retry in ${retry}s` : ""}.`;
    default:
      return `PandaScore request failed (${status})${detail ? `: ${detail}` : ""}.`;
  }
}
