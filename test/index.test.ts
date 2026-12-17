import { test } from "node:test";
import assert from "node:assert/strict";
import { retry, computeDelay, RetryError, isRetryableHttpError } from "../src/index.ts";

test("computeDelay grows exponentially and caps", () => {
  const o = { minDelay: 100, maxDelay: 1000, jitter: "none" as const };
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => computeDelay(n, o)), [100, 200, 400, 800, 1000]);
  assert.equal(computeDelay(3, { minDelay: 100, jitter: "full", random: () => 0.5 }), 200);
  assert.equal(computeDelay(3, { minDelay: 100, jitter: "equal", random: () => 0 }), 200);
});

test("succeeds after transient failures", async () => {
  let calls = 0;
  const seen: number[] = [];
  const out = await retry(async (n) => {
    calls++;
    if (n < 3) throw new Error("flaky");
    return "ok";
  }, { minDelay: 1, onRetry: ({ attempt }) => seen.push(attempt) });
  assert.equal(out, "ok");
  assert.equal(calls, 3);
  assert.deepEqual(seen, [1, 2]);
});

test("throws RetryError with every error", async () => {
  await assert.rejects(retry(async () => { throw new Error("nope"); }, { retries: 2, minDelay: 1 }), (e: unknown) => {
    assert.ok(e instanceof RetryError);
    assert.equal(e.attempts, 3);
    return true;
  });
});

test("shouldRetry stops early", async () => {
  let calls = 0;
  await assert.rejects(retry(async () => { calls++; throw Object.assign(new Error("bad"), { status: 400 }); },
    { minDelay: 1, shouldRetry: isRetryableHttpError }));
  assert.equal(calls, 1);
});

test("abort signal cancels waiting", async () => {
  const ac = new AbortController();
  setTimeout(() => ac.abort(new Error("aborted")), 20);
  await assert.rejects(retry(async () => { throw new Error("x"); }, { minDelay: 5000, jitter: "none", signal: ac.signal }), /aborted/);
});
