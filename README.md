# ts-retry-kit

[![CI](https://github.com/rahmatanik/ts-retry-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/rahmatanik/ts-retry-kit/actions/workflows/ci.yml) ![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white) ![Node](https://img.shields.io/badge/node-%3E%3D22.6-339933?logo=node.js&logoColor=white) ![Zero deps](https://img.shields.io/badge/dependencies-0-brightgreen) ![License](https://img.shields.io/badge/license-MIT-blue)

Small, typed retry helper for unreliable APIs — CRMs, payment gateways, LLM endpoints and webhooks.

- Exponential backoff with **full**, **equal** or **no** jitter (AWS-style)
- `AbortSignal` cancels both the operation loop and the wait between attempts
- `shouldRetry` predicate, with a ready-made `isRetryableHttpError` (network, 408, 429, 5xx)
- `RetryError` keeps every attempt's error for debugging

## Usage

```ts
import { retry, isRetryableHttpError } from "ts-retry-kit";

const data = await retry(async (attempt) => {
  const res = await fetch("https://api.example.com/contacts");
  if (!res.ok) throw Object.assign(new Error(res.statusText), { status: res.status });
  return res.json();
}, {
  retries: 5,
  minDelay: 250,
  maxDelay: 8000,
  jitter: "full",
  shouldRetry: isRetryableHttpError,
  onRetry: ({ attempt, delay }) => console.warn(`retry #${attempt} in ${Math.round(delay)}ms`),
});
```

## Delay formula

`delay = min(maxDelay, minDelay × factor^(retry-1))`, then jitter:

| jitter | result |
|---|---|
| `none` | `delay` |
| `full` | `random(0, delay)` |
| `equal` | `delay/2 + random(0, delay/2)` |

## Development

```bash
npm test
npm run build
```

## License

MIT © Rahmat Ullah
