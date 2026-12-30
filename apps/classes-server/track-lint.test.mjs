// The click-tracking lint for the Classes browser code (apps/classes-web/scripts/check-track.mjs): fixtures for what it
// rejects, and the real files, so a new unnamed button fails `pnpm classes:test`.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { lintSource } from "../classes-web/scripts/check-track.mjs";

test("a <button> needs data-track, data-action or id; aria-label, title and text are not names", () => {
  assert.equal(lintSource('html`<button type="button" data-track="a.b">x</button>`', "f.js").length, 0);
  assert.equal(lintSource('html`<button data-action="save:${id}">x</button>`', "f.js").length, 0);
  assert.equal(lintSource('html`<button id="release">x</button>`', "f.js").length, 0);
  assert.equal(lintSource('html`<button aria-label="Remove ${name}" title="x">Remove</button>`', "f.js").length, 1);
  assert.equal(lintSource('html`<button data-id="1" aria-labelledby="x">x</button>`', "f.js").length, 1, "data-id and aria-labelledby are not ids");
  assert.equal(lintSource('html`<button type="button" class="${a > b ? "x" : "y"}">x</button>`', "f.js").length, 1, "an > inside ${} does not end the tag early");
  assert.equal(lintSource('html`<button class="${a > b ? "x" : "y"}" data-track="ok">x</button>`', "f.js").length, 0);
  assert.equal(lintSource('x.replace("<button", "<button disabled")', "f.js").length, 0, "the text <button inside a string is not a tag");
});

test("summary toggles, role controls, links without href and HTML files are controls too", () => {
  assert.equal(lintSource("html`<details><summary>Open</summary></details>`", "f.js").length, 1);
  assert.equal(lintSource('html`<details><summary data-track="a.b">Open</summary></details>`', "f.js").length, 0);
  assert.equal(lintSource('html`<div role="button" class="x">Go</div>`', "f.js").length, 1);
  assert.equal(lintSource('html`<div role="tab" data-action="t:1">Go</div>`', "f.js").length, 0);
  assert.equal(lintSource('html`<span role="img" aria-label="x"></span>`', "f.js").length, 0, "not an interactive role");
  assert.equal(lintSource('html`<a class="x" onclick="go()">Go</a>`', "f.js").length, 1, "a link without href is a control");
  assert.equal(lintSource('html`<a href="#/today">Go</a>`', "f.js").length, 0, "a link is named by where it goes");
  assert.equal(lintSource('<body><button type="submit">Sign in</button><summary>More</summary></body>', "page.html").length, 2);
  assert.equal(lintSource('const s = document.createElement("summary");\ns.textContent = "x";', "f.js").length, 1);
});

test("a button made with createElement is named in the lines after it", () => {
  assert.equal(lintSource('const b = document.createElement("button");\nb.type = "button";\nb.dataset.track = "doc.toc";', "f.js").length, 0);
  assert.equal(lintSource('const b = document.createElement("button");\nb.type = "button";\nb.textContent = name;', "f.js").length, 1);
});

test("every hand-written Classes file names its buttons", () => {
  const dir = new URL("../classes-web/public/", import.meta.url);
  const skip = new Set(["track.js", "markdown.js", "worksheet.js"]);
  const problems = readdirSync(dir).filter((f) => /\.(js|html)$/.test(f) && !skip.has(f)).flatMap((f) => lintSource(readFileSync(new URL(f, dir), "utf8"), `public/${f}`));
  assert.deepEqual(problems, []);
});
