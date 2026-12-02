import type {
  CapturedFrame,
  CaptureFrameRequest,
  ContextExportRequest,
  ContextExportResult,
  ConventionalExportRequest,
  ConventionalExportResult,
  ExtractionEstimate,
  ExtractionProgressEvent,
  ExtractionRequest,
  ExtractionResult,
  MediaToolsConfig,
  MediaToolsStatus,
  MosaicExportRequest,
  MosaicExportResult,
  PlaybackSource,
  RuntimeKind,
  SaveFileOptions,
  VideoMetadata,
} from "@/engine/types";

export interface ProcessingEngine {
  readonly runtime: RuntimeKind;
  checkMediaTools(config?: MediaToolsConfig): Promise<MediaToolsStatus>;
  pickVideoFiles(dialogTitle?: string): Promise<string[]>;
  pickExportDirectory(dialogTitle?: string): Promise<string | null>;
  pickSaveFile(options: SaveFileOptions): Promise<string | null>;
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
  estimateExtraction(
    request: ExtractionRequest,
    config?: MediaToolsConfig
  ): Promise<ExtractionEstimate>;
  extractFrames(
    request: ExtractionRequest,
    config?: MediaToolsConfig
  ): Promise<ExtractionResult>;
  cancelExtraction(jobId: string): Promise<boolean>;
  exportAiContext(
    request: ContextExportRequest,
    config?: MediaToolsConfig
  ): Promise<ContextExportResult>;
  exportMosaic(
    request: MosaicExportRequest,
    config?: MediaToolsConfig
  ): Promise<MosaicExportResult>;
  exportConventional(
    request: ConventionalExportRequest,
    config?: MediaToolsConfig
  ): Promise<ConventionalExportResult>;
  subscribeExtractionProgress(
    onProgress: (event: ExtractionProgressEvent) => void
  ): Promise<() => void>;
  toAssetUrl(filePath: string): string;
  subscribeFileDrop(
    onDrop: (paths: string[]) => void,
    onHoverChange?: (hovering: boolean) => void
  ): Promise<() => void>;
}
