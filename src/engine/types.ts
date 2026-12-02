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

export type ChangeReason =
  | "initialFrame"
  | "sceneChange"
  | "regionChange"
  | "structuralChange";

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
  changeScore?: number;
  changeReason?: ChangeReason;
}

export type ExtractionMethod =
  | "smart"
  | "interval"
  | "count"
  | "range"
  | "manual"
  | "full";

export type ExtractionMode = "smart" | "interval" | "count" | "range" | "full";

export type SmartProfile =
  | "ui"
  | "bugs"
  | "tutorials"
  | "general"
  | "compact"
  | "detailed"
  | "custom";

export interface SmartExtractionOptions {
  profile: SmartProfile;
  sensitivity: number;
  similarityThreshold: number;
  minIntervalSeconds: number;
  maxFrames: number;
  removeDuplicates: boolean;
  skipDarkFrames: boolean;
}

export const SMART_PROFILE_PRESETS: Record<
  SmartProfile,
  SmartExtractionOptions
> = {
  ui: {
    profile: "ui",
    sensitivity: 72,
    similarityThreshold: 92,
    minIntervalSeconds: 0.8,
    maxFrames: 40,
    removeDuplicates: true,
    skipDarkFrames: true,
  },
  bugs: {
    profile: "bugs",
    sensitivity: 85,
    similarityThreshold: 95,
    minIntervalSeconds: 0.4,
    maxFrames: 60,
    removeDuplicates: true,
    skipDarkFrames: false,
  },
  tutorials: {
    profile: "tutorials",
    sensitivity: 65,
    similarityThreshold: 90,
    minIntervalSeconds: 1.2,
    maxFrames: 45,
    removeDuplicates: true,
    skipDarkFrames: true,
  },
  general: {
    profile: "general",
    sensitivity: 50,
    similarityThreshold: 85,
    minIntervalSeconds: 1.5,
    maxFrames: 35,
    removeDuplicates: true,
    skipDarkFrames: true,
  },
  compact: {
    profile: "compact",
    sensitivity: 55,
    similarityThreshold: 88,
    minIntervalSeconds: 2.0,
    maxFrames: 15,
    removeDuplicates: true,
    skipDarkFrames: true,
  },
  detailed: {
    profile: "detailed",
    sensitivity: 80,
    similarityThreshold: 94,
    minIntervalSeconds: 0.5,
    maxFrames: 80,
    removeDuplicates: true,
    skipDarkFrames: true,
  },
  custom: {
    profile: "custom",
    sensitivity: 70,
    similarityThreshold: 92,
    minIntervalSeconds: 0.8,
    maxFrames: 40,
    removeDuplicates: true,
    skipDarkFrames: true,
  },
};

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
  smartOptions: SmartExtractionOptions | null;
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
  | "analyzing"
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

export interface SmartExtractionStats {
  analyzedSamples: number;
  discardedDuplicates: number;
  discardedDarkFrames: number;
  selectedFrames: number;
  reductionPercent: number;
}

export interface ExtractionResult {
  jobId: string;
  videoId: string;
  frames: CapturedFrame[];
  totalFrames: number;
  totalDiskBytes: number;
  elapsedMs: number;
  cancelled: boolean;
  smartStats?: SmartExtractionStats;
}

export type ExtractionProfile = SmartProfile;

export type ContextExportKind = "folder" | "zip" | "markdownOnly" | "jsonOnly";

export interface ContextVideoSummary {
  fileName: string;
  extension: string;
  fileSizeBytes: number;
  durationSeconds: number;
  width: number;
  height: number;
  fps: number;
  codec: string;
  formatName: string;
}

export interface ContextFrameInput {
  filePath: string;
  timestampSeconds: number;
  width: number;
  height: number;
  source: FrameSource;
  important: boolean;
  description: string;
  notes: string;
  changeReason?: ChangeReason;
}

export interface ContextExportRequest {
  kind: ContextExportKind;
  destinationPath: string;
  overwrite: boolean;
  language: string;
  templateId: string;
  title: string;
  objective: string;
  generalDescription: string;
  instructions: string;
  additionalInfo: string;
  video: ContextVideoSummary;
  frames: ContextFrameInput[];
  resolution: ResolutionPreset;
  outputFormat: OutputImageFormat;
  quality: number;
  includeMosaic?: boolean;
}

export interface ContextExportResult {
  outputPath: string;
  kind: ContextExportKind;
  exportedFrames: number;
  totalBytes: number;
  filesWritten: string[];
}

export type MosaicExportKind = "singleImage" | "folder" | "zip";

export interface MosaicExportRequest {
  kind: MosaicExportKind;
  destinationPath: string;
  overwrite: boolean;
  title: string;
  language: string;
  columns: number;
  maxImagesPerSheet: number;
  cellWidth: number;
  spacing: number;
  margin: number;
  backgroundHex: string;
  showHeader: boolean;
  showNumbers: boolean;
  showTimestamps: boolean;
  showDescriptions: boolean;
  outputFormat: OutputImageFormat;
  quality: number;
  frames: ContextFrameInput[];
}

export interface MosaicExportResult {
  outputPath: string;
  kind: MosaicExportKind;
  sheetsGenerated: number;
  exportedFrames: number;
  sheetWidth: number;
  sheetHeight: number;
  totalBytes: number;
  filesWritten: string[];
}

export type ConventionalExportKind =
  | "imagesFolder"
  | "imagesZip"
  | "pdfDocument";

export type PdfLayoutMode = "onePerPageLandscape" | "twoPerPagePortrait";

export interface ConventionalExportRequest {
  kind: ConventionalExportKind;
  destinationPath: string;
  overwrite: boolean;
  language: string;
  title: string;
  namingPattern: string;
  prefix: string;
  resolution: ResolutionPreset;
  outputFormat: OutputImageFormat;
  quality: number;
  pdfLayout: PdfLayoutMode;
  video: ContextVideoSummary;
  frames: ContextFrameInput[];
}

export interface ConventionalExportResult {
  outputPath: string;
  kind: ConventionalExportKind;
  exportedFrames: number;
  totalBytes: number;
  filesWritten: string[];
}

export type ScreenCaptureMode = "fullScreen" | "window" | "region";

export interface ScreenRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DisplayInfo {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  isPrimary: boolean;
}

export interface WindowInfo {
  id: string;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ScreenCaptureSources {
  supported: boolean;
  virtualBounds: ScreenRegion;
  displays: DisplayInfo[];
  windows: WindowInfo[];
}

export interface DesktopPreviewSnapshot {
  filePath: string;
  bounds: ScreenRegion;
}

export interface ScreenRecordingRequest {
  mode: ScreenCaptureMode;
  region: ScreenRegion;
  fps: number;
  drawMouse: boolean;
  label: string;
}

export type ScreenRecordingState = "idle" | "recording" | "paused";

export interface ScreenRecordingStatus {
  state: ScreenRecordingState;
  elapsedMs: number;
  segmentsCount: number;
  region: ScreenRegion | null;
  fps: number;
}

export interface ScreenRecordingResult {
  filePath: string;
  fileName: string;
  elapsedMs: number;
  segmentsCount: number;
  fileSizeBytes: number;
}

export interface SaveFileOptions {
  title?: string;
  defaultPath?: string;
  filterName: string;
  extensions: string[];
}

export const SUPPORTED_VIDEO_EXTENSIONS = [
  "mp4",
  "mov",
  "mkv",
  "avi",
  "webm",
] as const;
