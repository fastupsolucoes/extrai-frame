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
  filePath: string;
  fileName: string;
  extension: string;
  fileSizeBytes: number;
  durationSeconds: number;
  width: number;
  height: number;
  fps: number;
  codec: string;
  pixFmt: string | null;
  formatName: string;
  needsProxy: boolean;
}

export interface PlaybackSource {
  originalPath: string;
  playbackPath: string;
  isProxy: boolean;
}

export type FrameSource =
  | "manual"
  | "interval"
  | "count"
  | "range"
  | "full"
  | "smart";

export interface CaptureFrameRequest {
  videoId: string;
  filePath: string;
  timestampSeconds: number;
  sequenceNumber: number;
}

export interface CapturedFrame {
  id: string;
  videoId: string;
  sequenceNumber: number;
  timestampSeconds: number;
  fileName: string;
  filePath: string;
  thumbnailPath: string;
  width: number;
  height: number;
  source: FrameSource;
}

export type ExtractionMethod =
  | "smart"
  | "interval"
  | "count"
  | "range"
  | "manual"
  | "full";

export type ExtractionMode = "full" | "interval" | "count" | "range";

export type RangeSubMode = "interval" | "count" | "full";

export type OutputImageFormat = "png" | "jpg" | "webp";

export type ResolutionPreset = "original" | "p1080" | "p720" | "p480";

export interface ExtractionRequest {
  jobId: string;
  videoId: string;
  filePath: string;
  mode: ExtractionMode;
  intervalSeconds: number | null;
  frameCount: number | null;
  rangeStart: number | null;
  rangeEnd: number | null;
  rangeSubMode: RangeSubMode | null;
  resolution: ResolutionPreset;
  outputFormat: OutputImageFormat;
  quality: number;
}

export interface ExtractionEstimate {
  estimatedFrames: number;
  estimatedDiskBytes: number;
  effectiveDurationSeconds: number;
  outputWidth: number;
  outputHeight: number;
  isHighVolume: boolean;
  requiresConfirmation: boolean;
}

export type ExtractionPhase =
  | "preparing"
  | "extracting"
  | "finalizing"
  | "completed"
  | "cancelled"
  | "failed";

export interface ExtractionProgressEvent {
  jobId: string;
  videoId: string;
  phase: ExtractionPhase;
  processedFrames: number;
  estimatedTotalFrames: number;
  percent: number;
  elapsedMs: number;
  estimatedRemainingMs: number | null;
}

export interface ExtractionResult {
  jobId: string;
  videoId: string;
  frames: CapturedFrame[];
  totalFrames: number;
  totalDiskBytes: number;
  elapsedMs: number;
  cancelled: boolean;
}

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
