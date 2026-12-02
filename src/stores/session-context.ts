import { createContext, useContext } from "react";
import type {
  CapturedFrame,
  ExtractionEstimate,
  ExtractionMode,
  ExtractionProgressEvent,
  ExtractionResult,
  OutputImageFormat,
  RangeSubMode,
  ResolutionPreset,
  SmartExtractionOptions,
  SmartProfile,
  VideoMetadata,
} from "@/engine";

export interface SessionVideo {
  id: string;
  metadata: VideoMetadata;
  playbackPath: string | null;
  playbackUrl: string | null;
  isProxy: boolean;
  preparingPlayback: boolean;
  playbackError: string | null;
  rangeStart: number | null;
  rangeEnd: number | null;
}

export interface ImportErrorItem {
  id: string;
  fileName: string;
  reasonCode: string;
}

export interface ExtractionConfig {
  mode: ExtractionMode;
  intervalSeconds: number;
  frameCount: number;
  rangeSubMode: RangeSubMode;
  smartOptions: SmartExtractionOptions;
  resolution: ResolutionPreset;
  outputFormat: OutputImageFormat;
  quality: number;
  preserveManual: boolean;
}

export interface ExtractionJobState {
  running: boolean;
  jobId: string | null;
  videoId: string | null;
  progress: ExtractionProgressEvent | null;
  errorCode: string | null;
  errorDetail: string | null;
  cancelled: boolean;
  lastResult: ExtractionResult | null;
}

export interface SessionContextValue {
  videos: SessionVideo[];
  activeVideoId: string | null;
  activeVideo: SessionVideo | null;
  frames: CapturedFrame[];
  activeVideoFrames: CapturedFrame[];
  importErrors: ImportErrorItem[];
  importing: boolean;
  capturing: boolean;
  isDraggingFiles: boolean;
  extractionConfig: ExtractionConfig;
  extractionEstimate: ExtractionEstimate | null;
  estimating: boolean;
  estimateError: string | null;
  extractionJob: ExtractionJobState;
  pickAndImportVideos: () => Promise<void>;
  importVideoPaths: (paths: string[]) => Promise<void>;
  selectVideo: (videoId: string) => void;
  removeVideo: (videoId: string) => void;
  setVideoRange: (
    videoId: string,
    rangeStart: number | null,
    rangeEnd: number | null
  ) => void;
  captureFrameAt: (
    videoId: string,
    timestampSeconds: number
  ) => Promise<CapturedFrame | null>;
  removeFrame: (frameId: string) => void;
  clearImportErrors: () => void;
  updateExtractionConfig: (patch: Partial<ExtractionConfig>) => void;
  applySmartProfile: (profile: SmartProfile) => void;
  updateSmartOptions: (patch: Partial<SmartExtractionOptions>) => void;
  startExtraction: () => Promise<ExtractionResult | null>;
  cancelActiveExtraction: () => Promise<void>;
  toAssetUrl: (filePath: string) => string;
}

export const SessionContext = createContext<SessionContextValue | null>(null);

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error("useSession must be used within SessionProvider");
  }
  return ctx;
}
