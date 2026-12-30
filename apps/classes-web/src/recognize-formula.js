import { env } from "onnxruntime-web";
import { InferenceEngine, isStrokeMeaningful, loadVocab, preprocessStrokes } from "ink-on/core";

const base = "/math-input/";
env.wasm.numThreads = 1;
env.wasm.wasmPaths = new URL(base, location.origin).href;
const engine = new InferenceEngine({
  encoderUrl: base + "encoder_int8.onnx", decoderUrl: base + "decoder_int8.onnx",
  executionProvider: "wasm", beamWidth: 3,
});
export async function recognize(strokes) {
  if (!isStrokeMeaningful(strokes)) throw Error("Write an expression before converting.");
  const input = preprocessStrokes(strokes);
  const vocab = await loadVocab(base + "vocab.json");
  const result = await engine.recognize(input, vocab, "expression");
  if (!result.latex.trim()) throw Error("No formula recognized. Try writing it again.");
  return result.latex;
}
