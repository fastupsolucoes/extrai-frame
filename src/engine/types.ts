export type RuntimeKind = "tauri" | "browser";

export type BinarySource = "custom" | "bundled" | "path" | "none";

export interface BinaryStatus {
  available: boolean;
  source: BinarySource;
  path: string | null;
  version: string | null;
  error: string | null;
}

export interface MediaToolsStatus {
  runtime: RuntimeKind;
  ffmpeg: BinaryStatus;
  ffprobe: BinaryStatus;
}

export interface MediaToolsConfig {
  ffmpegPath?: string | null;
  ffprobePath?: string | null;
}

export interface VideoMetadata {
  fileName: string;
  fileSizeBytes: number;
  durationSeconds: number;
  width: number;
  height: number;
  fps: number;
  codec: string;
  formatName: string;
}

export type ExtractionMethod =
  | "smart"
  | "interval"
  | "count"
  | "range"
  | "manual"
  | "full";

export type ExtractionProfile =
  | "ui"
  | "bugs"
  | "tutorials"
  | "general"
  | "compact"
  | "detailed"
  | "custom";

export const SUPPORTED_VIDEO_EXTENSIONS = [
  "mp4",
  "mov",
  "mkv",
  "avi",
  "webm",
] as const;
