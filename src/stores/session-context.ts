import { createContext, useContext } from "react";
import type { CapturedFrame, VideoMetadata } from "@/engine";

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
