import type {
  MediaToolsConfig,
  MediaToolsStatus,
  RuntimeKind,
  VideoMetadata,
} from "@/engine/types";

export interface ProcessingEngine {
  readonly runtime: RuntimeKind;
  checkMediaTools(config?: MediaToolsConfig): Promise<MediaToolsStatus>;
  probeVideo(
    filePath: string,
    config?: MediaToolsConfig
  ): Promise<VideoMetadata>;
}
