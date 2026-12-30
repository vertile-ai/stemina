import http from "node:http";
import { createReadStream, createWriteStream, existsSync, realpathSync, statSync, unlinkSync } from "node:fs";
import { resolve, join, sep } from "node:path";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { verifyTicket, signTicket } from "./tickets.mjs";

const source = realpathSync(process.env.SACE_ROOT);
const uploads = realpathSync(process.env.CLASSES_FILES);
function fail(status, message) { throw Object.assign(new Error(message), { status }); }
function diskPath(item) {
  if (item.source) {
    const path = resolve(source, item.source);
    if (!path.startsWith(source + sep) || realpathSync(path) !== path) fail(404, "File unavailable.");
    return path;
  }
  if (!/^[0-9a-f-]{36}$/i.test(item.id)) fail(404, "Invalid file.");
  return join(uploads, item.id);
}
function attachmentHeaders(res, type, name) {
  res.setHeader(
    "Content-Security-Policy",
    "sandbox; default-src 'none'; style-src 'unsafe-inline'",
  );
  if (/^application\/(msword|vnd\.)/.test(type))
    res.setHeader(
      "Content-Disposition",
      "attachment; filename*=UTF-8''" + encodeURIComponent(name),
    );
}
function sendFile(req, res, path, type) {
  if (!existsSync(path)) fail(404, "File unavailable.");
  const size = statSync(path).size;
  res.setHeader("Content-Type", type);
  res.setHeader("Accept-Ranges", "bytes");
  let start = 0,
    end = size - 1;
  if (req.headers.range) {
    const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
    if (!m || Number(m[1]) >= size || (m[2] && Number(m[2]) < Number(m[1]))) {
      res.writeHead(416, { "Content-Range": "bytes */" + size });
      return res.end();
    }
    start = Number(m[1]);
    end = m[2] ? Math.min(Number(m[2]), end) : end;
    res.statusCode = 206;
    res.setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
  }
  res.setHeader("Content-Length", end - start + 1);
  if (!size || req.method === "HEAD") return res.end();
  createReadStream(path, { start, end })
    .on("error", () => res.destroy())
    .pipe(res);
}

http.createServer(async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, PUT, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Range");
  const json = value => { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(value)); };
  try {
    if (req.method === "OPTIONS") return res.writeHead(204).end();
    const { pathname } = new URL(req.url, "http://localhost");
    const ticket = verifyTicket(pathname.slice(1));
    if (ticket.op === "read" && ["GET", "HEAD"].includes(req.method)) {
      attachmentHeaders(res, ticket.file.type, ticket.file.name);
      return sendFile(req, res, diskPath(ticket.file), ticket.file.type);
    }
    if (ticket.op !== "write" || req.method !== "PUT") fail(403, "Invalid operation.");
    const dest = diskPath(ticket.file);
    let count = 0;
    const out = createWriteStream(dest, { flags: "wx", mode: 0o600 });
    let created = false;
    out.on("open", () => { created = true; });
    try {
      await pipeline(req, new Transform({ transform(chunk, enc, done) {
        count += chunk.length;
        if (count > ticket.size) return done(new Error("File too large."));
        done(null, chunk);
      }}), out);
      if (count !== ticket.size || !count) fail(400, "Incomplete upload.");
      return json({ receipt: signTicket({ ...ticket, op: "stored" }) });
    } catch (error) {
      if (created) unlinkSync(dest);
      throw error;
    }
  } catch (error) {
    if (!res.headersSent && !res.destroyed) {
      res.statusCode = error.status || 404;
      json({ error: "Object unavailable." });
    }
  }
}).listen(process.env.CLASSES_SOCKET || Number(process.env.CLASSES_STORAGE_PORT || 5190),
  ...(process.env.CLASSES_SOCKET ? [] : ["127.0.0.1"]));
