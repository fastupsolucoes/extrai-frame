import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import {
  SMART_PROFILE_PRESETS,
  type CapturedFrame,
  type ContextExportRequest,
  type ContextExportResult,
  type ConventionalExportRequest,
  type ConventionalExportResult,
  type DesktopPreviewSnapshot,
  type ExtractionEstimate,
  type ExtractionRequest,
  type ExtractionResult,
  type MediaToolsConfig,
  type MosaicExportRequest,
  type MosaicExportResult,
  type ProcessingEngine,
  type SaveFileOptions,
  type ScreenCaptureSources,
  type ScreenRecordingRequest,
  type ScreenRecordingResult,
  type ScreenRecordingStatus,
  type SmartExtractionOptions,
  type SmartProfile,
} from "@/engine";
import { usePreferences } from "@/stores/preferences-context";
import {
  SessionContext,
  type ExtractionConfig,
  type ExtractionJobState,
  type ImportErrorItem,
  type SessionContextValue,
  type SessionFrame,
  type SessionVideo,
} from "@/stores/session-context";

const DEFAULT_EXTRACTION_CONFIG: ExtractionConfig = {
  mode: "smart",
  intervalSeconds: 1,
  frameCount: 20,
  rangeSubMode: "interval",
  smartOptions: { ...SMART_PROFILE_PRESETS.ui },
  resolution: "original",
  outputFormat: "png",
  quality: 90,
  preserveManual: true,
};

const INITIAL_JOB_STATE: ExtractionJobState = {
  running: false,
  jobId: null,
  videoId: null,
  progress: null,
  errorCode: null,
  errorDetail: null,
  cancelled: false,
  lastResult: null,
};

const INITIAL_RECORDING_STATUS: ScreenRecordingStatus = {
  state: "idle",
  elapsedMs: 0,
  segmentsCount: 0,
  region: null,
  fps: 0,
};

function toSessionFrame(frame: CapturedFrame): SessionFrame {
  return {
    ...frame,
    discarded: false,
    important: false,
    description: "",
    notes: "",
  };
}

function extractFileName(filePath: string): string {
  const parts = filePath.split(/[/\\]/);
  return parts[parts.length - 1] || filePath;
}

function classifyErrorCode(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes("UNSUPPORTED_EXTENSION")) return "unsupportedExtension";
  if (message.includes("FILE_NOT_FOUND")) return "fileNotFound";
  if (message.includes("NO_VIDEO_STREAM")) return "noVideoStream";
  if (message.includes("FFPROBE_UNAVAILABLE")) return "ffprobeUnavailable";
  if (message.includes("FFMPEG_UNAVAILABLE")) return "ffmpegUnavailable";
  if (message.includes("DESKTOP_RUNTIME_REQUIRED")) return "desktopRequired";
  if (message.includes("FFPROBE_EXECUTION_FAILED")) return "corruptedFile";
  if (message.includes("PROXY_GENERATION_FAILED")) return "proxyFailed";
  if (message.includes("INVALID_TIME_RANGE")) return "invalidRange";
  if (message.includes("INVALID_INTERVAL")) return "invalidInterval";
  if (message.includes("INVALID_FRAME_COUNT")) return "invalidFrameCount";
  if (message.includes("EXTRACTION_FAILED")) return "extractionFailed";
  return "genericImportError";
}

function nextId(prefix: string): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function buildExtractionRequest(
  jobId: string,
  video: SessionVideo,
  config: ExtractionConfig
): ExtractionRequest {
  const rangeStart =
    config.mode === "range" ? (video.rangeStart ?? 0) : null;
  const rangeEnd =
    config.mode === "range"
      ? (video.rangeEnd ?? video.metadata.durationSeconds)
      : null;

  return {
    jobId,
    videoId: video.id,
    filePath: video.metadata.filePath,
    mode: config.mode,
    intervalSeconds: config.intervalSeconds,
    frameCount: config.frameCount,
    rangeStart,
    rangeEnd,
    rangeSubMode: config.mode === "range" ? config.rangeSubMode : null,
    smartOptions: config.mode === "smart" ? config.smartOptions : null,
    resolution: config.resolution,
    outputFormat: config.outputFormat,
    quality: config.quality,
  };
}

export function SessionProvider({
  engine,
  onVideosImported,
  children,
}: {
  engine: ProcessingEngine;
  onVideosImported?: () => void;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  const { preferences } = usePreferences();
  const [videos, setVideos] = useState<SessionVideo[]>([]);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [frames, setFrames] = useState<SessionFrame[]>([]);
  const [importErrors, setImportErrors] = useState<ImportErrorItem[]>([]);
  const [importing, setImporting] = useState<boolean>(false);
  const [capturing, setCapturing] = useState<boolean>(false);
  const [isDraggingFiles, setIsDraggingFiles] = useState<boolean>(false);

  const [extractionConfig, setExtractionConfig] = useState<ExtractionConfig>(
    DEFAULT_EXTRACTION_CONFIG
  );
  const [extractionEstimate, setExtractionEstimate] =
    useState<ExtractionEstimate | null>(null);
  const [estimating, setEstimating] = useState<boolean>(false);
  const [estimateError, setEstimateError] = useState<string | null>(null);
  const [extractionJob, setExtractionJob] =
    useState<ExtractionJobState>(INITIAL_JOB_STATE);
  const [recordingStatus, setRecordingStatus] = useState<ScreenRecordingStatus>(
    INITIAL_RECORDING_STATUS
  );
  const [recordingBusy, setRecordingBusy] = useState<boolean>(false);

  const videosRef = useRef<SessionVideo[]>([]);
  videosRef.current = videos;

  const framesRef = useRef<SessionFrame[]>([]);
  framesRef.current = frames;

  const activeJobIdRef = useRef<string | null>(null);

  const mediaConfig = useMemo<MediaToolsConfig>(
    () => ({
      ffmpegPath: preferences.customFfmpegPath || null,
      ffprobePath: preferences.customFfprobePath || null,
    }),
    [preferences.customFfmpegPath, preferences.customFfprobePath]
  );

  const activeVideo = useMemo(
    () => videos.find((v) => v.id === activeVideoId) ?? null,
    [videos, activeVideoId]
  );

  useEffect(() => {
    let active = true;
    let unlisten: (() => void) | undefined;

    void engine
      .subscribeExtractionProgress((event) => {
        if (!active) return;
        if (
          activeJobIdRef.current &&
          event.jobId !== activeJobIdRef.current
        ) {
          return;
        }
        setExtractionJob((prev) => ({
          ...prev,
          progress: event,
        }));
      })
      .then((fn) => {
        if (!active) {
          fn();
        } else {
          unlisten = fn;
        }
      });

    return () => {
      active = false;
      unlisten?.();
    };
  }, [engine]);

  useEffect(() => {
    if (!activeVideo) {
      setExtractionEstimate(null);
      setEstimateError(null);
      setEstimating(false);
      return;
    }

    let cancelled = false;
    setEstimating(true);
    setEstimateError(null);

    const request = buildExtractionRequest(
      "estimate",
      activeVideo,
      extractionConfig
    );

    const timer = window.setTimeout(() => {
      void engine
        .estimateExtraction(request, mediaConfig)
        .then((est) => {
          if (!cancelled) {
            setExtractionEstimate(est);
            setEstimateError(null);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setExtractionEstimate(null);
            setEstimateError(classifyErrorCode(err));
          }
        })
        .finally(() => {
          if (!cancelled) {
            setEstimating(false);
          }
        });
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeVideo, engine, extractionConfig, mediaConfig]);

  const preparePlaybackForVideo = useCallback(
    async (videoId: string, filePath: string) => {
      try {
        const source = await engine.preparePlaybackSource(
          filePath,
          mediaConfig
        );
        const assetUrl = engine.toAssetUrl(source.playbackPath);
        setVideos((prev) =>
          prev.map((item) =>
            item.id === videoId
              ? {
                  ...item,
                  playbackPath: source.playbackPath,
                  playbackUrl: assetUrl,
                  isProxy: source.isProxy,
                  preparingPlayback: false,
                  playbackError: null,
                }
              : item
          )
        );
      } catch (err) {
        const code = classifyErrorCode(err);
        setVideos((prev) =>
          prev.map((item) =>
            item.id === videoId
              ? {
                  ...item,
                  preparingPlayback: false,
                  playbackError: code,
                }
              : item
          )
        );
      }
    },
    [engine, mediaConfig]
  );

  const importVideoPaths = useCallback(
    async (rawPaths: string[]) => {
      const uniquePaths = Array.from(
        new Set(rawPaths.map((p) => p.trim()).filter(Boolean))
      );
      if (uniquePaths.length === 0) return;

      setImporting(true);
      const newlyAdded: SessionVideo[] = [];
      const newErrors: ImportErrorItem[] = [];

      for (const filePath of uniquePaths) {
        const alreadyLoaded = videosRef.current.find(
          (v) => v.metadata.filePath.toLowerCase() === filePath.toLowerCase()
        );
        if (alreadyLoaded) {
          setActiveVideoId(alreadyLoaded.id);
          continue;
        }

        try {
          const metadata = await engine.probeVideo(filePath, mediaConfig);
          const id = nextId("vid");
          const immediateUrl = metadata.needsProxy
            ? null
            : engine.toAssetUrl(metadata.filePath);

          const sessionVideo: SessionVideo = {
            id,
            metadata,
            playbackPath: metadata.needsProxy ? null : metadata.filePath,
            playbackUrl: immediateUrl,
            isProxy: false,
            preparingPlayback: metadata.needsProxy,
            playbackError: null,
            rangeStart: null,
            rangeEnd: null,
          };

          newlyAdded.push(sessionVideo);
        } catch (err) {
          newErrors.push({
            id: nextId("err"),
            fileName: extractFileName(filePath),
            reasonCode: classifyErrorCode(err),
          });
        }
      }

      if (newlyAdded.length > 0) {
        setVideos((prev) => [...prev, ...newlyAdded]);
        setActiveVideoId(newlyAdded[0]!.id);
        onVideosImported?.();

        for (const item of newlyAdded) {
          if (item.metadata.needsProxy) {
            void preparePlaybackForVideo(item.id, item.metadata.filePath);
          }
        }
      }

      if (newErrors.length > 0) {
        setImportErrors((prev) => [...newErrors, ...prev].slice(0, 12));
      }

      setImporting(false);
    },
    [engine, mediaConfig, onVideosImported, preparePlaybackForVideo]
  );

  const pickAndImportVideos = useCallback(async () => {
    try {
      const selectedPaths = await engine.pickVideoFiles(
        t("videos.importDialogTitle")
      );
      if (selectedPaths.length > 0) {
        await importVideoPaths(selectedPaths);
      }
    } catch (err) {
      setImportErrors((prev) => [
        {
          id: nextId("err"),
          fileName: t("topbar.importVideo"),
          reasonCode: classifyErrorCode(err),
        },
        ...prev,
      ]);
    }
  }, [engine, importVideoPaths, t]);

  useEffect(() => {
    let active = true;
    let unlisten: (() => void) | undefined;

    void engine
      .subscribeFileDrop(
        (paths) => {
          if (active) {
            void importVideoPaths(paths);
          }
        },
        (hovering) => {
          if (active) {
            setIsDraggingFiles(hovering);
          }
        }
      )
      .then((fn) => {
        if (!active) {
          fn();
        } else {
          unlisten = fn;
        }
      });

    return () => {
      active = false;
      unlisten?.();
    };
  }, [engine, importVideoPaths]);

  const selectVideo = useCallback((videoId: string) => {
    setActiveVideoId(videoId);
  }, []);

  const removeVideo = useCallback((videoId: string) => {
    setVideos((prev) => {
      const remaining = prev.filter((v) => v.id !== videoId);
      setActiveVideoId((current) =>
        current === videoId ? (remaining[0]?.id ?? null) : current
      );
      return remaining;
    });
    setFrames((prev) => prev.filter((f) => f.videoId !== videoId));
  }, []);

  const setVideoRange = useCallback(
    (videoId: string, rangeStart: number | null, rangeEnd: number | null) => {
      setVideos((prev) =>
        prev.map((item) =>
          item.id === videoId ? { ...item, rangeStart, rangeEnd } : item
        )
      );
    },
    []
  );

  const captureFrameAt = useCallback(
    async (
      videoId: string,
      timestampSeconds: number
    ): Promise<SessionFrame | null> => {
      const video = videosRef.current.find((v) => v.id === videoId);
      if (!video) return null;

      setCapturing(true);
      try {
        const existingForVideo = framesRef.current.filter(
          (f) => f.videoId === videoId
        );
        const nextSequence =
          existingForVideo.reduce(
            (max, item) => Math.max(max, item.sequenceNumber),
            0
          ) + 1;

        const captured = await engine.captureManualFrame(
          {
            videoId,
            filePath: video.metadata.filePath,
            timestampSeconds,
            sequenceNumber: nextSequence,
          },
          mediaConfig
        );

        const sessionFrame = toSessionFrame(captured);
        setFrames((prev) =>
          [...prev, sessionFrame].sort(
            (a, b) =>
              a.timestampSeconds - b.timestampSeconds ||
              a.sequenceNumber - b.sequenceNumber
          )
        );
        return sessionFrame;
      } catch (err) {
        setImportErrors((prev) => [
          {
            id: nextId("err"),
            fileName: video.metadata.fileName,
            reasonCode: classifyErrorCode(err),
          },
          ...prev,
        ]);
        return null;
      } finally {
        setCapturing(false);
      }
    },
    [engine, mediaConfig]
  );

  const discardFrames = useCallback((frameIds: string[]) => {
    if (frameIds.length === 0) return;
    const set = new Set(frameIds);
    setFrames((prev) =>
      prev.map((item) =>
        set.has(item.id) ? { ...item, discarded: true } : item
      )
    );
  }, []);

  const removeFrame = useCallback(
    (frameId: string) => {
      discardFrames([frameId]);
    },
    [discardFrames]
  );

  const restoreFrames = useCallback((frameIds: string[]) => {
    if (frameIds.length === 0) return;
    const set = new Set(frameIds);
    setFrames((prev) =>
      prev.map((item) =>
        set.has(item.id) ? { ...item, discarded: false } : item
      )
    );
  }, []);

  const restoreAllDiscardedForVideo = useCallback((videoId: string) => {
    setFrames((prev) =>
      prev.map((item) =>
        item.videoId === videoId && item.discarded
          ? { ...item, discarded: false }
          : item
      )
    );
  }, []);

  const toggleFrameImportant = useCallback((frameId: string) => {
    setFrames((prev) =>
      prev.map((item) =>
        item.id === frameId ? { ...item, important: !item.important } : item
      )
    );
  }, []);

  const setFramesImportant = useCallback(
    (frameIds: string[], important: boolean) => {
      if (frameIds.length === 0) return;
      const set = new Set(frameIds);
      setFrames((prev) =>
        prev.map((item) => (set.has(item.id) ? { ...item, important } : item))
      );
    },
    []
  );

  const updateFrameAnnotation = useCallback(
    (frameId: string, patch: { description?: string; notes?: string }) => {
      setFrames((prev) =>
        prev.map((item) =>
          item.id === frameId
            ? {
                ...item,
                description:
                  patch.description !== undefined
                    ? patch.description
                    : item.description,
                notes: patch.notes !== undefined ? patch.notes : item.notes,
              }
            : item
        )
      );
    },
    []
  );

  const clearImportErrors = useCallback(() => {
    setImportErrors([]);
  }, []);

  const updateExtractionConfig = useCallback(
    (patch: Partial<ExtractionConfig>) => {
      setExtractionConfig((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  const applySmartProfile = useCallback((profile: SmartProfile) => {
    setExtractionConfig((prev) => ({
      ...prev,
      smartOptions:
        profile === "custom"
          ? { ...prev.smartOptions, profile: "custom" }
          : { ...SMART_PROFILE_PRESETS[profile] },
    }));
  }, []);

  const updateSmartOptions = useCallback(
    (patch: Partial<SmartExtractionOptions>) => {
      setExtractionConfig((prev) => ({
        ...prev,
        smartOptions: {
          ...prev.smartOptions,
          ...patch,
          profile: patch.profile ?? "custom",
        },
      }));
    },
    []
  );

  const startExtraction =
    useCallback(async (): Promise<ExtractionResult | null> => {
      if (!activeVideo) return null;

      const jobId = nextId("job");
      activeJobIdRef.current = jobId;
      const request = buildExtractionRequest(
        jobId,
        activeVideo,
        extractionConfig
      );

      setExtractionJob({
        running: true,
        jobId,
        videoId: activeVideo.id,
        progress: {
          jobId,
          videoId: activeVideo.id,
          phase: "preparing",
          processedFrames: 0,
          estimatedTotalFrames: extractionEstimate?.estimatedFrames ?? 1,
          percent: 0,
          elapsedMs: 0,
          estimatedRemainingMs: null,
        },
        errorCode: null,
        errorDetail: null,
        cancelled: false,
        lastResult: null,
      });

      try {
        const result = await engine.extractFrames(request, mediaConfig);

        if (result.cancelled) {
          setExtractionJob((prev) => ({
            ...prev,
            running: false,
            cancelled: true,
            lastResult: null,
          }));
          return result;
        }

        const extractedSessionFrames = result.frames.map(toSessionFrame);

        setFrames((prev) => {
          const otherVideos = prev.filter((f) => f.videoId !== activeVideo.id);
          const preservedManual = extractionConfig.preserveManual
            ? prev.filter(
                (f) => f.videoId === activeVideo.id && f.source === "manual"
              )
            : [];
          const combinedForVideo = [
            ...preservedManual,
            ...extractedSessionFrames,
          ].sort(
            (a, b) =>
              a.timestampSeconds - b.timestampSeconds ||
              a.sequenceNumber - b.sequenceNumber
          );
          return [...otherVideos, ...combinedForVideo];
        });

        setExtractionJob((prev) => ({
          ...prev,
          running: false,
          cancelled: false,
          lastResult: result,
          progress: prev.progress
            ? {
                ...prev.progress,
                phase: "completed",
                processedFrames: result.totalFrames,
                estimatedTotalFrames: result.totalFrames,
                percent: 100,
                elapsedMs: result.elapsedMs,
                estimatedRemainingMs: 0,
              }
            : null,
        }));

        return result;
      } catch (err) {
        const errorCode = classifyErrorCode(err);
        const errorDetail = err instanceof Error ? err.message : String(err);
        setExtractionJob((prev) => ({
          ...prev,
          running: false,
          errorCode,
          errorDetail,
        }));
        return null;
      } finally {
        if (activeJobIdRef.current === jobId) {
          activeJobIdRef.current = null;
        }
      }
    }, [
      activeVideo,
      engine,
      extractionConfig,
      extractionEstimate,
      mediaConfig,
    ]);

  const cancelActiveExtraction = useCallback(async () => {
    const jobId = activeJobIdRef.current;
    if (!jobId) return;
    await engine.cancelExtraction(jobId);
  }, [engine]);

  const pickExportDirectory = useCallback(
    (dialogTitle?: string) => engine.pickExportDirectory(dialogTitle),
    [engine]
  );

  const pickSaveFile = useCallback(
    (options: SaveFileOptions) => engine.pickSaveFile(options),
    [engine]
  );

  const exportAiContext = useCallback(
    (request: ContextExportRequest): Promise<ContextExportResult> =>
      engine.exportAiContext(request, mediaConfig),
    [engine, mediaConfig]
  );

  const exportMosaic = useCallback(
    (request: MosaicExportRequest): Promise<MosaicExportResult> =>
      engine.exportMosaic(request, mediaConfig),
    [engine, mediaConfig]
  );

  const exportConventional = useCallback(
    (request: ConventionalExportRequest): Promise<ConventionalExportResult> =>
      engine.exportConventional(request, mediaConfig),
    [engine, mediaConfig]
  );

  // Live chronometer tick while screen recording is active
  useEffect(() => {
    if (recordingStatus.state !== "recording") return;
    const interval = window.setInterval(() => {
      setRecordingStatus((prev) =>
        prev.state === "recording"
          ? { ...prev, elapsedMs: prev.elapsedMs + 250 }
          : prev
      );
    }, 250);
    return () => window.clearInterval(interval);
  }, [recordingStatus.state]);

  const listCaptureSources = useCallback(
    (): Promise<ScreenCaptureSources> => engine.listCaptureSources(),
    [engine]
  );

  const captureDesktopPreview = useCallback(
    (): Promise<DesktopPreviewSnapshot> =>
      engine.captureDesktopPreview(mediaConfig),
    [engine, mediaConfig]
  );

  const startScreenRecording = useCallback(
    async (
      request: ScreenRecordingRequest
    ): Promise<ScreenRecordingStatus> => {
      setRecordingBusy(true);
      try {
        const status = await engine.startScreenRecording(request, mediaConfig);
        setRecordingStatus(status);
        return status;
      } finally {
        setRecordingBusy(false);
      }
    },
    [engine, mediaConfig]
  );

  const pauseScreenRecording =
    useCallback(async (): Promise<ScreenRecordingStatus> => {
      setRecordingBusy(true);
      try {
        const status = await engine.pauseScreenRecording();
        setRecordingStatus(status);
        return status;
      } finally {
        setRecordingBusy(false);
      }
    }, [engine]);

  const resumeScreenRecording =
    useCallback(async (): Promise<ScreenRecordingStatus> => {
      setRecordingBusy(true);
      try {
        const status = await engine.resumeScreenRecording();
        setRecordingStatus(status);
        return status;
      } finally {
        setRecordingBusy(false);
      }
    }, [engine]);

  const stopScreenRecording =
    useCallback(async (): Promise<ScreenRecordingResult | null> => {
      setRecordingBusy(true);
      try {
        const result = await engine.stopScreenRecording();
        setRecordingStatus(INITIAL_RECORDING_STATUS);
        if (result?.filePath) {
          await importVideoPaths([result.filePath]);
        }
        return result;
      } finally {
        setRecordingBusy(false);
      }
    }, [engine, importVideoPaths]);

  const cancelScreenRecording = useCallback(async (): Promise<void> => {
    setRecordingBusy(true);
    try {
      await engine.cancelScreenRecording();
      setRecordingStatus(INITIAL_RECORDING_STATUS);
    } finally {
      setRecordingBusy(false);
    }
  }, [engine]);

  const allActiveVideoFrames = useMemo(
    () =>
      activeVideoId ? frames.filter((f) => f.videoId === activeVideoId) : [],
    [frames, activeVideoId]
  );

  const activeVideoFrames = useMemo(
    () => allActiveVideoFrames.filter((f) => !f.discarded),
    [allActiveVideoFrames]
  );

  const activeFramesCount = useMemo(
    () => frames.filter((f) => !f.discarded).length,
    [frames]
  );

  const toAssetUrl = useCallback(
    (filePath: string) => engine.toAssetUrl(filePath),
    [engine]
  );

  const value = useMemo<SessionContextValue>(
    () => ({
      videos,
      activeVideoId,
      activeVideo,
      frames,
      activeFramesCount,
      activeVideoFrames,
      allActiveVideoFrames,
      importErrors,
      importing,
      capturing,
      isDraggingFiles,
      extractionConfig,
      extractionEstimate,
      estimating,
      estimateError,
      extractionJob,
      recordingStatus,
      recordingBusy,
      pickAndImportVideos,
      importVideoPaths,
      selectVideo,
      removeVideo,
      setVideoRange,
      captureFrameAt,
      removeFrame,
      discardFrames,
      restoreFrames,
      restoreAllDiscardedForVideo,
      toggleFrameImportant,
      setFramesImportant,
      updateFrameAnnotation,
      clearImportErrors,
      updateExtractionConfig,
      applySmartProfile,
      updateSmartOptions,
      startExtraction,
      cancelActiveExtraction,
      pickExportDirectory,
      pickSaveFile,
      exportAiContext,
      exportMosaic,
      exportConventional,
      listCaptureSources,
      captureDesktopPreview,
      startScreenRecording,
      pauseScreenRecording,
      resumeScreenRecording,
      stopScreenRecording,
      cancelScreenRecording,
      toAssetUrl,
    }),
    [
      videos,
      activeVideoId,
      activeVideo,
      frames,
      activeFramesCount,
      activeVideoFrames,
      allActiveVideoFrames,
      importErrors,
      importing,
      capturing,
      isDraggingFiles,
      extractionConfig,
      extractionEstimate,
      estimating,
      estimateError,
      extractionJob,
      recordingStatus,
      recordingBusy,
      pickAndImportVideos,
      importVideoPaths,
      selectVideo,
      removeVideo,
      setVideoRange,
      captureFrameAt,
      removeFrame,
      discardFrames,
      restoreFrames,
      restoreAllDiscardedForVideo,
      toggleFrameImportant,
      setFramesImportant,
      updateFrameAnnotation,
      clearImportErrors,
      updateExtractionConfig,
      applySmartProfile,
      updateSmartOptions,
      startExtraction,
      cancelActiveExtraction,
      pickExportDirectory,
      pickSaveFile,
      exportAiContext,
      exportMosaic,
      exportConventional,
      listCaptureSources,
      captureDesktopPreview,
      startScreenRecording,
      pauseScreenRecording,
      resumeScreenRecording,
      stopScreenRecording,
      cancelScreenRecording,
      toAssetUrl,
    ]
  );

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}
