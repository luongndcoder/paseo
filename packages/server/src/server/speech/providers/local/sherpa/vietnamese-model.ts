import { createWriteStream, existsSync, statSync } from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type pino from "pino";

export const VIETNOTE_MODEL_ID = "vietnote-zipformer-78m-streaming-int8";
export const VIETNAMESE_SHERPA_MODEL_DIR_NAME = VIETNOTE_MODEL_ID;

const HF_VIETNOTE_REPO = "Kaisye/VietNote-Zipformer-78M-Streaming";
const HF_VIETNOTE_BASE_URL = `https://huggingface.co/${HF_VIETNOTE_REPO}/resolve/main`;
// The officially recommended streaming INT8 files. The three transducer networks live
// under streaming/int8/; tokens.txt is the shared top-level token table from the
// VietNote ASR recipe (examples/microphone.py pairs streaming/int8/* with it).
const REMOTE_MODEL_FILES = {
  "encoder.int8.onnx": "streaming/int8/encoder.int8.onnx",
  "decoder.int8.onnx": "streaming/int8/decoder.int8.onnx",
  "joiner.int8.onnx": "streaming/int8/joiner.int8.onnx",
  "tokens.txt": "tokens.txt",
} as const;

export interface VietnameseSherpaModelFiles {
  modelDir: string;
  encoderPath: string;
  decoderPath: string;
  joinerPath: string;
  tokensPath: string;
}

const LEGACY_VIETNAMESE_MODEL_IDS = new Set(["nemotron-3.5-560ms-int8"]);

// Maps model ids removed from the catalog (NVIDIA Nemotron 3.5) to the current
// Vietnamese model so existing configs keep booting instead of failing validation.
export function migrateLegacyVietnameseModelId(value: unknown): unknown {
  if (typeof value === "string" && LEGACY_VIETNAMESE_MODEL_IDS.has(value.trim().toLowerCase())) {
    return VIETNOTE_MODEL_ID;
  }
  return value;
}

function getCandidateVietNoteDirs(modelsDir?: string | null): string[] {
  const candidates = [
    process.env.PASEO_VIETNOTE_MODEL_DIR?.trim(),
    process.env.PASEO_VIETNAMESE_MODEL_DIR?.trim(),
    modelsDir ? path.join(modelsDir, VIETNOTE_MODEL_ID) : undefined,
    path.join(os.homedir(), ".paseo", "models", "local-speech", VIETNOTE_MODEL_ID),
  ].filter((value): value is string => Boolean(value && value.length > 0));

  return Array.from(new Set(candidates.map((dir) => path.resolve(dir))));
}

function resolveFromDirSync(dir: string): VietnameseSherpaModelFiles | null {
  const encoderPath = path.join(dir, "encoder.int8.onnx");
  const decoderPath = path.join(dir, "decoder.int8.onnx");
  const joinerPath = path.join(dir, "joiner.int8.onnx");
  const tokensPath = path.join(dir, "tokens.txt");

  for (const filePath of [encoderPath, decoderPath, joinerPath, tokensPath]) {
    try {
      const stat = statSync(filePath);
      if (!stat.isFile() || stat.size === 0) {
        return null;
      }
    } catch {
      return null;
    }
  }

  return {
    modelDir: dir,
    encoderPath,
    decoderPath,
    joinerPath,
    tokensPath,
  };
}

export function resolveInstalledVietNoteModelSync(
  modelsDir?: string | null,
): VietnameseSherpaModelFiles | null {
  for (const dir of getCandidateVietNoteDirs(modelsDir)) {
    const resolved = resolveFromDirSync(dir);
    if (resolved) {
      return resolved;
    }
  }
  return null;
}

export function isVietNoteModelInstalledSync(modelsDir?: string | null): boolean {
  return resolveInstalledVietNoteModelSync(modelsDir) !== null;
}

export async function isVietnameseDictationModelInstalled(modelsDir: string): Promise<boolean> {
  return isVietNoteModelInstalledSync(modelsDir);
}

export function getVietnameseDictationModelDirectory(modelsDir: string): string {
  const installed = resolveInstalledVietNoteModelSync(modelsDir);
  if (installed) {
    return installed.modelDir;
  }
  return path.join(modelsDir, VIETNOTE_MODEL_ID);
}

async function downloadFileToPath(
  url: string,
  targetPath: string,
  signal?: AbortSignal,
): Promise<void> {
  const tmpPath = `${targetPath}.part-${process.pid}-${Date.now()}`;
  const response = await fetch(url, { redirect: "follow", signal });
  if (!response.ok || !response.body) {
    throw new Error(`HTTP ${response.status} ${response.statusText} while downloading ${url}`);
  }
  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  const nodeStream = Readable.fromWeb(response.body as never);
  try {
    await pipeline(nodeStream, createWriteStream(tmpPath), { signal });
    await fs.rename(tmpPath, targetPath);
  } catch (error) {
    await fs.rm(tmpPath, { force: true }).catch(() => undefined);
    throw error;
  }
}

export async function ensureVietNoteSherpaModel(
  modelsDir: string,
  logger: pino.Logger,
  signal?: AbortSignal,
): Promise<VietnameseSherpaModelFiles> {
  const log = logger.child({
    component: "vietnote-sherpa-model",
    model: VIETNOTE_MODEL_ID,
  });

  const existing = resolveInstalledVietNoteModelSync(modelsDir);
  if (existing) {
    log.info(
      { modelDir: existing.modelDir },
      "Resolved installed VietNote Zipformer ASR model on disk",
    );
    return existing;
  }

  const targetDir = path.join(path.resolve(modelsDir), VIETNOTE_MODEL_ID);
  await fs.mkdir(targetDir, { recursive: true });

  log.info(
    { targetDir, repo: HF_VIETNOTE_REPO },
    "Downloading VietNote Zipformer ASR model files from HuggingFace",
  );

  for (const [fileName, remotePath] of Object.entries(REMOTE_MODEL_FILES)) {
    const destPath = path.join(targetDir, fileName);
    if (existsSync(destPath)) {
      try {
        const stat = await fs.stat(destPath);
        if (stat.isFile() && stat.size > 0) {
          continue;
        }
      } catch {
        // continue to download
      }
    }
    const url = `${HF_VIETNOTE_BASE_URL}/${remotePath}`;
    log.info({ fileName, url }, "Downloading VietNote model file");
    await downloadFileToPath(url, destPath, signal);
  }

  const resolved = resolveFromDirSync(targetDir);
  if (!resolved) {
    throw new Error(
      `VietNote model download completed at ${targetDir}, but required ONNX files were not found`,
    );
  }

  log.info({ modelDir: resolved.modelDir }, "VietNote Zipformer ASR model ready");
  return resolved;
}

export async function ensureVietnameseDictationModel(options: {
  modelsDir: string;
  logger: pino.Logger;
  signal?: AbortSignal;
}): Promise<string> {
  const resolved = await ensureVietNoteSherpaModel(
    options.modelsDir,
    options.logger,
    options.signal,
  );
  return resolved.modelDir;
}
