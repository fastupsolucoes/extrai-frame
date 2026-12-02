import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import type {
  CapturedFrame,
  MediaToolsConfig,
  ProcessingEngine,
} from "@/engine";
import { usePreferences } from "@/stores/preferences-context";
import {
  SessionContext,
  type ImportErrorItem,
  type SessionContextValue,
  type SessionVideo,
} from "@/stores/session-context";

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
  const [frames, setFrames] = useState<CapturedFrame[]>([]);
  const [importErrors, setImportErrors] = useState<ImportErrorItem[]>([]);
  const [importing, setImporting] = useState<boolean>(false);
  const [capturing, setCapturing] = useState<boolean>(false);
  const [isDraggingFiles, setIsDraggingFiles] = useState<boolean>(false);

  const videosRef = useRef<SessionVideo[]>([]);
  videosRef.current = videos;

  const framesRef = useRef<CapturedFrame[]>([]);
  framesRef.current = frames;

  const mediaConfig = useMemo<MediaToolsConfig>(
    () => ({
      ffmpegPath: preferences.customFfmpegPath || null,
      ffprobePath: preferences.customFfprobePath || null,
    }),
    [preferences.customFfmpegPath, preferences.customFfprobePath]
  );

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
          item.id === videoId
            ? { ...item, rangeStart, rangeEnd }
            : item
        )
      );
    },
    []
  );

  const captureFrameAt = useCallback(
    async (
      videoId: string,
      timestampSeconds: number
    ): Promise<CapturedFrame | null> => {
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

        setFrames((prev) =>
          [...prev, captured].sort(
            (a, b) =>
              a.timestampSeconds - b.timestampSeconds ||
              a.sequenceNumber - b.sequenceNumber
          )
        );
        return captured;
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

  const removeFrame = useCallback((frameId: string) => {
    setFrames((prev) => prev.filter((f) => f.id !== frameId));
  }, []);

  const clearImportErrors = useCallback(() => {
    setImportErrors([]);
  }, []);

  const activeVideo = useMemo(
    () => videos.find((v) => v.id === activeVideoId) ?? null,
    [videos, activeVideoId]
  );

  const activeVideoFrames = useMemo(
    () =>
      activeVideoId
        ? frames.filter((f) => f.videoId === activeVideoId)
        : [],
    [frames, activeVideoId]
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
      activeVideoFrames,
      importErrors,
      importing,
      capturing,
      isDraggingFiles,
      pickAndImportVideos,
      importVideoPaths,
      selectVideo,
      removeVideo,
      setVideoRange,
      captureFrameAt,
      removeFrame,
      clearImportErrors,
      toAssetUrl,
    }),
    [
      videos,
      activeVideoId,
      activeVideo,
      frames,
      activeVideoFrames,
      importErrors,
      importing,
      capturing,
      isDraggingFiles,
      pickAndImportVideos,
      importVideoPaths,
      selectVideo,
      removeVideo,
      setVideoRange,
      captureFrameAt,
      removeFrame,
      clearImportErrors,
      toAssetUrl,
    ]
  );

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}
