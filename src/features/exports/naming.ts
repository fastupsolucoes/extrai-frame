import type { OutputImageFormat, ResolutionPreset } from "@/engine";
import { computeExportDimensions } from "@/features/ai-context/preview";
import type { SessionFrame } from "@/stores/session-context";

const WINDOWS_RESERVED = new Set([
  "con",
  "prn",
  "aux",
  "nul",
  "com1",
  "com2",
  "com3",
  "com4",
  "com5",
  "com6",
  "com7",
  "com8",
  "com9",
  "lpt1",
  "lpt2",
  "lpt3",
  "lpt4",
  "lpt5",
  "lpt6",
  "lpt7",
  "lpt8",
  "lpt9",
]);

function sanitizeToken(raw: string, fallback: string): string {
  const cleaned = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
  if (!cleaned || WINDOWS_RESERVED.has(cleaned)) {
    return fallback;
  }
  return cleaned;
}

function formatTsSlug(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const total = Math.round(safe);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${String(h).padStart(2, "0")}-${String(m).padStart(2, "0")}-${String(s).padStart(2, "0")}`;
}

export function previewCustomFrameNames(
  frames: SessionFrame[],
  videoFileName: string,
  pattern: string,
  prefix: string,
  outputFormat: OutputImageFormat
): string[] {
  const safePrefix = sanitizeToken(prefix, "frame");
  const videoStem = videoFileName.replace(/\.[^/.]+$/, "");
  const safeVideo = sanitizeToken(videoStem, "video");
  const tpl = pattern.trim() || "{prefix}_{index}_{timestamp}";
  const used = new Set<string>();

  return frames.map((frame, i) => {
    const idxStr = String(i + 1).padStart(3, "0");
    const tsStr = formatTsSlug(frame.timestampSeconds);
    const expanded = tpl
      .replaceAll("{prefix}", safePrefix)
      .replaceAll("{video}", safeVideo)
      .replaceAll("{index}", idxStr)
      .replaceAll("{timestamp}", tsStr)
      .replaceAll("{source}", frame.source);

    let base = expanded
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "_")
      .replace(/^[_-]+|[_-]+$/g, "")
      .slice(0, 80);

    if (!base || WINDOWS_RESERVED.has(base)) {
      base = `frame_${idxStr}_${tsStr}`;
    }

    let candidate = `${base}.${outputFormat}`;
    if (used.has(candidate)) {
      let suffix = 2;
      while (used.has(`${base}_${String(suffix).padStart(2, "0")}.${outputFormat}`)) {
        suffix += 1;
      }
      candidate = `${base}_${String(suffix).padStart(2, "0")}.${outputFormat}`;
    }
    used.add(candidate);
    return candidate;
  });
}

export function estimateMosaicDimensions(
  frames: SessionFrame[],
  columns: number,
  maxImagesPerSheet: number,
  cellWidth: number,
  spacing: number,
  margin: number,
  showHeader: boolean,
  showNumbers: boolean,
  showTimestamps: boolean,
  showDescriptions: boolean
): {
  sheetsCount: number;
  sheetWidth: number;
  sheetHeight: number;
  cellImgHeight: number;
  estimatedTotalBytes: number;
} {
  if (frames.length === 0) {
    return {
      sheetsCount: 0,
      sheetWidth: 0,
      sheetHeight: 0,
      cellImgHeight: 0,
      estimatedTotalBytes: 0,
    };
  }
  const cols = Math.max(1, Math.min(6, columns));
  const perSheet = Math.max(1, Math.min(64, maxImagesPerSheet));
  const cw = Math.max(240, Math.min(1024, cellWidth));
  const sheetsCount = Math.ceil(frames.length / perSheet);
  const firstSheetFrames = Math.min(frames.length, perSheet);
  const rows = Math.ceil(firstSheetFrames / cols);
  const gridCols = sheetsCount > 1 ? cols : Math.min(cols, firstSheetFrames);

  const ref = frames[0]!;
  const ratio = Math.max(0.35, Math.min(1.8, ref.height / Math.max(1, ref.width)));
  const cellImgHeight = Math.max(120, Math.min(960, Math.round(cw * ratio)));

  const textScale = cw >= 480 ? 2 : 1;
  const lineH = 7 * textScale + 4 * textScale;
  const hasTop = showNumbers || showTimestamps;
  let captionH = 0;
  if (hasTop || showDescriptions) {
    captionH = 8 * textScale;
    if (hasTop) captionH += lineH;
    if (showDescriptions) captionH += lineH * 2 + 2 * textScale;
  }

  const headerScale = cw >= 400 ? 2 : 1;
  const headerH = showHeader ? 7 * headerScale + 18 * headerScale : 0;
  const sheetWidth = margin * 2 + gridCols * cw + Math.max(0, gridCols - 1) * spacing;
  const sheetHeight =
    margin * 2 +
    headerH +
    rows * (cellImgHeight + captionH) +
    Math.max(0, rows - 1) * spacing;

  const estimatedTotalBytes = Math.round(sheetWidth * sheetHeight * 0.16 * sheetsCount);
  return {
    sheetsCount,
    sheetWidth,
    sheetHeight,
    cellImgHeight,
    estimatedTotalBytes,
  };
}

export function estimateConventionalBytes(
  frames: SessionFrame[],
  resolution: ResolutionPreset,
  outputFormat: OutputImageFormat,
  quality: number,
  isPdf: boolean
): number {
  const qNorm = Math.max(40, Math.min(100, quality)) / 100;
  const bpp = isPdf
    ? 0.05 + qNorm * 0.13
    : outputFormat === "png"
      ? 0.45
      : outputFormat === "jpg"
        ? 0.04 + qNorm * 0.16
        : 0.03 + qNorm * 0.11;

  let total = isPdf ? 12 * 1024 : 2 * 1024;
  for (const frame of frames) {
    const dims = computeExportDimensions(frame.width, frame.height, resolution);
    total += Math.round(dims.width * dims.height * bpp);
  }
  return total;
}
