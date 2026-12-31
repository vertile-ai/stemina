# Review activity

With a read-only `DATABASE_URL`, run `node scripts/activity.mjs --app play --actor USER_ID` or `node scripts/activity.mjs --request REQUEST_ID`. Use `--help` for other filters. The timeline shows browser reports and server audits in order of receipt. Browser events can arrive after a change of account. Use the audit entry to identify who performed a server action. Keep identifiers private.

Play and Classes return an `X-Request-Id` on API responses. To export request spans, set `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` to the HTTPS OTLP/HTTP traces URL (including `/v1/traces`) and `STEMINA_OTLP_TOKEN` to its bearer secret on the servers only. The optional export sends route patterns, status, timing, deployment and correlation IDs. Never expose the receiver secret in a browser build.
