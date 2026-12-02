import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Film,
  Loader2,
  Play,
  Square,
  Trash2,
  XCircle,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  formatElapsedMs,
  formatFileSize,
  formatTimestamp,
} from "@/lib/format";
import { useSession } from "@/stores/session-context";

const PAGE_SIZE = 48;

interface ExtractionWorkspaceProps {
  onGoToVideos: () => void;
  onRequestStartExtraction: () => void;
}

export function ExtractionWorkspace({
  onGoToVideos,
  onRequestStartExtraction,
}: ExtractionWorkspaceProps) {
  const { t } = useTranslation();
  const {
    activeVideo,
    activeVideoFrames,
    extractionConfig,
    extractionEstimate,
    estimating,
    estimateError,
    extractionJob,
    cancelActiveExtraction,
    removeFrame,
    toAssetUrl,
  } = useSession();

  const [visibleLimit, setVisibleLimit] = useState<number>(PAGE_SIZE);

  if (!activeVideo) {
    return (
      <div className="flex h-full flex-col">
        <div className="border-b border-[var(--border)] px-5 py-3">
          <h1 className="text-sm font-semibold tracking-tight">
            {t("extraction.title")}
          </h1>
          <p className="text-xs text-[var(--muted-foreground)]">
            {t("extraction.subtitle")}
          </p>
        </div>

        <div className="flex flex-1 items-center justify-center p-8">
          <div className="flex max-w-md flex-col items-center gap-3 rounded-[6px] border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-6 text-center">
            <Film className="h-6 w-6 text-[var(--muted-foreground)]" />
            <div className="text-sm font-semibold">
              {t("extraction.noVideoTitle")}
            </div>
            <p className="text-xs text-[var(--muted-foreground)]">
              {t("extraction.noVideoDescription")}
            </p>
            <Button variant="default" size="sm" onClick={onGoToVideos}>
              {t("extraction.goToVideos")}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const progress = extractionJob.progress;
  const percent = progress ? Math.round(progress.percent) : 0;
  const visibleFrames = activeVideoFrames.slice(0, visibleLimit);
  const remainingCount = Math.max(0, activeVideoFrames.length - visibleLimit);

  const phaseLabel = progress
    ? {
        preparing: t("extraction.progress.phasePreparing"),
        analyzing: t("extraction.progress.phaseAnalyzing"),
        extracting: t("extraction.progress.phaseExtracting"),
        finalizing: t("extraction.progress.phaseFinalizing"),
        completed: t("extraction.progress.phaseCompleted"),
        cancelled: t("extraction.progress.phaseCancelled"),
        failed: t("extraction.progress.phaseFailed"),
      }[progress.phase]
    : null;

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-5 py-3">
        <div className="min-w-0">
          <h1 className="text-sm font-semibold tracking-tight">
            {t("extraction.title")}
          </h1>
          <p className="truncate font-mono text-xs text-[var(--muted-foreground)]">
            {activeVideo.metadata.fileName} • {activeVideo.metadata.width}×
            {activeVideo.metadata.height} •{" "}
            {formatTimestamp(activeVideo.metadata.durationSeconds)}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {extractionJob.running ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void cancelActiveExtraction()}
            >
              <Square className="h-3.5 w-3.5" />
              <span>{t("extraction.progress.cancelButton")}</span>
            </Button>
          ) : (
            <Button
              variant="default"
              size="sm"
              disabled={estimating || !!estimateError || !extractionEstimate}
              onClick={onRequestStartExtraction}
            >
              <Play className="h-3.5 w-3.5" />
              <span>{t("inspector.actionExtract")}</span>
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-4 p-5">
        {/* Pre-extraction Estimate Section */}
        <section className="rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
              {t("extraction.estimate.heading")}
            </h2>
            <Badge variant="outline" className="font-mono">
              {t(`inspector.methods.${extractionConfig.mode}`)}
            </Badge>
          </div>

          {estimating ? (
            <div className="mt-3 flex items-center gap-2 text-xs text-[var(--muted-foreground)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>{t("extraction.estimate.computing")}</span>
            </div>
          ) : estimateError ? (
            <div className="mt-3 rounded-[4px] border border-[var(--status-error)]/35 bg-[var(--status-error)]/10 px-3 py-2 text-xs text-[var(--status-error)]">
              {t(`videos.errors.${estimateError}`)}
            </div>
          ) : extractionEstimate ? (
            <>
              <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <dt className="text-[11px] text-[var(--muted-foreground)]">
                    {t("extraction.estimate.framesLabel")}
                  </dt>
                  <dd className="mt-0.5 font-mono text-sm font-semibold">
                    {extractionEstimate.estimatedFrames}
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] text-[var(--muted-foreground)]">
                    {t("extraction.estimate.diskLabel")}
                  </dt>
                  <dd className="mt-0.5 font-mono text-sm font-semibold">
                    ~{formatFileSize(extractionEstimate.estimatedDiskBytes)}
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] text-[var(--muted-foreground)]">
                    {t("extraction.estimate.outputSizeLabel")}
                  </dt>
                  <dd className="mt-0.5 font-mono text-sm font-semibold">
                    {extractionEstimate.outputWidth} ×{" "}
                    {extractionEstimate.outputHeight}
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] text-[var(--muted-foreground)]">
                    {t("extraction.estimate.durationLabel")}
                  </dt>
                  <dd className="mt-0.5 font-mono text-sm font-semibold">
                    {formatTimestamp(
                      extractionEstimate.effectiveDurationSeconds
                    )}
                  </dd>
                </div>
              </dl>

              {(extractionConfig.mode === "full" ||
                (extractionConfig.mode === "range" &&
                  extractionConfig.rangeSubMode === "full")) && (
                <div className="mt-3 flex items-start gap-2 rounded-[4px] border border-[var(--status-warn)]/40 bg-[var(--status-warn)]/10 px-3 py-2 text-xs text-[var(--status-warn)]">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{t("extraction.estimate.fullWarning")}</span>
                </div>
              )}

              {extractionEstimate.isHighVolume && (
                <div className="mt-2 flex items-start gap-2 rounded-[4px] border border-[var(--status-warn)]/40 bg-[var(--status-warn)]/10 px-3 py-2 text-xs text-[var(--status-warn)]">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    {t("extraction.estimate.highVolumeWarning", {
                      frames: extractionEstimate.estimatedFrames,
                      size: formatFileSize(
                        extractionEstimate.estimatedDiskBytes
                      ),
                    })}
                  </span>
                </div>
              )}
            </>
          ) : null}
        </section>

        {/* Real-time Processing Progress Section */}
        {(extractionJob.running ||
          progress ||
          extractionJob.errorCode ||
          extractionJob.cancelled) && (
          <section className="rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {extractionJob.running ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--foreground)]" />
                ) : extractionJob.errorCode ? (
                  <XCircle className="h-3.5 w-3.5 text-[var(--status-error)]" />
                ) : extractionJob.cancelled ? (
                  <AlertTriangle className="h-3.5 w-3.5 text-[var(--status-warn)]" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--status-ok)]" />
                )}
                <h2 className="text-xs font-semibold">
                  {extractionJob.cancelled
                    ? t("extraction.progress.phaseCancelled")
                    : extractionJob.errorCode
                      ? t("extraction.progress.phaseFailed")
                      : (phaseLabel ?? t("extraction.progress.heading"))}
                </h2>
              </div>

              {progress && (
                <span className="font-mono text-xs font-semibold">
                  {percent}%
                </span>
              )}
            </div>

            {progress && (
              <>
                <div className="mt-2.5 h-2 w-full overflow-hidden rounded-[2px] bg-[var(--border-strong)]">
                  <div
                    role="progressbar"
                    aria-valuenow={percent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="h-full bg-[var(--primary)] transition-all duration-150"
                    style={{ width: `${percent}%` }}
                  />
                </div>

                <dl className="mt-3 grid grid-cols-3 gap-3 text-xs">
                  <div>
                    <dt className="text-[11px] text-[var(--muted-foreground)]">
                      {t("extraction.progress.framesProcessed")}
                    </dt>
                    <dd className="font-mono font-medium">
                      {progress.processedFrames} /{" "}
                      {progress.estimatedTotalFrames}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[var(--muted-foreground)]">
                      {t("extraction.progress.elapsed")}
                    </dt>
                    <dd className="font-mono font-medium">
                      {formatElapsedMs(progress.elapsedMs)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[var(--muted-foreground)]">
                      {t("extraction.progress.remaining")}
                    </dt>
                    <dd className="font-mono font-medium">
                      {progress.estimatedRemainingMs !== null
                        ? formatElapsedMs(progress.estimatedRemainingMs)
                        : extractionJob.running
                          ? t("extraction.progress.calculating")
                          : "00:00"}
                    </dd>
                  </div>
                </dl>
              </>
            )}

            {extractionJob.lastResult &&
              !extractionJob.running &&
              !extractionJob.cancelled && (
                <div className="mt-2.5 flex flex-col gap-1">
                  <p className="font-mono text-[11px] text-[var(--status-ok)]">
                    {t("extraction.progress.summary", {
                      count: extractionJob.lastResult.totalFrames,
                      size: formatFileSize(
                        extractionJob.lastResult.totalDiskBytes
                      ),
                      elapsed: formatElapsedMs(
                        extractionJob.lastResult.elapsedMs
                      ),
                    })}
                  </p>
                  {extractionJob.lastResult.smartStats && (
                    <p className="font-mono text-[11px] text-[var(--muted-foreground)]">
                      {t("extraction.progress.smartSummary", {
                        analyzed:
                          extractionJob.lastResult.smartStats.analyzedSamples,
                        duplicates:
                          extractionJob.lastResult.smartStats
                            .discardedDuplicates,
                        dark: extractionJob.lastResult.smartStats
                          .discardedDarkFrames,
                        reduction:
                          extractionJob.lastResult.smartStats.reductionPercent,
                      })}
                    </p>
                  )}
                </div>
              )}

            {extractionJob.errorCode && (
              <div className="mt-2.5 rounded-[4px] border border-[var(--status-error)]/35 bg-[var(--status-error)]/10 px-3 py-2 text-xs text-[var(--status-error)]">
                {t(`videos.errors.${extractionJob.errorCode}`)}
              </div>
            )}
          </section>
        )}

        <Separator />

        {/* Progressive Disk-Thumbnail Frame Preview Grid */}
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
              {t("extraction.results.heading")} ({activeVideoFrames.length})
            </h2>
            {activeVideoFrames.length > 0 && (
              <span className="font-mono text-[11px] text-[var(--muted-foreground)]">
                {t("extraction.results.showingCount", {
                  shown: visibleFrames.length,
                  total: activeVideoFrames.length,
                })}
              </span>
            )}
          </div>

          {activeVideoFrames.length === 0 ? (
            <div className="rounded-[5px] border border-dashed border-[var(--border)] bg-[var(--surface)] px-4 py-6 text-center text-xs text-[var(--muted-foreground)]">
              {t("extraction.results.empty")}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                {visibleFrames.map((frame, index) => (
                  <div
                    key={frame.id}
                    className="group overflow-hidden rounded-[5px] border border-[var(--border)] bg-[var(--surface)]"
                  >
                    <div className="aspect-video w-full overflow-hidden bg-black">
                      <img
                        src={toAssetUrl(frame.thumbnailPath)}
                        alt={frame.fileName}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-contain"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-1 px-2 py-1.5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-mono text-[11px] font-medium">
                          <span>#{String(index + 1).padStart(3, "0")}</span>
                          <span className="truncate text-[var(--muted-foreground)]">
                            {formatTimestamp(frame.timestampSeconds)}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-[var(--muted-foreground)]">
                          <span>
                            {t(`extraction.results.sourceBadges.${frame.source}`)}
                          </span>
                          {frame.changeReason && (
                            <span>
                              •{" "}
                              {t(
                                `extraction.results.reasonBadges.${frame.changeReason}`
                              )}
                            </span>
                          )}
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

              {remainingCount > 0 && (
                <div className="flex justify-center pt-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}
                  >
                    {t("extraction.results.loadMore", {
                      count: Math.min(PAGE_SIZE, remainingCount),
                    })}
                  </Button>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
