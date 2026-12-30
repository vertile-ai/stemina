import { createHash } from "node:crypto";
import { cp, mkdir, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";

const out = "public/math-input";
await mkdir(out, { recursive: true });
const modules = "../../node_modules";
await cp(`${modules}/mathlive/mathlive.min.mjs`, `${out}/mathlive.mjs`);
await cp(`${modules}/mathlive/fonts`, `${out}/fonts`, { recursive: true });
await cp(`${modules}/mathlive/LICENSE.txt`, `${out}/MathLive-LICENSE.txt`);
for (const name of ["ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"]) {
  await cp(`${modules}/onnxruntime-web/dist/${name}`, `${out}/${name}`);
}
await cp(`${modules}/ink-on/LICENSE`, `${out}/ink-on-LICENSE.txt`);
execFileSync("esbuild", ["src/recognize-formula.js", "--bundle", "--format=esm", "--minify",
  `--alias:onnxruntime-web=${modules}/onnxruntime-web/dist/ort.wasm.min.mjs`, `--outfile=${out}/recognize.js`], { stdio: "inherit" });

// The open-source ink-on v0.1.0 release distributes CoMER's quantized models separately from npm.
const assets = {
  "encoder_int8.onnx": "272f17c7b120db61db6cd8d77e695d0139144044abd57d9b23284435a5d916fa",
  "decoder_int8.onnx": "658901d81ca3aa4b62b0da262e8fe67ebcfdac19cfb52ca2cfd076bebd481088",
  "vocab.json": "6ef75b588049981d2b5b2ceedcc7066dddcbb0c7d04ee2cbfb0ec861f192a850",
};
await Promise.all(Object.entries(assets).map(async ([name, digest]) => {
  const response = await fetch("https://github.com/kimseungdae/ink-on/releases/download/v0.1.0/" + name);
  if (!response.ok) throw Error(`Cannot download ${name}: ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (createHash("sha256").update(bytes).digest("hex") !== digest) throw Error("Unexpected model checksum: " + name);
  await writeFile(`${out}/${name}`, bytes);
}));
