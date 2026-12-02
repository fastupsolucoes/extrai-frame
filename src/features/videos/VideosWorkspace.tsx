import { useState } from "react";
import {
  AlertCircle,
  Film,
  FolderPlus,
  Loader2,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { SUPPORTED_VIDEO_EXTENSIONS } from "@/engine";
import { VideoPlayer } from "@/features/player/VideoPlayer";
import {
  formatDurationShort,
  formatFileSize,
  formatFps,
  formatTimestamp,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import { useSession } from "@/stores/session-context";

interface VideosWorkspaceProps {
  onOpenSettings: () => void;
}

export function VideosWorkspace({ onOpenSettings }: VideosWorkspaceProps) {
  const { t } = useTranslation();
  const {
    videos,
    activeVideo,
    activeVideoFrames,
    importErrors,
    importing,
    capturing,
    pickAndImportVideos,
    selectVideo,
    removeVideo,
    setVideoRange,
    captureFrameAt,
    removeFrame,
    clearImportErrors,
    toAssetUrl,
  } = useSession();

  const [seekTarget, setSeekTarget] = useState<{
    seconds: number;
    token: number;
  } | null>(null);
  const [visibleFrameLimit, setVisibleFrameLimit] = useState<number>(24);

  const visibleFrames = activeVideoFrames.slice(0, visibleFrameLimit);
  const remainingFrames = Math.max(
    0,
    activeVideoFrames.length - visibleFrameLimit
  );

  const jumpToTimestamp = (seconds: number) => {
    setSeekTarget({ seconds, token: Date.now() });
  };

  if (videos.length === 0) {
    return (
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3">
          <div>
            <h1 className="text-sm font-semibold tracking-tight">
              {t("workspace.videos.title")}
            </h1>
            <p className="text-xs text-[var(--muted-foreground)]">
              {t("workspace.videos.subtitle")}
            </p>
          </div>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center p-8">
          <div className="w-full max-w-xl rounded-[6px] border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[5px] border border-[var(--border)] bg-[var(--background)]">
                <Film className="h-4 w-4 text-[var(--foreground)]" />
              </div>

              <div className="flex flex-1 flex-col gap-2">
                <h2 className="text-sm font-semibold">
                  {t("workspace.videos.emptyTitle")}
                </h2>
                <p className="text-xs text-[var(--muted-foreground)]">
                  {t("workspace.videos.emptyDescription")}
                </p>
                <p className="text-xs text-[var(--foreground)]">
                  {t("videos.dragDropHint")}
                </p>

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[11px] text-[var(--muted-foreground)]">
                    {t("workspace.videos.supportedFormats")}:
                  </span>
                  {SUPPORTED_VIDEO_EXTENSIONS.map((ext) => (
                    <Badge
                      key={ext}
                      variant="outline"
                      className="font-mono uppercase"
                    >
                      {ext}
                    </Badge>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <Button
                    variant="default"
                    size="sm"
                    onClick={() => void pickAndImportVideos()}
                    disabled={importing}
                  >
                    {importing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FolderPlus className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {importing
                        ? t("videos.importing")
                        : t("videos.importAction")}
                    </span>
                  </Button>

                  <Button variant="outline" size="sm" onClick={onOpenSettings}>
                    <Wrench className="h-3.5 w-3.5" />
                    <span>{t("workspace.videos.openSettingsCta")}</span>
                  </Button>
                </div>
              </div>
            </div>

            {importErrors.length > 0 && (
              <>
                <Separator className="my-4" />
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--status-error)]">
                      <AlertCircle className="h-3.5 w-3.5" />
                      {t("videos.errors.heading")}
                    </span>
                    <button
                      type="button"
                      onClick={clearImportErrors}
                      className="text-[11px] text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer"
                    >
                      {t("videos.errors.dismiss")}
                    </button>
                  </div>
                  <ul className="flex flex-col gap-1 text-xs">
                    {importErrors.map((err) => (
                      <li
                        key={err.id}
                        className="rounded-[4px] border border-[var(--status-error)]/30 bg-[var(--status-error)]/5 px-2.5 py-1.5"
                      >
                        <span className="font-mono font-medium">
                          {err.fileName}
                        </span>
                        <span className="text-[var(--muted-foreground)]">
                          {" — "}
                          {t(`videos.errors.${err.reasonCode}`)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            )}

            <Separator className="my-4" />

            <div className="flex flex-col gap-1.5">
              <div className="text-[11px] font-medium uppercase tracking-wide text-[var(--muted-foreground)]">
                {t("workspace.workflow.heading")}
              </div>
              <ol className="flex flex-col gap-1 text-xs text-[var(--foreground)]">
                <li>{t("workspace.workflow.step1")}</li>
                <li>{t("workspace.workflow.step2")}</li>
                <li>{t("workspace.workflow.step3")}</li>
                <li>{t("workspace.workflow.step4")}</li>
                <li>{t("workspace.workflow.step5")}</li>
              </ol>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 overflow-hidden">
      {/* Session Video List Column */}
      <div className="flex w-60 shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)]">
        <div className="flex h-9 items-center justify-between border-b border-[var(--border)] px-3">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
            {t("videos.listHeading")} ({videos.length})
          </span>
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-1.5 text-[11px]"
            onClick={() => void pickAndImportVideos()}
            disabled={importing}
          >
            <FolderPlus className="h-3 w-3" />
            <span>{t("videos.addMore")}</span>
          </Button>
        </div>

        <div className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-1.5">
          {videos.map((item) => {
            const isActive = item.id === activeVideo?.id;
            return (
              <div
                key={item.id}
                className={cn(
                  "group flex items-start justify-between gap-1.5 rounded-[5px] border px-2 py-1.5 text-left transition-colors",
                  isActive
                    ? "border-[var(--border-strong)] bg-[var(--background)]"
                    : "border-transparent hover:bg-[var(--accent)]"
                )}
              >
                <button
                  type="button"
                  onClick={() => selectVideo(item.id)}
                  className="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <div className="truncate text-xs font-medium text-[var(--foreground)]">
                    {item.metadata.fileName}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-[var(--muted-foreground)]">
                    <span>
                      {formatDurationShort(item.metadata.durationSeconds)}
                    </span>
                    <span>•</span>
                    <span>
                      {item.metadata.width}x{item.metadata.height}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  aria-label={t("videos.removeVideo")}
                  onClick={() => removeVideo(item.id)}
                  className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] text-[var(--muted-foreground)] opacity-0 hover:bg-[var(--muted)] hover:text-[var(--foreground)] group-hover:opacity-100 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>

        {importErrors.length > 0 && (
          <div className="border-t border-[var(--border)] p-2">
            <div className="mb-1 flex items-center justify-between text-[11px]">
              <span className="font-medium text-[var(--status-error)]">
                {t("videos.errors.heading")} ({importErrors.length})
              </span>
              <button
                type="button"
                onClick={clearImportErrors}
                className="text-[10px] text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer"
              >
                {t("videos.errors.dismiss")}
              </button>
            </div>
            <div className="max-h-24 space-y-1 overflow-y-auto text-[11px]">
              {importErrors.map((err) => (
                <div
                  key={err.id}
                  className="truncate text-[var(--muted-foreground)]"
                  title={`${err.fileName}: ${t(`videos.errors.${err.reasonCode}`)}`}
                >
                  <span className="font-mono text-[var(--foreground)]">
                    {err.fileName}
                  </span>
                  : {t(`videos.errors.${err.reasonCode}`)}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Main Player + Metadata + Manual Captures Area */}
      {activeVideo && (
        <div className="flex min-w-0 flex-1 flex-col overflow-y-auto">
          <VideoPlayer
            video={activeVideo}
            frames={activeVideoFrames}
            capturing={capturing}
            seekTarget={seekTarget}
            onCaptureFrame={(ts) => void captureFrameAt(activeVideo.id, ts)}
            onSetRange={(start, end) =>
              setVideoRange(activeVideo.id, start, end)
            }
          />

          {/* Technical Metadata Strip */}
          <section className="border-b border-[var(--border)] bg-[var(--background)] px-4 py-3">
            <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
              {t("videos.metadata.heading")}
            </h2>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-4">
              <div>
                <dt className="text-[11px] text-[var(--muted-foreground)]">
                  {t("videos.metadata.fileName")}
                </dt>
                <dd
                  className="truncate font-mono font-medium"
                  title={activeVideo.metadata.fileName}
                >
                  {activeVideo.metadata.fileName}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[var(--muted-foreground)]">
                  {t("videos.metadata.fileSize")}
                </dt>
                <dd className="font-mono">
                  {formatFileSize(activeVideo.metadata.fileSizeBytes)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[var(--muted-foreground)]">
                  {t("videos.metadata.duration")}
                </dt>
                <dd className="font-mono">
                  {formatTimestamp(activeVideo.metadata.durationSeconds)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[var(--muted-foreground)]">
                  {t("videos.metadata.resolution")}
                </dt>
                <dd className="font-mono">
                  {activeVideo.metadata.width} × {activeVideo.metadata.height}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[var(--muted-foreground)]">
                  {t("videos.metadata.fps")}
                </dt>
                <dd className="font-mono">
                  {formatFps(activeVideo.metadata.fps)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[var(--muted-foreground)]">
                  {t("videos.metadata.codec")}
                </dt>
                <dd className="font-mono uppercase">
                  {activeVideo.metadata.codec}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[var(--muted-foreground)]">
                  {t("videos.metadata.format")}
                </dt>
                <dd
                  className="truncate font-mono uppercase"
                  title={activeVideo.metadata.formatName}
                >
                  {activeVideo.metadata.extension}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[var(--muted-foreground)]">
                  {t("videos.metadata.playbackMode")}
                </dt>
                <dd className="truncate">
                  {activeVideo.preparingPlayback
                    ? t("videos.metadata.modePreparing")
                    : activeVideo.isProxy
                      ? t("videos.metadata.modeProxy")
                      : t("videos.metadata.modeNative")}
                </dd>
              </div>
            </dl>
          </section>

          {/* Manually Captured Frames Strip */}
          <section className="flex-1 bg-[var(--background)] px-4 py-3">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                {t("videos.captures.heading")} ({activeVideoFrames.length})
              </h2>
            </div>

            {activeVideoFrames.length === 0 ? (
              <div className="rounded-[5px] border border-dashed border-[var(--border)] bg-[var(--surface)] px-4 py-5 text-center text-xs text-[var(--muted-foreground)]">
                {t("videos.captures.empty")}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                  {visibleFrames.map((frame, index) => (
                    <div
                      key={frame.id}
                      className="group overflow-hidden rounded-[5px] border border-[var(--border)] bg-[var(--surface)]"
                    >
                      <button
                        type="button"
                        onClick={() => jumpToTimestamp(frame.timestampSeconds)}
                        title={t("videos.captures.jumpTo", {
                          timestamp: formatTimestamp(frame.timestampSeconds),
                        })}
                        className="block aspect-video w-full overflow-hidden bg-black cursor-pointer"
                      >
                        <img
                          src={toAssetUrl(frame.thumbnailPath)}
                          alt={frame.fileName}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-contain transition-transform group-hover:scale-[1.02]"
                        />
                      </button>

                      <div className="flex items-center justify-between gap-1 px-2 py-1.5">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-mono text-[11px] font-medium">
                            <span>
                              #{String(index + 1).padStart(3, "0")}
                            </span>
                            <span className="truncate text-[var(--muted-foreground)]">
                              {formatTimestamp(frame.timestampSeconds)}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          aria-label={t("videos.captures.removeFrame")}
                          onClick={() => removeFrame(frame.id)}
                          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)] cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {remainingFrames > 0 && (
                  <div className="mt-3 flex justify-center">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setVisibleFrameLimit((prev) => prev + 24)}
                    >
                      {t("videos.captures.showMore", {
                        remaining: remainingFrames,
                      })}
                    </Button>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
