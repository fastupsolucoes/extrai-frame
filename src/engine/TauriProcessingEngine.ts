import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open, save } from "@tauri-apps/plugin-dialog";
import { getRuntimeKind, isTauriRuntime } from "@/engine/environment";
import type { ProcessingEngine } from "@/engine/ProcessingEngine";
import {
  SUPPORTED_VIDEO_EXTENSIONS,
  type CapturedFrame,
  type CaptureFrameRequest,
  type ContextExportRequest,
  type ContextExportResult,
  type ConventionalExportRequest,
  type ConventionalExportResult,
  type DesktopPreviewSnapshot,
  type ExtractionEstimate,
  type ExtractionProgressEvent,
  type ExtractionRequest,
  type ExtractionResult,
  type MediaToolsConfig,
  type MediaToolsStatus,
  type MosaicExportRequest,
  type MosaicExportResult,
  type PlaybackSource,
  type RuntimeKind,
  type SaveFileOptions,
  type ScreenCaptureSources,
  type ScreenRecordingRequest,
  type ScreenRecordingResult,
  type ScreenRecordingStatus,
  type VideoMetadata,
} from "@/engine/types";

const EXTRACTION_PROGRESS_EVENT = "extraction://progress";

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

function normalizeConfig(config?: MediaToolsConfig) {
  return {
    ffmpegPath: config?.ffmpegPath?.trim() || null,
    ffprobePath: config?.ffprobePath?.trim() || null,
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
      { config: normalizeConfig(config) }
    );

    return {
      runtime: "tauri",
      ...result,
    };
  }

  async pickVideoFiles(dialogTitle?: string): Promise<string[]> {
    if (!isTauriRuntime()) {
      throw new Error("DESKTOP_RUNTIME_REQUIRED");
    }

    const selected = await open({
      title: dialogTitle,
      multiple: true,
      directory: false,
      filters: [
        {
          name: "Videos",
          extensions: [...SUPPORTED_VIDEO_EXTENSIONS],
        },
      ],
    });

    if (!selected) {
      return [];
    }

    return Array.isArray(selected) ? selected : [selected];
  }

  async pickExportDirectory(dialogTitle?: string): Promise<string | null> {
    if (!isTauriRuntime()) {
      throw new Error("DESKTOP_RUNTIME_REQUIRED");
    }

    const selected = await open({
      title: dialogTitle,
      multiple: false,
      directory: true,
    });

    if (!selected || Array.isArray(selected)) {
      return null;
    }

    return selected;
  }

  async pickSaveFile(options: SaveFileOptions): Promise<string | null> {
    if (!isTauriRuntime()) {
      throw new Error("DESKTOP_RUNTIME_REQUIRED");
    }

    const selected = await save({
      title: options.title,
      defaultPath: options.defaultPath,
      filters: [
        {
          name: options.filterName,
          extensions: options.extensions,
        },
      ],
    });

    return selected ?? null;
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
      config: normalizeConfig(config),
    });
  }

  async preparePlaybackSource(
    filePath: string,
    config?: MediaToolsConfig
  ): Promise<PlaybackSource> {
    if (!isTauriRuntime()) {
      throw new Error("DESKTOP_RUNTIME_REQUIRED");
    }

    return invoke<PlaybackSource>("prepare_playback_source", {
      filePath,
      config: normalizeConfig(config),
    });
  }

  async captureManualFrame(
    request: CaptureFrameRequest,
    config?: MediaToolsConfig
  ): Promise<CapturedFrame> {
    if (!isTauriRuntime()) {
      throw new Error("DESKTOP_RUNTIME_REQUIRED");
    }

    return invoke<CapturedFrame>("capture_manual_frame", {
      request,
      config: normalizeConfig(config),
    });
  }

  async estimateExtraction(
    request: ExtractionRequest,
    config?: MediaToolsConfig
  ): Promise<ExtractionEstimate> {
    if (!isTauriRuntime()) {
      throw new Error("DESKTOP_RUNTIME_REQUIRED");
    }

    return invoke<ExtractionEstimate>("estimate_extraction", {
      request,
      config: normalizeConfig(config),
    });
  }

  async extractFrames(
    request: ExtractionRequest,
    config?: MediaToolsConfig
  ): Promise<ExtractionResult> {
    if (!isTauriRuntime()) {
      throw new Error("DESKTOP_RUNTIME_REQUIRED");
    }

    return invoke<ExtractionResult>("extract_frames", {
      request,
      config: normalizeConfig(config),
    });
  }

  async cancelExtraction(jobId: string): Promise<boolean> {
    if (!isTauriRuntime()) {
      return false;
    }

    return invoke<boolean>("cancel_extraction", { jobId });
  }

  async exportAiContext(
    request: ContextExportRequest,
    config?: MediaToolsConfig
  ): Promise<ContextExportResult> {
    if (!isTauriRuntime()) {
      throw new Error("DESKTOP_RUNTIME_REQUIRED");
    }

    return invoke<ContextExportResult>("export_ai_context", {
      request,
      config: normalizeConfig(config),
    });
  }

  async exportMosaic(
    request: MosaicExportRequest,
    config?: MediaToolsConfig
  ): Promise<MosaicExportResult> {
    if (!isTauriRuntime()) {
      throw new Error("DESKTOP_RUNTIME_REQUIRED");
    }

    return invoke<MosaicExportResult>("export_mosaic", {
      request,
      config: normalizeConfig(config),
    });
  }

  async exportConventional(
    request: ConventionalExportRequest,
    config?: MediaToolsConfig
  ): Promise<ConventionalExportResult> {
    if (!isTauriRuntime()) {
      throw new Error("DESKTOP_RUNTIME_REQUIRED");
    }

    return invoke<ConventionalExportResult>("export_conventional", {
      request,
      config: normalizeConfig(config),
    });
  }

  async listCaptureSources(): Promise<ScreenCaptureSources> {
    if (!isTauriRuntime()) {
      return {
        supported: false,
        virtualBounds: { x: 0, y: 0, width: 1920, height: 1080 },
        displays: [],
        windows: [],
      };
    }

    return invoke<ScreenCaptureSources>("list_capture_sources");
  }

  async captureDesktopPreview(
    config?: MediaToolsConfig
  ): Promise<DesktopPreviewSnapshot> {
    if (!isTauriRuntime()) {
      throw new Error("DESKTOP_RUNTIME_REQUIRED");
    }

    return invoke<DesktopPreviewSnapshot>("capture_desktop_preview", {
      config: normalizeConfig(config),
    });
  }

  async startScreenRecording(
    request: ScreenRecordingRequest,
    config?: MediaToolsConfig
  ): Promise<ScreenRecordingStatus> {
    if (!isTauriRuntime()) {
      throw new Error("DESKTOP_RUNTIME_REQUIRED");
    }

    return invoke<ScreenRecordingStatus>("start_screen_recording", {
      request,
      config: normalizeConfig(config),
    });
  }

  async pauseScreenRecording(): Promise<ScreenRecordingStatus> {
    if (!isTauriRuntime()) {
      throw new Error("DESKTOP_RUNTIME_REQUIRED");
    }

    return invoke<ScreenRecordingStatus>("pause_screen_recording");
  }

  async resumeScreenRecording(): Promise<ScreenRecordingStatus> {
    if (!isTauriRuntime()) {
      throw new Error("DESKTOP_RUNTIME_REQUIRED");
    }

    return invoke<ScreenRecordingStatus>("resume_screen_recording");
  }

  async stopScreenRecording(): Promise<ScreenRecordingResult> {
    if (!isTauriRuntime()) {
      throw new Error("DESKTOP_RUNTIME_REQUIRED");
    }

    return invoke<ScreenRecordingResult>("stop_screen_recording");
  }

  async cancelScreenRecording(): Promise<void> {
    if (!isTauriRuntime()) {
      return;
    }

    await invoke<void>("cancel_screen_recording");
  }

  async getScreenRecordingStatus(): Promise<ScreenRecordingStatus> {
    if (!isTauriRuntime()) {
      return {
        state: "idle",
        elapsedMs: 0,
        segmentsCount: 0,
        region: null,
        fps: 0,
      };
    }

    return invoke<ScreenRecordingStatus>("get_screen_recording_status");
  }

  async subscribeExtractionProgress(
    onProgress: (event: ExtractionProgressEvent) => void
  ): Promise<() => void> {
    if (!isTauriRuntime()) {
      return () => {};
    }

    const unlisten = await listen<ExtractionProgressEvent>(
      EXTRACTION_PROGRESS_EVENT,
      (event) => {
        onProgress(event.payload);
      }
    );

    return unlisten;
  }

  toAssetUrl(filePath: string): string {
    if (!filePath) {
      return "";
    }
    if (!isTauriRuntime()) {
      return filePath;
    }
    return convertFileSrc(filePath);
  }

  async subscribeFileDrop(
    onDrop: (paths: string[]) => void,
    onHoverChange?: (hovering: boolean) => void
  ): Promise<() => void> {
    if (!isTauriRuntime()) {
      return () => {};
    }

    const webview = getCurrentWebview();
    const unlisten = await webview.onDragDropEvent((event) => {
      if (event.payload.type === "over" || event.payload.type === "enter") {
        onHoverChange?.(true);
      } else if (event.payload.type === "leave") {
        onHoverChange?.(false);
      } else if (event.payload.type === "drop") {
        onHoverChange?.(false);
        if (event.payload.paths.length > 0) {
          onDrop(event.payload.paths);
        }
      }
    });

    return unlisten;
  }
}
