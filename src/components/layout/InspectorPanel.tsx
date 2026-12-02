import { AlertTriangle, Loader2, Play, Square } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import type {
  ExtractionMode,
  OutputImageFormat,
  RangeSubMode,
  ResolutionPreset,
  SmartProfile,
} from "@/engine";
import { formatFileSize, formatTimestamp } from "@/lib/format";
import { useSession } from "@/stores/session-context";

const EXTRACTION_MODES: readonly ExtractionMode[] = [
  "smart",
  "interval",
  "count",
  "range",
  "full",
];

const SMART_PROFILES: readonly SmartProfile[] = [
  "ui",
  "bugs",
  "tutorials",
  "general",
  "compact",
  "detailed",
  "custom",
];

const RANGE_SUB_MODES: readonly RangeSubMode[] = ["interval", "count", "full"];

const RESOLUTIONS: readonly ResolutionPreset[] = [
  "original",
  "p1080",
  "p720",
  "p480",
];

const FORMATS: readonly OutputImageFormat[] = ["png", "jpg", "webp"];

interface InspectorPanelProps {
  onRequestStartExtraction: () => void;
}

export function InspectorPanel({
  onRequestStartExtraction,
}: InspectorPanelProps) {
  const { t } = useTranslation();
  const {
    activeVideo,
    extractionConfig,
    extractionEstimate,
    estimating,
    estimateError,
    extractionJob,
    updateExtractionConfig,
    applySmartProfile,
    updateSmartOptions,
    cancelActiveExtraction,
  } = useSession();

  const smart = extractionConfig.smartOptions;

  const showIntervalInput =
    extractionConfig.mode === "interval" ||
    (extractionConfig.mode === "range" &&
      extractionConfig.rangeSubMode === "interval");

  const showCountInput =
    extractionConfig.mode === "count" ||
    (extractionConfig.mode === "range" &&
      extractionConfig.rangeSubMode === "count");

  const showQualitySlider = extractionConfig.outputFormat !== "png";

  return (
    <aside
      aria-label={t("inspector.title")}
      className="flex w-72 shrink-0 flex-col border-l border-[var(--border)] bg-[var(--surface)]"
    >
      <div className="flex h-9 items-center border-b border-[var(--border)] px-3 text-xs font-semibold">
        {t("inspector.title")}
      </div>

      <div className="flex flex-1 flex-col gap-3.5 overflow-y-auto p-3">
        {/* Extraction Method */}
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="inspector-method"
            className="text-[11px] font-medium text-[var(--muted-foreground)]"
          >
            {t("inspector.methodLabel")}
          </label>
          <select
            id="inspector-method"
            value={extractionConfig.mode}
            disabled={extractionJob.running}
            onChange={(e) =>
              updateExtractionConfig({
                mode: e.target.value as ExtractionMode,
              })
            }
            className="h-8 rounded-[5px] border border-[var(--border)] bg-[var(--background)] px-2 text-xs text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--ring)] disabled:opacity-50"
          >
            {EXTRACTION_MODES.map((item) => (
              <option key={item} value={item}>
                {t(`inspector.methods.${item}`)}
              </option>
            ))}
          </select>
        </div>

        {/* Smart AI Extraction Controls */}
        {extractionConfig.mode === "smart" && (
          <div className="flex flex-col gap-3 rounded-[5px] border border-[var(--border)] bg-[var(--background)] p-2.5">
            <div className="flex flex-col gap-1">
              <label
                htmlFor="inspector-smart-profile"
                className="text-[11px] font-medium text-[var(--muted-foreground)]"
              >
                {t("inspector.profileLabel")}
              </label>
              <select
                id="inspector-smart-profile"
                value={smart.profile}
                disabled={extractionJob.running}
                onChange={(e) =>
                  applySmartProfile(e.target.value as SmartProfile)
                }
                className="h-8 rounded-[4px] border border-[var(--border)] bg-[var(--surface)] px-2 text-xs text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--ring)] disabled:opacity-50"
              >
                {SMART_PROFILES.map((prof) => (
                  <option key={prof} value={prof}>
                    {t(`inspector.profiles.${prof}`)}
                  </option>
                ))}
              </select>
              <p className="text-[10px] leading-snug text-[var(--muted-foreground)]">
                {t(`inspector.profileHints.${smart.profile}`)}
              </p>
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[11px]">
                <label
                  htmlFor="inspector-sensitivity"
                  className="font-medium text-[var(--muted-foreground)]"
                >
                  {t("inspector.sensitivityLabel")}
                </label>
                <span className="font-mono text-[var(--foreground)]">
                  {smart.sensitivity}%
                </span>
              </div>
              <input
                id="inspector-sensitivity"
                type="range"
                min={10}
                max={100}
                disabled={extractionJob.running}
                value={smart.sensitivity}
                onChange={(e) =>
                  updateSmartOptions({ sensitivity: Number(e.target.value) })
                }
                className="h-1.5 w-full cursor-pointer accent-[var(--primary)]"
              />
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[11px]">
                <label
                  htmlFor="inspector-similarity"
                  className="font-medium text-[var(--muted-foreground)]"
                >
                  {t("inspector.similarityLabel")}
                </label>
                <span className="font-mono text-[var(--foreground)]">
                  {smart.similarityThreshold}%
                </span>
              </div>
              <input
                id="inspector-similarity"
                type="range"
                min={70}
                max={99}
                disabled={extractionJob.running}
                value={smart.similarityThreshold}
                onChange={(e) =>
                  updateSmartOptions({
                    similarityThreshold: Number(e.target.value),
                  })
                }
                className="h-1.5 w-full cursor-pointer accent-[var(--primary)]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="inspector-smart-min-interval"
                  className="text-[11px] font-medium text-[var(--muted-foreground)]"
                >
                  {t("inspector.minIntervalLabel")}
                </label>
                <Input
                  id="inspector-smart-min-interval"
                  type="number"
                  step="0.1"
                  min="0"
                  max="60"
                  disabled={extractionJob.running}
                  value={smart.minIntervalSeconds}
                  onChange={(e) => {
                    const parsed = Number(e.target.value);
                    if (Number.isFinite(parsed) && parsed >= 0) {
                      updateSmartOptions({ minIntervalSeconds: parsed });
                    }
                  }}
                />
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="inspector-smart-max-frames"
                  className="text-[11px] font-medium text-[var(--muted-foreground)]"
                >
                  {t("inspector.maxFramesLabel")}
                </label>
                <Input
                  id="inspector-smart-max-frames"
                  type="number"
                  min="1"
                  max="500"
                  disabled={extractionJob.running}
                  value={smart.maxFrames}
                  onChange={(e) => {
                    const parsed = Math.floor(Number(e.target.value));
                    if (Number.isFinite(parsed) && parsed >= 1) {
                      updateSmartOptions({
                        maxFrames: Math.min(500, parsed),
                      });
                    }
                  }}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="flex items-center gap-2 text-xs text-[var(--foreground)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={smart.removeDuplicates}
                  disabled={extractionJob.running}
                  onChange={(e) =>
                    updateSmartOptions({ removeDuplicates: e.target.checked })
                  }
                  className="h-3.5 w-3.5 accent-[var(--primary)]"
                />
                <span>{t("inspector.removeDuplicates")}</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-[var(--foreground)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={smart.skipDarkFrames}
                  disabled={extractionJob.running}
                  onChange={(e) =>
                    updateSmartOptions({ skipDarkFrames: e.target.checked })
                  }
                  className="h-3.5 w-3.5 accent-[var(--primary)]"
                />
                <span>{t("inspector.skipDarkFrames")}</span>
              </label>
            </div>

            <p className="text-[10px] text-[var(--muted-foreground)]">
              {t("inspector.smartHeuristicNote")}
            </p>
          </div>
        )}

        {/* Range sub-mode & range info */}
        {extractionConfig.mode === "range" && (
          <div className="flex flex-col gap-2 rounded-[5px] border border-[var(--border)] bg-[var(--background)] p-2.5">
            <div className="flex flex-col gap-1">
              <label
                htmlFor="inspector-range-submode"
                className="text-[11px] font-medium text-[var(--muted-foreground)]"
              >
                {t("inspector.rangeSubModeLabel")}
              </label>
              <select
                id="inspector-range-submode"
                value={extractionConfig.rangeSubMode}
                disabled={extractionJob.running}
                onChange={(e) =>
                  updateExtractionConfig({
                    rangeSubMode: e.target.value as RangeSubMode,
                  })
                }
                className="h-7 rounded-[4px] border border-[var(--border)] bg-[var(--surface)] px-2 text-xs text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--ring)]"
              >
                {RANGE_SUB_MODES.map((sub) => (
                  <option key={sub} value={sub}>
                    {t(`inspector.rangeSubModes.${sub}`)}
                  </option>
                ))}
              </select>
            </div>

            {activeVideo &&
            (activeVideo.rangeStart !== null ||
              activeVideo.rangeEnd !== null) ? (
              <div className="font-mono text-[11px]">
                <div className="font-sans text-[10px] text-[var(--muted-foreground)]">
                  {t("inspector.activeRangeLabel")}
                </div>
                <div>
                  {formatTimestamp(activeVideo.rangeStart ?? 0)} →{" "}
                  {formatTimestamp(
                    activeVideo.rangeEnd ??
                      activeVideo.metadata.durationSeconds
                  )}
                </div>
              </div>
            ) : (
              <p className="text-[10px] text-[var(--muted-foreground)]">
                {t("inspector.rangeDefaultFullHint")}
              </p>
            )}
          </div>
        )}

        {/* Interval input */}
        {showIntervalInput && (
          <div className="flex flex-col gap-1">
            <label
              htmlFor="inspector-interval-seconds"
              className="text-[11px] font-medium text-[var(--muted-foreground)]"
            >
              {t("inspector.intervalLabel")}
            </label>
            <Input
              id="inspector-interval-seconds"
              type="number"
              step="0.1"
              min="0.1"
              max="3600"
              disabled={extractionJob.running}
              value={extractionConfig.intervalSeconds}
              onChange={(e) => {
                const parsed = Number(e.target.value);
                if (Number.isFinite(parsed) && parsed > 0) {
                  updateExtractionConfig({ intervalSeconds: parsed });
                }
              }}
            />
          </div>
        )}

        {/* Frame count input */}
        {showCountInput && (
          <div className="flex flex-col gap-1">
            <label
              htmlFor="inspector-frame-count"
              className="text-[11px] font-medium text-[var(--muted-foreground)]"
            >
              {t("inspector.frameCountLabel")}
            </label>
            <Input
              id="inspector-frame-count"
              type="number"
              min="1"
              max="5000"
              disabled={extractionJob.running}
              value={extractionConfig.frameCount}
              onChange={(e) => {
                const parsed = Math.floor(Number(e.target.value));
                if (Number.isFinite(parsed) && parsed >= 1) {
                  updateExtractionConfig({
                    frameCount: Math.min(5000, parsed),
                  });
                }
              }}
            />
          </div>
        )}

        <Separator />

        {/* Resolution */}
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="inspector-resolution"
            className="text-[11px] font-medium text-[var(--muted-foreground)]"
          >
            {t("inspector.resolutionLabel")}
          </label>
          <select
            id="inspector-resolution"
            value={extractionConfig.resolution}
            disabled={extractionJob.running}
            onChange={(e) =>
              updateExtractionConfig({
                resolution: e.target.value as ResolutionPreset,
              })
            }
            className="h-8 rounded-[5px] border border-[var(--border)] bg-[var(--background)] px-2 text-xs text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--ring)]"
          >
            {RESOLUTIONS.map((res) => (
              <option key={res} value={res}>
                {t(`inspector.resolutions.${res}`)}
              </option>
            ))}
          </select>
        </div>

        {/* Format */}
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="inspector-format"
            className="text-[11px] font-medium text-[var(--muted-foreground)]"
          >
            {t("inspector.formatLabel")}
          </label>
          <select
            id="inspector-format"
            value={extractionConfig.outputFormat}
            disabled={extractionJob.running}
            onChange={(e) =>
              updateExtractionConfig({
                outputFormat: e.target.value as OutputImageFormat,
              })
            }
            className="h-8 rounded-[5px] border border-[var(--border)] bg-[var(--background)] px-2 text-xs text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--ring)]"
          >
            {FORMATS.map((fmt) => (
              <option key={fmt} value={fmt}>
                {t(`inspector.formats.${fmt}`)}
              </option>
            ))}
          </select>
        </div>

        {/* Quality slider for lossy formats */}
        {showQualitySlider && (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <label
                htmlFor="inspector-quality"
                className="font-medium text-[var(--muted-foreground)]"
              >
                {t("inspector.qualityLabel")}
              </label>
              <span className="font-mono text-[var(--foreground)]">
                {extractionConfig.quality}%
              </span>
            </div>
            <input
              id="inspector-quality"
              type="range"
              min={30}
              max={100}
              disabled={extractionJob.running}
              value={extractionConfig.quality}
              onChange={(e) =>
                updateExtractionConfig({ quality: Number(e.target.value) })
              }
              className="h-1.5 w-full cursor-pointer accent-[var(--primary)]"
            />
          </div>
        )}

        <label className="flex items-center gap-2 text-xs text-[var(--foreground)] cursor-pointer">
          <input
            type="checkbox"
            checked={extractionConfig.preserveManual}
            disabled={extractionJob.running}
            onChange={(e) =>
              updateExtractionConfig({ preserveManual: e.target.checked })
            }
            className="h-3.5 w-3.5 accent-[var(--primary)]"
          />
          <span>{t("inspector.preserveManual")}</span>
        </label>

        {/* Compact Pre-extraction Estimate Box */}
        {activeVideo && (
          <div className="rounded-[5px] border border-[var(--border)] bg-[var(--background)] p-2.5 text-[11px]">
            <div className="mb-1.5 font-medium text-[var(--muted-foreground)]">
              {t("extraction.estimate.heading")}
            </div>
            {estimating ? (
              <div className="flex items-center gap-1.5 text-[var(--muted-foreground)]">
                <Loader2 className="h-3 w-3 animate-spin" />
                <span>{t("extraction.estimate.computing")}</span>
              </div>
            ) : estimateError ? (
              <div className="text-[var(--status-error)]">
                {t(`videos.errors.${estimateError}`)}
              </div>
            ) : extractionEstimate ? (
              <div className="flex flex-col gap-1 font-mono">
                <div className="flex justify-between">
                  <span className="font-sans text-[var(--muted-foreground)]">
                    {t("extraction.estimate.framesLabel")}
                  </span>
                  <span className="font-semibold">
                    {extractionEstimate.estimatedFrames}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-[var(--muted-foreground)]">
                    {t("extraction.estimate.diskLabel")}
                  </span>
                  <span className="font-semibold">
                    ~{formatFileSize(extractionEstimate.estimatedDiskBytes)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-[var(--muted-foreground)]">
                    {t("extraction.estimate.outputSizeLabel")}
                  </span>
                  <span>
                    {extractionEstimate.outputWidth}×
                    {extractionEstimate.outputHeight}
                  </span>
                </div>

                {extractionEstimate.requiresConfirmation && (
                  <div className="mt-1 flex items-start gap-1.5 rounded-[4px] border border-[var(--status-warn)]/40 bg-[var(--status-warn)]/10 px-2 py-1 font-sans text-[10px] text-[var(--status-warn)]">
                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                    <span>{t("extraction.estimate.fullWarning")}</span>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* Action Footer */}
      <div className="border-t border-[var(--border)] p-3">
        {extractionJob.running ? (
          <Button
            variant="outline"
            className="w-full"
            onClick={() => void cancelActiveExtraction()}
          >
            <Square className="h-3.5 w-3.5" />
            <span>{t("inspector.actionCancel")}</span>
          </Button>
        ) : (
          <Button
            className="w-full"
            disabled={
              !activeVideo || estimating || !!estimateError || !extractionEstimate
            }
            onClick={onRequestStartExtraction}
          >
            <Play className="h-3.5 w-3.5" />
            <span>{t("inspector.actionExtract")}</span>
          </Button>
        )}

        {!activeVideo && (
          <p className="mt-2 text-[11px] text-[var(--muted-foreground)]">
            {t("inspector.noVideoHint")}
          </p>
        )}
      </div>
    </aside>
  );
}
