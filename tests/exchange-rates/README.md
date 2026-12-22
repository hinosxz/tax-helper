# Live ECB benchmark

From the repository root with Node 22 or 24, no dependencies or credentials required:

```sh
node tests/exchange-rates/benchmark.mjs       # JSON, same query as the app
node tests/exchange-rates/benchmark.mjs csv   # optional format comparison
```

Each run requests 2024-11-15 and then all of 2024 directly from the ECB. It checks that both return the same positive USD per EUR rate for that date. Each request has a 30-second diagnostic deadline, no retries. A timeout does not skip the other lookup; HTTP 403 or 429 stops the run. Failures produce a nonzero exit code. This is a manual network diagnostic, not a CI test.

Save stdout as JSON Lines to compare runs. `headersMs` measures time through receipt of response headers; `totalMs` includes body download and validation. `bytes` is decoded body size. The script bypasses Vercel and the app, so results measure upstream behavior, not end-to-end report performance.

On 2026-12-22 a JSON run returned HTTP 200 in 4,108 ms for one day and 7,650 ms for 256 observations. Both returned 1.0583. An earlier isolated JSON day request timed out after 60 seconds. In CSV mode the day took 18,629 ms and the year timed out after 30 seconds; a separate curl request for the year succeeded in 8,919 ms. These samples show latency variability without client concurrency, not evidence of rate limiting or a consistent advantage for either format.
