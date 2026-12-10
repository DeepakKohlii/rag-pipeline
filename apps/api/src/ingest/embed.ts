import { fileURLToPath } from "node:url";
import { env as hf, pipeline, type FeatureExtractionPipeline } from "@huggingface/transformers";
import { env } from "../env.js";

export const EMBEDDING_MODEL = "Xenova/bge-small-en-v1.5";
const QUERY_PREFIX = "Represent this sentence for searching relevant passages: ";
const BATCH = 16;

hf.cacheDir = env.MODEL_CACHE_DIR ?? fileURLToPath(new URL("../../.models", import.meta.url));

let extractor: Promise<FeatureExtractionPipeline> | null = null;

function getExtractor() {
  extractor ??= pipeline("feature-extraction", EMBEDDING_MODEL, { dtype: "q8" }).catch((err) => {
    extractor = null; // allow a retry after e.g. a network blip while downloading
    throw err;
  });
  return extractor;
}

async function embed(texts: string[]): Promise<number[][]> {
  const fe = await getExtractor();
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += BATCH) {
    const t = await fe(texts.slice(i, i + BATCH), { pooling: "cls", normalize: true });
    out.push(...(t.tolist() as number[][]));
    t.dispose();
  }
  return out;
}

export const embedPassages = (texts: string[]) => embed(texts);
export const embedQuery = async (q: string) => (await embed([QUERY_PREFIX + q]))[0]!;

/** Load the model ahead of the first upload (and download it at build time in prod). */
export const warmEmbedder = () => getExtractor().then(() => undefined);
