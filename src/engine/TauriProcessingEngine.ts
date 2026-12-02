import { invoke } from "@tauri-apps/api/core";
import { getRuntimeKind, isTauriRuntime } from "@/engine/environment";
import type { ProcessingEngine } from "@/engine/ProcessingEngine";
import type {
  MediaToolsConfig,
  MediaToolsStatus,
  RuntimeKind,
  VideoMetadata,
} from "@/engine/types";

function browserUnavailableStatus(): MediaToolsStatus {
  const unavailable = {
    available: false,
    source: "none" as const,
    path: null,
    version: null,
    error: "DESKTOP_RUNTIME_REQUIRED",
  };

  return {
    runtime: "browser",
    ffmpeg: unavailable,
    ffprobe: unavailable,
  };
}

export class TauriProcessingEngine implements ProcessingEngine {
  get runtime(): RuntimeKind {
    return getRuntimeKind();
  }

  async checkMediaTools(config?: MediaToolsConfig): Promise<MediaToolsStatus> {
    if (!isTauriRuntime()) {
      return browserUnavailableStatus();
    }

    const result = await invoke<Omit<MediaToolsStatus, "runtime">>(
      "check_media_tools",
      {
        config: {
          ffmpegPath: config?.ffmpegPath?.trim() || null,
          ffprobePath: config?.ffprobePath?.trim() || null,
        },
      }
    );

    return {
      runtime: "tauri",
      ...result,
    };
  }

  async probeVideo(
    filePath: string,
    config?: MediaToolsConfig
  ): Promise<VideoMetadata> {
    if (!isTauriRuntime()) {
      throw new Error("DESKTOP_RUNTIME_REQUIRED");
    }

    return invoke<VideoMetadata>("probe_video", {
      filePath,
      config: {
        ffmpegPath: config?.ffmpegPath?.trim() || null,
        ffprobePath: config?.ffprobePath?.trim() || null,
      },
    });
  }
}
