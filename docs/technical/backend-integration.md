---
okf:
  type: reference
description: Every backend endpoint VTM calls, plus caching, retries, timeouts, compression and error handling.
---

# Backend integration

All calls to the CVS backend go through `src/app/services/http/http.service.ts`. The base address comes from the `VTM_API_URI` config key.

## Endpoints

### Technical records

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/tech-records/v4/search/{term}` | Search. `searchCriteria` says which identifier to match. |
| GET | `/tech-records/v4/{systemNumber}/{createdTimestamp}` | One version of a record |
| POST | `/tech-records/v4` | Create |
| PUT | `/tech-records/v4/{systemNumber}/{createdTimestamp}` | Amend |
| PATCH | `/tech-records/v4/updateVin/{systemNumber}/{createdTimestamp}` | Change VIN |
| PATCH | `/tech-records/v4/updateVrm/{systemNumber}/{createdTimestamp}` | Change VRM |
| PATCH | `/tech-records/v4/promote/{systemNumber}/{createdTimestamp}` | Make current |
| PATCH | `/tech-records/v4/archive/{systemNumber}/{createdTimestamp}` | Archive |
| POST | `/tech-records/v4/unarchive/{systemNumber}/{createdTimestamp}` | Unarchive |
| POST | `/tech-records/v4/plate/{systemNumber}/{createdTimestamp}` | Generate a plate |
| POST | `/tech-records/v4/letter/{systemNumber}/{createdTimestamp}` | Generate a letter |
| POST | `/tech-records/v4/adrCertificate/{systemNumber}/{createdTimestamp}` | Generate an ADR certificate |
| GET | `/tech-records/v4/recalls/{vin}` | Check for recalls |

### Tests

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/test-results/{systemNumber}` | Test results for a vehicle |
| POST | `/test-results` | Create |
| PUT | `/test-results/{systemNumber}` | Amend or cancel |
| GET | `/test-types` | Test type list |
| GET | `/test-types/{id}` | Test codes for a test type and vehicle |
| GET | `/defects`, `/defects/{id}` | Defects |
| GET | `/defects/required-standards` | Required standards for an EU vehicle category |
| GET | `/test-stations`, `/test-stations/{id}` | Test stations |

### Everything else

| Method | Path | Purpose |
| --- | --- | --- |
| GET, POST, PUT, DELETE | `/reference/{type}/{key}` | Reference data items. GET without a key lists a type. |
| GET | `/reference/lookup/...` | Reference data and tyre lookups |
| GET | `/v1/document-retrieval` | Generated documents |
| GET | `/v1/document-retrieval/{testResultId}` | Media for a test |
| GET | `/feature-flags/VTM` | Feature flags |
| POST | `/log` | Application logs, sent with an API key |

## Request pipeline

MSAL adds the access token to backend calls. These interceptors in `src/app/interceptors` handle the rest:

| Interceptor | What it does |
| --- | --- |
| `ResponseLoggerInterceptor` | Adds the `app-version` and `app-source` headers, compresses and decompresses bodies, logs every response, and warns if one takes over 10 seconds |
| `DelayedRetryInterceptor` | Allows three attempts in total for statuses 0, 408, 502, 503 and 504. It waits 2 seconds, then 4. Document retrieval calls retry on any error status. |
| `ErrorInterceptor` | Sends the user to `/error` on a 500 response |

Failures from `/log`, `/test-types/`, recalls and feature flags do not cause that redirect. Media downloads can also opt out with the `HANDLE_MEDIA_DOWNLOAD_ERRORS` context token and show their own message.

Most technical record and test result calls time out after 30 seconds.

## Compression

Large request and response bodies are sent as gzip encoded in base64. `HttpService` marks a request with a compression header, and `ResponseLoggerInterceptor` does the work through `CompressionService`.

## Caching

Defects, required standards, test stations, test types and reference data use the cashew HTTP cache, with keys from `CacheKeys`. The cache is in memory, so a reload clears it. Each reference data type has its own bucket, cleared when the user changes an item of that type.

## Waiting for the backend

Some updates finish after the request returns. `HttpService.waitForTechRecord` searches by system number until the expected record appears, waiting 3 seconds first and then up to 5 seconds between tries. It is used after a test that [changes the record](/business/test-records#tests-that-change-the-record).

## Adding an endpoint

1. Add a method to `HttpService`, with types from `@dvsa/cvs-type-definitions`.
2. Call it from an effect, and catch errors inside the inner observable.
3. If the data rarely changes, add a `CacheKeys` entry and `withCache`.
4. Decide what a 500 should do. The default is the error page.
5. Add the endpoint to this page.
