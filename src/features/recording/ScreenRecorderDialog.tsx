import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  AppWindow,
  Circle,
  Crop,
  Monitor,
  Pause,
  Play,
  RefreshCw,
  Square,
  Trash2,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import type {
  DesktopPreviewSnapshot,
  ScreenCaptureMode,
  ScreenCaptureSources,
  ScreenRegion,
} from "@/engine";
import { cn } from "@/lib/utils";
import { useSession } from "@/stores/session-context";

interface ScreenRecorderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRecordingImported: () => void;
}

const FPS_OPTIONS = [15, 24, 30, 60] as const;

function formatElapsedChronometer(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) {
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function ScreenRecorderDialog({
  open,
  onOpenChange,
  onRecordingImported,
}: ScreenRecorderDialogProps) {
  const { t } = useTranslation();
  const {
    recordingStatus,
    recordingBusy,
    listCaptureSources,
    captureDesktopPreview,
    startScreenRecording,
    pauseScreenRecording,
    resumeScreenRecording,
    stopScreenRecording,
    cancelScreenRecording,
    toAssetUrl,
  } = useSession();

  const [sources, setSources] = useState<ScreenCaptureSources | null>(null);
  const [preview, setPreview] = useState<DesktopPreviewSnapshot | null>(null);
  const [loadingSources, setLoadingSources] = useState<boolean>(false);
  const [mode, setMode] = useState<ScreenCaptureMode>("fullScreen");
  const [selectedDisplayId, setSelectedDisplayId] = useState<string>("");
  const [selectedWindowId, setSelectedWindowId] = useState<string>("");
  const [region, setRegion] = useState<ScreenRegion>({
    x: 0,
    y: 0,
    width: 1280,
    height: 720,
  });
  const [fps, setFps] = useState<number>(30);
  const [drawMouse, setDrawMouse] = useState<boolean>(true);
  const [label, setLabel] = useState<string>("gravacao-tela");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Interactive drag-to-select state on desktop preview
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const [dragOrigin, setDragOrigin] = useState<{ x: number; y: number } | null>(
    null
  );

  const isActive = recordingStatus.state !== "idle";

  const refreshSourcesAndPreview = useCallback(async () => {
    setLoadingSources(true);
    setErrorMessage(null);
    try {
      const nextSources = await listCaptureSources();
      setSources(nextSources);

      const primary =
        nextSources.displays.find((d) => d.isPrimary) ??
        nextSources.displays[0];
      if (primary) {
        setSelectedDisplayId((prev) =>
          nextSources.displays.some((d) => d.id === prev) ? prev : primary.id
        );
        setRegion((prev) =>
          prev.width <= 0 || prev.height <= 0
            ? {
                x: primary.x,
                y: primary.y,
                width: primary.width,
                height: primary.height,
              }
            : prev
        );
      }
      if (nextSources.windows.length > 0) {
        setSelectedWindowId((prev) =>
          nextSources.windows.some((w) => w.id === prev)
            ? prev
            : nextSources.windows[0]!.id
        );
      }

      if (nextSources.supported) {
        try {
          const snap = await captureDesktopPreview();
          setPreview(snap);
        } catch {
          // Preview snapshot is helpful but non-fatal if desktop capture is unavailable
          setPreview(null);
        }
      }
    } catch {
      setErrorMessage(t("recording.errors.loadSourcesFailed"));
    } finally {
      setLoadingSources(false);
    }
  }, [captureDesktopPreview, listCaptureSources, t]);

  useEffect(() => {
    if (open) {
      void refreshSourcesAndPreview();
    }
  }, [open, refreshSourcesAndPreview]);

  const activeRegion: ScreenRegion = (() => {
    if (!sources) return region;
    if (mode === "fullScreen") {
      if (selectedDisplayId === "__all__") {
        return sources.virtualBounds;
      }
      const disp =
        sources.displays.find((d) => d.id === selectedDisplayId) ??
        sources.displays[0];
      if (disp) {
        return {
          x: disp.x,
          y: disp.y,
          width: disp.width,
          height: disp.height,
        };
      }
      return sources.virtualBounds;
    }
    if (mode === "window") {
      const win = sources.windows.find((w) => w.id === selectedWindowId);
      if (win) {
        return { x: win.x, y: win.y, width: win.width, height: win.height };
      }
      return sources.virtualBounds;
    }
    return region;
  })();

  const applyRegionPreset = (preset: "center720" | "leftHalf" | "rightHalf" | "full") => {
    const base =
      sources?.displays.find((d) => d.isPrimary) ??
      sources?.displays[0] ??
      sources?.virtualBounds;
    if (!base) return;
    if (preset === "full") {
      setRegion({
        x: base.x,
        y: base.y,
        width: base.width,
        height: base.height,
      });
    } else if (preset === "center720") {
      const w = Math.min(1280, base.width);
      const h = Math.min(720, base.height);
      setRegion({
        x: base.x + Math.round((base.width - w) / 2),
        y: base.y + Math.round((base.height - h) / 2),
        width: w,
        height: h,
      });
    } else if (preset === "leftHalf") {
      setRegion({
        x: base.x,
        y: base.y,
        width: Math.floor(base.width / 2),
        height: base.height,
      });
    } else {
      const half = Math.floor(base.width / 2);
      setRegion({
        x: base.x + half,
        y: base.y,
        width: base.width - half,
        height: base.height,
      });
    }
  };

  const clientToDesktopCoords = (
    clientX: number,
    clientY: number
  ): { x: number; y: number } | null => {
    const el = previewContainerRef.current;
    const bounds = preview?.bounds ?? sources?.virtualBounds;
    if (!el || !bounds || bounds.width <= 0 || bounds.height <= 0) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const normX = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const normY = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    return {
      x: Math.round(bounds.x + normX * bounds.width),
      y: Math.round(bounds.y + normY * bounds.height),
    };
  };

  const handlePreviewPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (mode !== "region" || isActive) return;
    const pt = clientToDesktopCoords(e.clientX, e.clientY);
    if (!pt) return;
    setDragOrigin(pt);
    setRegion({ x: pt.x, y: pt.y, width: 64, height: 64 });
  };

  const handlePreviewPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragOrigin || mode !== "region" || isActive) return;
    const pt = clientToDesktopCoords(e.clientX, e.clientY);
    if (!pt) return;
    const x = Math.min(dragOrigin.x, pt.x);
    const y = Math.min(dragOrigin.y, pt.y);
    const width = Math.max(64, Math.abs(pt.x - dragOrigin.x));
    const height = Math.max(64, Math.abs(pt.y - dragOrigin.y));
    setRegion({ x, y, width, height });
  };

  const handlePreviewPointerUp = () => {
    if (dragOrigin) {
      setDragOrigin(null);
    }
  };

  const handleStart = async () => {
    setErrorMessage(null);
    try {
      await startScreenRecording({
        mode,
        region: activeRegion,
        fps,
        drawMouse,
        label: label.trim() || "gravacao-tela",
      });
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.includes("FFMPEG_UNAVAILABLE")) {
        setErrorMessage(t("recording.errors.ffmpegUnavailable"));
      } else if (raw.includes("UNSUPPORTED_PLATFORM")) {
        setErrorMessage(t("recording.errors.unsupportedPlatform"));
      } else if (raw.includes("DESKTOP_RUNTIME_REQUIRED")) {
        setErrorMessage(t("recording.errors.desktopRequired"));
      } else {
        setErrorMessage(t("recording.errors.startFailed"));
      }
    }
  };

  const handlePauseOrResume = async () => {
    setErrorMessage(null);
    try {
      if (recordingStatus.state === "recording") {
        await pauseScreenRecording();
      } else if (recordingStatus.state === "paused") {
        await resumeScreenRecording();
      }
    } catch {
      setErrorMessage(t("recording.errors.actionFailed"));
    }
  };

  const handleStopAndImport = async () => {
    setErrorMessage(null);
    try {
      const res = await stopScreenRecording();
      if (res) {
        onOpenChange(false);
        onRecordingImported();
      }
    } catch {
      setErrorMessage(t("recording.errors.stopFailed"));
    }
  };

  const handleCancel = async () => {
    setErrorMessage(null);
    try {
      await cancelScreenRecording();
    } catch {
      setErrorMessage(t("recording.errors.actionFailed"));
    }
  };

  const bounds = preview?.bounds ?? sources?.virtualBounds;
  const overlayStyle = (() => {
    if (!bounds || bounds.width <= 0 || bounds.height <= 0) return null;
    const leftPct = ((activeRegion.x - bounds.x) / bounds.width) * 100;
    const topPct = ((activeRegion.y - bounds.y) / bounds.height) * 100;
    const widthPct = (activeRegion.width / bounds.width) * 100;
    const heightPct = (activeRegion.height / bounds.height) * 100;
    return {
      left: `${Math.max(0, Math.min(100, leftPct))}%`,
      top: `${Math.max(0, Math.min(100, topPct))}%`,
      width: `${Math.max(1, Math.min(100, widthPct))}%`,
      height: `${Math.max(1, Math.min(100, heightPct))}%`,
    };
  })();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-3xl"
        closeLabel={t("help.close")}
      >
        <div className="flex items-start justify-between gap-3 pr-6">
          <div>
            <DialogTitle>{t("recording.title")}</DialogTitle>
            <DialogDescription>{t("recording.subtitle")}</DialogDescription>
          </div>
          <Button
            size="sm"
            variant="outline"
            disabled={loadingSources || isActive}
            onClick={() => void refreshSourcesAndPreview()}
          >
            <RefreshCw
              className={cn("mr-1.5 h-3.5 w-3.5", loadingSources && "animate-spin")}
            />
            {t("recording.refreshSources")}
          </Button>
        </div>

        {/* Active Recording Status Banner */}
        {isActive && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[5px] border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2.5">
            <div className="flex items-center gap-2.5">
              <span
                className={cn(
                  "h-2.5 w-2.5 rounded-full",
                  recordingStatus.state === "recording"
                    ? "animate-pulse bg-red-500"
                    : "bg-[var(--status-warn)]"
                )}
              />
              <span className="text-xs font-semibold">
                {recordingStatus.state === "recording"
                  ? t("recording.stateRecording")
                  : t("recording.statePaused")}
              </span>
              <span
                data-testid="recording-chronometer"
                className="font-mono text-sm font-semibold tabular-nums"
              >
                {formatElapsedChronometer(recordingStatus.elapsedMs)}
              </span>
              <span className="text-[11px] text-[var(--muted-foreground)]">
                •{" "}
                {t("recording.segmentsLabel", {
                  count: recordingStatus.segmentsCount,
                })}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="outline"
                disabled={recordingBusy}
                onClick={() => void handlePauseOrResume()}
              >
                {recordingStatus.state === "recording" ? (
                  <>
                    <Pause className="mr-1 h-3.5 w-3.5" />
                    {t("recording.actions.pause")}
                  </>
                ) : (
                  <>
                    <Play className="mr-1 h-3.5 w-3.5" />
                    {t("recording.actions.resume")}
                  </>
                )}
              </Button>
              <Button
                size="sm"
                disabled={recordingBusy}
                onClick={() => void handleStopAndImport()}
              >
                <Square className="mr-1 h-3.5 w-3.5" />
                {t("recording.actions.stopAndImport")}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={recordingBusy}
                onClick={() => void handleCancel()}
                aria-label={t("recording.actions.discard")}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}

        {/* Mode selector */}
        <div className="mt-4 grid grid-cols-3 gap-2">
          {(
            [
              ["fullScreen", Monitor],
              ["window", AppWindow],
              ["region", Crop],
            ] as const
          ).map(([modeKey, Icon]) => {
            const active = mode === modeKey;
            return (
              <button
                key={modeKey}
                type="button"
                disabled={isActive}
                onClick={() => setMode(modeKey)}
                className={cn(
                  "flex items-center gap-2 rounded-[5px] border px-3 py-2 text-left text-xs transition-colors disabled:opacity-50",
                  active
                    ? "border-[var(--foreground)] bg-[var(--surface)] font-semibold"
                    : "border-[var(--border)] hover:border-[var(--border-strong)]"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">
                  {t(`recording.modes.${modeKey}`)}
                </span>
              </button>
            );
          })}
        </div>

        {/* Mode-specific selector */}
        <div className="mt-3 space-y-3">
          {mode === "fullScreen" && sources && (
            <div className="space-y-1">
              <label
                htmlFor="rec-display-select"
                className="block text-[11px] font-medium text-[var(--muted-foreground)]"
              >
                {t("recording.fields.displayLabel")}
              </label>
              <select
                id="rec-display-select"
                disabled={isActive}
                value={selectedDisplayId}
                onChange={(e) => setSelectedDisplayId(e.target.value)}
                className="h-8 w-full rounded-[4px] border border-[var(--border)] bg-[var(--background)] px-2 text-xs text-[var(--foreground)] focus:border-[var(--border-strong)] focus:outline-none"
              >
                {sources.displays.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                    {d.isPrimary ? ` (${t("recording.primaryBadge")})` : ""} —{" "}
                    {d.width}×{d.height}
                  </option>
                ))}
                {sources.displays.length > 1 && (
                  <option value="__all__">
                    {t("recording.allDisplaysOption")} (
                    {sources.virtualBounds.width}×{sources.virtualBounds.height})
                  </option>
                )}
              </select>
            </div>
          )}

          {mode === "window" && sources && (
            <div className="space-y-1">
              <label
                htmlFor="rec-window-select"
                className="block text-[11px] font-medium text-[var(--muted-foreground)]"
              >
                {t("recording.fields.windowLabel")}
              </label>
              {sources.windows.length === 0 ? (
                <p className="text-xs text-[var(--muted-foreground)]">
                  {t("recording.noWindowsFound")}
                </p>
              ) : (
                <select
                  id="rec-window-select"
                  disabled={isActive}
                  value={selectedWindowId}
                  onChange={(e) => setSelectedWindowId(e.target.value)}
                  className="h-8 w-full rounded-[4px] border border-[var(--border)] bg-[var(--background)] px-2 text-xs text-[var(--foreground)] focus:border-[var(--border-strong)] focus:outline-none"
                >
                  {sources.windows.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.title} ({w.width}×{w.height})
                    </option>
                  ))}
                </select>
              )}
              <p className="text-[11px] text-[var(--muted-foreground)]">
                {t("recording.windowVisibleHint")}
              </p>
            </div>
          )}

          {mode === "region" && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-[var(--muted-foreground)]">
                  {t("recording.regionDragHint")}
                </span>
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      ["center720", t("recording.presets.center720")],
                      ["leftHalf", t("recording.presets.leftHalf")],
                      ["rightHalf", t("recording.presets.rightHalf")],
                      ["full", t("recording.presets.full")],
                    ] as const
                  ).map(([key, text]) => (
                    <Button
                      key={key}
                      size="sm"
                      variant="outline"
                      disabled={isActive}
                      onClick={() => applyRegionPreset(key)}
                      className="h-6 px-2 text-[10px]"
                    >
                      {text}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {(
                  [
                    ["x", "X", region.x],
                    ["y", "Y", region.y],
                    ["width", t("recording.fields.widthLabel"), region.width],
                    ["height", t("recording.fields.heightLabel"), region.height],
                  ] as const
                ).map(([field, lbl, val]) => (
                  <div key={field} className="space-y-0.5">
                    <label
                      htmlFor={`rec-region-${field}`}
                      className="block text-[10px] text-[var(--muted-foreground)]"
                    >
                      {lbl}
                    </label>
                    <input
                      id={`rec-region-${field}`}
                      type="number"
                      disabled={isActive}
                      value={val}
                      onChange={(e) => {
                        const n = Number.parseInt(e.target.value, 10);
                        if (!Number.isFinite(n)) return;
                        setRegion((prev) => ({
                          ...prev,
                          [field]:
                            field === "width" || field === "height"
                              ? Math.max(64, n)
                              : n,
                        }));
                      }}
                      className="h-7 w-full rounded-[4px] border border-[var(--border)] bg-[var(--background)] px-2 font-mono text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Live desktop preview with capture area overlay */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-[var(--muted-foreground)]">
              <span>{t("recording.previewLabel")}</span>
              <span className="font-mono">
                {activeRegion.width}×{activeRegion.height} ({activeRegion.x},{" "}
                {activeRegion.y})
              </span>
            </div>

            <div
              ref={previewContainerRef}
              onPointerDown={handlePreviewPointerDown}
              onPointerMove={handlePreviewPointerMove}
              onPointerUp={handlePreviewPointerUp}
              className={cn(
                "relative aspect-video w-full overflow-hidden rounded-[5px] border border-[var(--border)] bg-black select-none",
                mode === "region" && !isActive && "cursor-crosshair"
              )}
            >
              {preview ? (
                <img
                  src={toAssetUrl(preview.filePath)}
                  alt={t("recording.previewLabel")}
                  draggable={false}
                  className="h-full w-full object-fill"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-xs text-[var(--muted-foreground)]">
                  {loadingSources
                    ? t("recording.loadingPreview")
                    : t("recording.previewUnavailable")}
                </div>
              )}

              {overlayStyle && (
                <div
                  style={overlayStyle}
                  className="pointer-events-none absolute border-2 border-red-500 bg-red-500/15"
                />
              )}
            </div>
          </div>

          {/* Recording parameters */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <label
                htmlFor="rec-label"
                className="block text-[11px] font-medium text-[var(--muted-foreground)]"
              >
                {t("recording.fields.labelName")}
              </label>
              <input
                id="rec-label"
                type="text"
                disabled={isActive}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className="h-8 w-full rounded-[4px] border border-[var(--border)] bg-[var(--background)] px-2.5 text-xs"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="rec-fps"
                className="block text-[11px] font-medium text-[var(--muted-foreground)]"
              >
                {t("recording.fields.fpsLabel")}
              </label>
              <select
                id="rec-fps"
                disabled={isActive}
                value={fps}
                onChange={(e) => setFps(Number(e.target.value))}
                className="h-8 w-full rounded-[4px] border border-[var(--border)] bg-[var(--background)] px-2 text-xs"
              >
                {FPS_OPTIONS.map((v) => (
                  <option key={v} value={v}>
                    {v} FPS
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end pb-1.5">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--foreground)]">
                <input
                  type="checkbox"
                  disabled={isActive}
                  checked={drawMouse}
                  onChange={(e) => setDrawMouse(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[var(--primary)]"
                />
                <span>{t("recording.fields.drawMouse")}</span>
              </label>
            </div>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[5px] border border-[var(--border-strong)] bg-[var(--surface)] p-2.5 text-xs text-[var(--status-error)]"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}
        </div>

        {/* Footer action bar */}
        <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
          <span className="text-[11px] text-[var(--muted-foreground)]">
            {t("recording.autoImportNote")}
          </span>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              {isActive ? t("recording.actions.hideWindow") : t("help.close")}
            </Button>

            {!isActive && (
              <Button
                size="sm"
                disabled={recordingBusy || sources?.supported === false}
                onClick={() => void handleStart()}
              >
                <Circle className="mr-1.5 h-3 w-3 fill-current" />
                {t("recording.actions.start")}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
