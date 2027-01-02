# Review activity

With a read-only `DATABASE_URL`, run `node scripts/activity.mjs --app play --actor USER_ID` or `node scripts/activity.mjs --request REQUEST_ID`. Use `--help` for other filters. The timeline shows browser reports and server audits in order of receipt. Browser events can arrive after a change of account. Use the audit entry to identify who performed a server action. Keep identifiers private.

## Connect Vertile Observability

Configure both Play API and Classes on the server only. Set `OBSERVABILITY_ENDPOINT` to the service origin (for example `http://127.0.0.1:34318` in local development) and `OBSERVABILITY_TOKEN` to the STEMina project bearer secret. Hosted environments require HTTPS. Omit both settings to disable export. Never expose the token in a browser build.

Play and Classes return an `X-Request-Id` on API responses and send a request span to `/v1/traces`. Look up the same request ID in the service's logs. Each span includes the route pattern, status, timing, deployment and correlation IDs.

After a successful local `client_events` write, the API forwards a reduced batch to `/v1/rum/activity`. Browser opt-outs still apply. The service receives a project-keyed, app-specific visit pseudonym, event types, fixed screen names, timings, request IDs, methods, statuses and error categories. Account IDs, raw visit IDs, URL parameters, click labels, submitted work, IP addresses, browser details and error messages stay out of the export. Rotating the token changes the pseudonym for future batches. Account deletion, audit history and school rankings continue to use the product database.

Both exports run asynchronously with a three-second timeout. A service outage can leave gaps in the remote timeline without blocking the application.

Use the server logger in `apps/classes-server/observability.mjs` for a final business failure before the handler returns. Choose the logger that owns the operation, even if a different role initiated the request.

```js
log.teacher.error(error, {
  code: "HOMEWORK_REVIEW_FAILED", operation: "homework.review",
  message: "Could not save homework review",
});
```

Use `log.play`, `log.student`, `log.teacher`, `log.parent` or `log.shared`. Use shared for common Classes services such as mail delivery. The last failure stays on the request span even for HTTP 200. Keep the message fixed and suitable for a lock screen. Never include exception text, answers, names or recipients. Other Classes API and browser errors use the server-side role when known and Shared otherwise. Normal validation failures and cancellations do not need reporting.

## E2E traffic

Authenticated Play and Classes requests use the server's test mailbox list. The isolated local E2E runtime also sets `STEMINA_E2E_NO_EXTERNAL=1`. Logs and traces retain the original status, error level and `traffic=real|e2e`. Anonymous requests without a verified test identity default to real. Never send mailbox addresses to the collector.

Only the two deliberate AI-off probes to `POST /api/mina` and `POST /api/mina/aside` send `x-e2e-expected-status: 503` together with `x-stemina-no-ai: 1`. The server checks the test identity, route, actual status and Mina's unavailable error before emitting `expectedError=true`. Unexpected errors remain eligible for phone alerts.
