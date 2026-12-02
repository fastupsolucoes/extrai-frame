import type {
  CapturedFrame,
  CaptureFrameRequest,
  MediaToolsConfig,
  MediaToolsStatus,
  PlaybackSource,
  RuntimeKind,
  VideoMetadata,
} from "@/engine/types";

export interface ProcessingEngine {
  readonly runtime: RuntimeKind;
  checkMediaTools(config?: MediaToolsConfig): Promise<MediaToolsStatus>;
  pickVideoFiles(dialogTitle?: string): Promise<string[]>;
  probeVideo(
    filePath: string,
    config?: MediaToolsConfig
  ): Promise<VideoMetadata>;
  preparePlaybackSource(
    filePath: string,
    config?: MediaToolsConfig
  ): Promise<PlaybackSource>;
  captureManualFrame(
    request: CaptureFrameRequest,
    config?: MediaToolsConfig
  ): Promise<CapturedFrame>;
  toAssetUrl(filePath: string): string;
  subscribeFileDrop(
    onDrop: (paths: string[]) => void,
    onHoverChange?: (hovering: boolean) => void
  ): Promise<() => void>;
}
