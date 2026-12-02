import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FolderOutput,
  Grid2x2,
  ImageDown,
  Star,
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
  MosaicExportKind,
  MosaicExportRequest,
  MosaicExportResult,
  OutputImageFormat,
} from "@/engine";
import { estimateMosaicDimensions } from "@/features/exports/naming";
import { formatFileSize, formatTimestamp } from "@/lib/format";
import { cn } from "@/lib/utils";
import { usePreferences } from "@/stores/preferences-context";
import { useSession } from "@/stores/session-context";

interface MosaicsWorkspaceProps {
  onGoToVideos: () => void;
  onGoToExtract: () => void;
  onGoToGallery: () => void;
}

const COLUMN_PRESETS = [1, 2, 3, 4, 5, 6] as const;
const CELL_WIDTH_PRESETS = [320, 480, 640, 800] as const;
const FORMAT_OPTIONS: OutputImageFormat[] = ["jpg", "png", "webp"];
const BG_PRESETS = [
  { id: "dark", hex: "#141414" },
  { id: "neutral", hex: "#262626" },
  { id: "light", hex: "#FFFFFF" },
  { id: "softLight", hex: "#F2F2F2" },
] as const;

function isDarkHex(hex: string): boolean {
  const cleaned = hex.replace("#", "");
  if (cleaned.length !== 6) return true;
  const r = Number.parseInt(cleaned.slice(0, 2), 16);
  const g = Number.parseInt(cleaned.slice(2, 4), 16);
  const b = Number.parseInt(cleaned.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b < 140;
}

function defaultTitleFromFileName(fileName: string): string {
  return fileName.replace(/\.[^/.]+$/, "").replace(/[_-]+/g, " ").trim();
}

export function MosaicsWorkspace({
  onGoToVideos,
  onGoToExtract,
  onGoToGallery,
}: MosaicsWorkspaceProps) {
  const { t } = useTranslation();
  const { preferences } = usePreferences();
  const {
    activeVideo,
    activeVideoFrames,
    pickExportDirectory,
    pickSaveFile,
    exportMosaic,
    toAssetUrl,
  } = useSession();

  const [onlyImportant, setOnlyImportant] = useState<boolean>(false);
  const [title, setTitle] = useState<string>("");
  const [columns, setColumns] = useState<number>(3);
  const [maxImagesPerSheetInput, setMaxImagesPerSheetInput] =
    useState<string>("12");
  const [cellWidth, setCellWidth] = useState<number>(480);
  const [spacing, setSpacing] = useState<number>(16);
  const [margin, setMargin] = useState<number>(24);
  const [backgroundHex, setBackgroundHex] = useState<string>("#141414");
  const [showHeader, setShowHeader] = useState<boolean>(true);
  const [showNumbers, setShowNumbers] = useState<boolean>(true);
  const [showTimestamps, setShowTimestamps] = useState<boolean>(true);
  const [showDescriptions, setShowDescriptions] = useState<boolean>(true);
  const [outputFormat, setOutputFormat] = useState<OutputImageFormat>("jpg");
  const [quality, setQuality] = useState<number>(90);

  const [previewSheetIndex, setPreviewSheetIndex] = useState<number>(0);
  const [exporting, setExporting] = useState<boolean>(false);
  const [lastResult, setLastResult] = useState<MosaicExportResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingOverwrite, setPendingOverwrite] = useState<{
    request: MosaicExportRequest;
    targetPath: string;
  } | null>(null);

  const activeVideoId = activeVideo?.id ?? null;
  const activeVideoFileName = activeVideo?.metadata.fileName ?? "";
  useEffect(() => {
    if (activeVideoId) {
      setTitle(defaultTitleFromFileName(activeVideoFileName));
      setLastResult(null);
      setErrorMessage(null);
      setPreviewSheetIndex(0);
    }
  }, [activeVideoId, activeVideoFileName]);

  const importantCount = useMemo(
    () => activeVideoFrames.filter((f) => f.important).length,
    [activeVideoFrames]
  );

  const selectedFrames = useMemo(
    () =>
      onlyImportant
        ? activeVideoFrames.filter((f) => f.important)
        : activeVideoFrames,
    [activeVideoFrames, onlyImportant]
  );

  const perSheet = useMemo(() => {
    const parsed = Number.parseInt(maxImagesPerSheetInput.trim(), 10);
    if (!Number.isFinite(parsed) || parsed < 1) return 12;
    return Math.min(64, parsed);
  }, [maxImagesPerSheetInput]);
  const sheets = useMemo(() => {
    const out: (typeof selectedFrames)[] = [];
    for (let i = 0; i < selectedFrames.length; i += perSheet) {
      out.push(selectedFrames.slice(i, i + perSheet));
    }
    return out;
  }, [selectedFrames, perSheet]);

  const safeSheetIdx = Math.min(
    previewSheetIndex,
    Math.max(0, sheets.length - 1)
  );
  const currentSheetFrames = sheets[safeSheetIdx] ?? [];

  const metrics = useMemo(
    () =>
      estimateMosaicDimensions(
        selectedFrames,
        columns,
        perSheet,
        cellWidth,
        spacing,
        margin,
        showHeader,
        showNumbers,
        showTimestamps,
        showDescriptions
      ),
    [
      selectedFrames,
      columns,
      perSheet,
      cellWidth,
      spacing,
      margin,
      showHeader,
      showNumbers,
      showTimestamps,
      showDescriptions,
    ]
  );

  const darkCanvas = isDarkHex(backgroundHex);

  const buildRequest = (
    kind: MosaicExportKind,
    destinationPath: string,
    overwrite: boolean
  ): MosaicExportRequest => ({
    kind,
    destinationPath,
    overwrite,
    title: title.trim(),
    language: preferences.exportLanguage,
    columns,
    maxImagesPerSheet: perSheet,
    cellWidth,
    spacing,
    margin,
    backgroundHex,
    showHeader,
    showNumbers,
    showTimestamps,
    showDescriptions,
    outputFormat,
    quality,
    frames: selectedFrames.map((f) => ({
      filePath: f.filePath,
      timestampSeconds: f.timestampSeconds,
      width: f.width,
      height: f.height,
      source: f.source,
      important: f.important,
      description: f.description.trim(),
      notes: f.notes.trim(),
      changeReason: f.changeReason,
    })),
  });

  const executeExport = async (request: MosaicExportRequest) => {
    setExporting(true);
    setErrorMessage(null);
    setLastResult(null);
    try {
      const res = await exportMosaic(request);
      setLastResult(res);
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.includes("TARGET_ALREADY_EXISTS:")) {
        const idx = raw.indexOf("TARGET_ALREADY_EXISTS:");
        setPendingOverwrite({
          request,
          targetPath: raw.slice(idx + "TARGET_ALREADY_EXISTS:".length).trim(),
        });
      } else if (raw.includes("DESKTOP_RUNTIME_REQUIRED")) {
        setErrorMessage(t("mosaics.feedback.desktopRequiredError"));
      } else if (raw.includes("NO_FRAMES_SELECTED")) {
        setErrorMessage(t("mosaics.feedback.noFramesError"));
      } else {
        setErrorMessage(t("mosaics.feedback.exportError"));
      }
    } finally {
      setExporting(false);
    }
  };

  const handleStartExport = async (kind: MosaicExportKind) => {
    if (selectedFrames.length === 0) {
      setErrorMessage(t("mosaics.feedback.noFramesError"));
      return;
    }

    setErrorMessage(null);
    try {
      let destinationPath: string | null = null;
      if (kind === "folder") {
        destinationPath = await pickExportDirectory(
          t("mosaics.dialogs.pickFolderTitle")
        );
      } else if (kind === "zip") {
        destinationPath = await pickSaveFile({
          title: t("mosaics.dialogs.saveZipTitle"),
          defaultPath: "mosaicos.zip",
          filterName: t("aiContext.dialogs.zipFilter"),
          extensions: ["zip"],
        });
      } else {
        destinationPath = await pickSaveFile({
          title: t("mosaics.dialogs.saveImageTitle"),
          defaultPath: `mosaico.${outputFormat}`,
          filterName: outputFormat.toUpperCase(),
          extensions: [outputFormat],
        });
      }

      if (!destinationPath) return;
      await executeExport(buildRequest(kind, destinationPath, false));
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.includes("DESKTOP_RUNTIME_REQUIRED")) {
        setErrorMessage(t("mosaics.feedback.desktopRequiredError"));
      } else {
        setErrorMessage(t("mosaics.feedback.exportError"));
      }
    }
  };

  const handleConfirmOverwrite = async () => {
    if (!pendingOverwrite) return;
    const req: MosaicExportRequest = {
      ...pendingOverwrite.request,
      overwrite: true,
    };
    setPendingOverwrite(null);
    await executeExport(req);
  };

  if (!activeVideo) {
    return (
      <div className="flex h-full flex-col">
        <div className="border-b border-[var(--border)] px-5 py-3">
          <h1 className="text-sm font-semibold tracking-tight">
            {t("mosaics.title")}
          </h1>
          <p className="text-xs text-[var(--muted-foreground)]">
            {t("mosaics.subtitle")}
          </p>
        </div>
        <div className="flex flex-1 items-center justify-center p-8">
          <div className="max-w-md rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
            <Grid2x2 className="mx-auto mb-2.5 h-5 w-5 text-[var(--muted-foreground)]" />
            <h2 className="text-sm font-semibold">
              {t("aiContext.emptyNoVideoTitle")}
            </h2>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              {t("mosaics.emptyNoVideoBody")}
            </p>
            <div className="mt-4 flex justify-center">
              <Button size="sm" onClick={onGoToVideos}>
                {t("aiContext.goToVideos")}
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (activeVideoFrames.length === 0) {
    return (
      <div className="flex h-full flex-col">
        <div className="border-b border-[var(--border)] px-5 py-3">
          <h1 className="text-sm font-semibold tracking-tight">
            {t("mosaics.title")}
          </h1>
          <p className="text-xs text-[var(--muted-foreground)]">
            {t("mosaics.subtitle")}
          </p>
        </div>
        <div className="flex flex-1 items-center justify-center p-8">
          <div className="max-w-md rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
            <Grid2x2 className="mx-auto mb-2.5 h-5 w-5 text-[var(--muted-foreground)]" />
            <h2 className="text-sm font-semibold">
              {t("mosaics.emptyNoFramesTitle")}
            </h2>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              {t("mosaics.emptyNoFramesBody")}
            </p>
            <div className="mt-4 flex justify-center gap-2">
              <Button size="sm" onClick={onGoToExtract}>
                {t("aiContext.goToExtract")}
              </Button>
              <Button size="sm" variant="outline" onClick={onGoToGallery}>
                {t("aiContext.goToGallery")}
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const globalStartOffset = safeSheetIdx * perSheet;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-3">
        <div>
          <h1 className="text-sm font-semibold tracking-tight">
            {t("mosaics.title")}
          </h1>
          <p className="text-xs text-[var(--muted-foreground)]">
            {t("mosaics.subtitle")}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div
            className="inline-flex rounded-[4px] border border-[var(--border)] bg-[var(--surface)] p-0.5"
            role="group"
          >
            <button
              type="button"
              onClick={() => {
                setOnlyImportant(false);
                setPreviewSheetIndex(0);
              }}
              className={cn(
                "rounded-[3px] px-2.5 py-1 text-[11px] font-medium transition-colors",
                !onlyImportant
                  ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                  : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              )}
            >
              {t("mosaics.scopeAll", { count: activeVideoFrames.length })}
            </button>
            <button
              type="button"
              disabled={importantCount === 0}
              onClick={() => {
                setOnlyImportant(true);
                setPreviewSheetIndex(0);
              }}
              className={cn(
                "inline-flex items-center gap-1 rounded-[3px] px-2.5 py-1 text-[11px] font-medium transition-colors disabled:opacity-40",
                onlyImportant
                  ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                  : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              )}
            >
              <Star className="h-3 w-3" />
              {t("mosaics.scopeImportant", { count: importantCount })}
            </button>
          </div>

          <Button size="sm" variant="outline" onClick={onGoToGallery}>
            {t("aiContext.goToGallery")}
          </Button>
        </div>
      </div>

      {/* Main 2-column body */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        {/* Left: Live visual mosaic preview */}
        <div className="flex min-w-0 flex-1 flex-col p-5 lg:overflow-y-auto">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-[var(--muted-foreground)]">
              <span className="font-medium text-[var(--foreground)]">
                {t("mosaics.previewTitle")}
              </span>
              <span>•</span>
              <span className="font-mono">
                {metrics.sheetWidth}×{metrics.sheetHeight} px
              </span>
              <span>•</span>
              <span>
                {t("mosaics.sheetsSummary", {
                  sheets: metrics.sheetsCount,
                  frames: selectedFrames.length,
                })}
              </span>
            </div>

            {sheets.length > 1 && (
              <div className="flex items-center gap-1.5">
                <Button
                  size="icon"
                  variant="outline"
                  disabled={safeSheetIdx === 0}
                  onClick={() => setPreviewSheetIndex((i) => Math.max(0, i - 1))}
                  aria-label={t("mosaics.prevSheet")}
                  className="h-7 w-7"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                <span className="font-mono text-[11px] text-[var(--foreground)]">
                  {t("mosaics.sheetCounter", {
                    current: safeSheetIdx + 1,
                    total: sheets.length,
                  })}
                </span>
                <Button
                  size="icon"
                  variant="outline"
                  disabled={safeSheetIdx >= sheets.length - 1}
                  onClick={() =>
                    setPreviewSheetIndex((i) =>
                      Math.min(sheets.length - 1, i + 1)
                    )
                  }
                  aria-label={t("mosaics.nextSheet")}
                  className="h-7 w-7"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
          </div>

          {/* Contact Sheet Canvas */}
          <div className="flex-1 overflow-auto rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-4">
            <div
              data-testid="mosaic-preview-sheet"
              style={{
                backgroundColor: backgroundHex,
                padding: `${Math.round(margin * 0.6)}px`,
                color: darkCanvas ? "#F2F2F2" : "#141414",
              }}
              className="mx-auto max-w-4xl rounded-[4px] border border-[var(--border)] shadow-sm"
            >
              {showHeader && (
                <div
                  className="mb-3 flex items-center justify-between border-b pb-2 text-xs"
                  style={{
                    borderColor: darkCanvas ? "#3E3E3E" : "#D0D0D0",
                  }}
                >
                  <span className="truncate font-semibold">
                    {title.trim() || t("mosaics.defaultTitle")}
                  </span>
                  <span
                    className="shrink-0 font-mono text-[10px]"
                    style={{
                      color: darkCanvas ? "#AFAFAF" : "#5F5F5F",
                    }}
                  >
                    {t("mosaics.sheetCounter", {
                      current: safeSheetIdx + 1,
                      total: Math.max(1, sheets.length),
                    })}{" "}
                    • {selectedFrames.length} frames
                  </span>
                </div>
              )}

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: `repeat(${Math.min(columns, Math.max(1, currentSheetFrames.length))}, minmax(0, 1fr))`,
                  gap: `${Math.round(spacing * 0.6)}px`,
                }}
              >
                {currentSheetFrames.map((frame, slotIdx) => {
                  const globalNum = globalStartOffset + slotIdx + 1;
                  const desc = frame.description.trim() || frame.notes.trim();
                  return (
                    <div
                      key={frame.id}
                      style={{
                        backgroundColor: darkCanvas ? "#202020" : "#F5F5F5",
                        borderColor: frame.important
                          ? darkCanvas
                            ? "#F2F2F2"
                            : "#141414"
                          : darkCanvas
                            ? "#3E3E3E"
                            : "#D0D0D0",
                      }}
                      className="overflow-hidden border"
                    >
                      <div
                        className="aspect-video w-full overflow-hidden"
                        style={{
                          backgroundColor: darkCanvas ? "#080808" : "#EBEBEB",
                        }}
                      >
                        <img
                          src={toAssetUrl(frame.thumbnailPath)}
                          alt={`Frame ${globalNum}`}
                          className="h-full w-full object-contain"
                        />
                      </div>

                      {(showNumbers || showTimestamps || showDescriptions) && (
                        <div className="space-y-0.5 px-2 py-1.5 text-[10px]">
                          {(showNumbers || showTimestamps) && (
                            <div className="flex items-center justify-between gap-1 font-mono font-semibold">
                              <span>
                                {showNumbers
                                  ? `#${String(globalNum).padStart(3, "0")}`
                                  : ""}
                                {showNumbers && showTimestamps ? "  " : ""}
                                {showTimestamps
                                  ? formatTimestamp(frame.timestampSeconds)
                                  : ""}
                              </span>
                              {frame.important && (
                                <span className="text-[9px] uppercase">
                                  ★
                                </span>
                              )}
                            </div>
                          )}
                          {showDescriptions && desc && (
                            <p
                              className="line-clamp-2 text-[10px] leading-snug"
                              style={{
                                color: darkCanvas ? "#B0B0B0" : "#5F5F5F",
                              }}
                            >
                              {desc}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Mosaic parameters & export actions */}
        <aside className="flex w-full shrink-0 flex-col border-t border-[var(--border)] bg-[var(--surface)] lg:w-[370px] lg:border-t-0 lg:border-l lg:overflow-y-auto">
          <div className="space-y-4 border-b border-[var(--border)] p-4">
            <h2 className="text-xs font-semibold text-[var(--foreground)]">
              {t("mosaics.layoutSectionTitle")}
            </h2>

            <div className="space-y-1">
              <label
                htmlFor="mosaic-title"
                className="block text-[11px] font-medium text-[var(--muted-foreground)]"
              >
                {t("mosaics.fields.titleLabel")}
              </label>
              <input
                id="mosaic-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t("mosaics.defaultTitle")}
                className="h-8 w-full rounded-[4px] border border-[var(--border)] bg-[var(--background)] px-2.5 text-xs text-[var(--foreground)] focus:border-[var(--border-strong)] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label
                  htmlFor="mosaic-columns"
                  className="block text-[11px] font-medium text-[var(--muted-foreground)]"
                >
                  {t("mosaics.fields.columnsLabel")}
                </label>
                <select
                  id="mosaic-columns"
                  value={columns}
                  onChange={(e) => setColumns(Number(e.target.value))}
                  className="h-8 w-full rounded-[4px] border border-[var(--border)] bg-[var(--background)] px-2 text-xs text-[var(--foreground)] focus:border-[var(--border-strong)] focus:outline-none"
                >
                  {COLUMN_PRESETS.map((c) => (
                    <option key={c} value={c}>
                      {t("mosaics.columnsOption", { count: c })}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="mosaic-per-sheet"
                  className="block text-[11px] font-medium text-[var(--muted-foreground)]"
                >
                  {t("mosaics.fields.maxPerSheetLabel")}
                </label>
                <input
                  id="mosaic-per-sheet"
                  type="number"
                  min={1}
                  max={64}
                  value={maxImagesPerSheetInput}
                  onChange={(e) => {
                    setMaxImagesPerSheetInput(e.target.value);
                    setPreviewSheetIndex(0);
                  }}
                  onBlur={() => setMaxImagesPerSheetInput(String(perSheet))}
                  className="h-8 w-full rounded-[4px] border border-[var(--border)] bg-[var(--background)] px-2 text-xs text-[var(--foreground)] focus:border-[var(--border-strong)] focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="mosaic-cell-width"
                className="block text-[11px] font-medium text-[var(--muted-foreground)]"
              >
                {t("mosaics.fields.cellWidthLabel")}
              </label>
              <select
                id="mosaic-cell-width"
                value={cellWidth}
                onChange={(e) => setCellWidth(Number(e.target.value))}
                className="h-8 w-full rounded-[4px] border border-[var(--border)] bg-[var(--background)] px-2 text-xs text-[var(--foreground)] focus:border-[var(--border-strong)] focus:outline-none"
              >
                {CELL_WIDTH_PRESETS.map((w) => (
                  <option key={w} value={w}>
                    {t(`mosaics.cellWidths.w${w}`)}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label
                  htmlFor="mosaic-spacing"
                  className="block text-[11px] font-medium text-[var(--muted-foreground)]"
                >
                  {t("mosaics.fields.spacingLabel", { value: spacing })}
                </label>
                <input
                  id="mosaic-spacing"
                  type="range"
                  min={0}
                  max={48}
                  step={4}
                  value={spacing}
                  onChange={(e) => setSpacing(Number(e.target.value))}
                  className="w-full accent-[var(--primary)]"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="mosaic-margin"
                  className="block text-[11px] font-medium text-[var(--muted-foreground)]"
                >
                  {t("mosaics.fields.marginLabel", { value: margin })}
                </label>
                <input
                  id="mosaic-margin"
                  type="range"
                  min={0}
                  max={64}
                  step={4}
                  value={margin}
                  onChange={(e) => setMargin(Number(e.target.value))}
                  className="w-full accent-[var(--primary)]"
                />
              </div>
            </div>

            {/* Background color */}
            <div className="space-y-1.5">
              <span className="block text-[11px] font-medium text-[var(--muted-foreground)]">
                {t("mosaics.fields.backgroundLabel")}
              </span>
              <div className="flex items-center gap-2">
                {BG_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setBackgroundHex(preset.hex)}
                    title={preset.hex}
                    aria-label={t(`mosaics.backgrounds.${preset.id}`)}
                    style={{ backgroundColor: preset.hex }}
                    className={cn(
                      "h-6 w-6 rounded-[4px] border",
                      backgroundHex.toUpperCase() === preset.hex
                        ? "ring-2 ring-[var(--foreground)] ring-offset-1 ring-offset-[var(--surface)]"
                        : "border-[var(--border-strong)]"
                    )}
                  />
                ))}
                <input
                  type="color"
                  value={backgroundHex}
                  onChange={(e) => setBackgroundHex(e.target.value)}
                  aria-label={t("mosaics.fields.customColorLabel")}
                  className="h-6 w-8 cursor-pointer rounded-[4px] border border-[var(--border)] bg-transparent p-0"
                />
                <span className="font-mono text-[11px] text-[var(--muted-foreground)]">
                  {backgroundHex.toUpperCase()}
                </span>
              </div>
            </div>

            {/* Overlay toggles */}
            <div className="space-y-1.5 pt-1">
              <span className="block text-[11px] font-medium text-[var(--muted-foreground)]">
                {t("mosaics.fields.overlaysLabel")}
              </span>
              {(
                [
                  ["showHeader", showHeader, setShowHeader],
                  ["showNumbers", showNumbers, setShowNumbers],
                  ["showTimestamps", showTimestamps, setShowTimestamps],
                  ["showDescriptions", showDescriptions, setShowDescriptions],
                ] as const
              ).map(([key, checked, setter]) => (
                <label
                  key={key}
                  className="flex cursor-pointer items-center gap-2 text-xs text-[var(--foreground)]"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => setter(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[var(--primary)]"
                  />
                  <span>{t(`mosaics.overlays.${key}`)}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Output & Export */}
          <div className="space-y-3 p-4">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label
                  htmlFor="mosaic-format"
                  className="block text-[11px] font-medium text-[var(--muted-foreground)]"
                >
                  {t("aiContext.exportSettings.formatLabel")}
                </label>
                <select
                  id="mosaic-format"
                  value={outputFormat}
                  onChange={(e) =>
                    setOutputFormat(e.target.value as OutputImageFormat)
                  }
                  className="h-8 w-full rounded-[4px] border border-[var(--border)] bg-[var(--background)] px-2 text-xs text-[var(--foreground)] focus:border-[var(--border-strong)] focus:outline-none"
                >
                  {FORMAT_OPTIONS.map((fmt) => (
                    <option key={fmt} value={fmt}>
                      {t(`extraction.formats.${fmt}`)}
                    </option>
                  ))}
                </select>
              </div>

              {outputFormat !== "png" && (
                <div className="space-y-1">
                  <label
                    htmlFor="mosaic-quality"
                    className="block text-[11px] font-medium text-[var(--muted-foreground)]"
                  >
                    {t("aiContext.exportSettings.qualityLabel", {
                      value: quality,
                    })}
                  </label>
                  <input
                    id="mosaic-quality"
                    type="range"
                    min={40}
                    max={100}
                    value={quality}
                    onChange={(e) => setQuality(Number(e.target.value))}
                    className="mt-2 w-full accent-[var(--primary)]"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-between rounded-[4px] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-xs">
              <span className="text-[var(--muted-foreground)]">
                {t("mosaics.estimatedOutput")}
              </span>
              <span className="font-mono font-semibold text-[var(--foreground)]">
                ~{formatFileSize(metrics.estimatedTotalBytes)}
              </span>
            </div>

            <div className="space-y-2 pt-1">
              {metrics.sheetsCount <= 1 ? (
                <Button
                  size="sm"
                  className="w-full"
                  disabled={exporting || selectedFrames.length === 0}
                  onClick={() => void handleStartExport("singleImage")}
                >
                  <ImageDown className="mr-1.5 h-3.5 w-3.5" />
                  {exporting
                    ? t("mosaics.actions.exporting")
                    : t("mosaics.actions.saveSingle")}
                </Button>
              ) : (
                <Button
                  size="sm"
                  className="w-full"
                  disabled={exporting || selectedFrames.length === 0}
                  onClick={() => void handleStartExport("folder")}
                >
                  <FolderOutput className="mr-1.5 h-3.5 w-3.5" />
                  {exporting
                    ? t("mosaics.actions.exporting")
                    : t("mosaics.actions.exportMultiFolder", {
                        count: metrics.sheetsCount,
                      })}
                </Button>
              )}

              <div className="grid grid-cols-2 gap-2">
                {metrics.sheetsCount <= 1 ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={exporting || selectedFrames.length === 0}
                    onClick={() => void handleStartExport("folder")}
                    className="text-[11px]"
                  >
                    <FolderOutput className="mr-1.5 h-3.5 w-3.5" />
                    {t("mosaics.actions.exportFolder")}
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={exporting || selectedFrames.length === 0}
                    onClick={() => void handleStartExport("singleImage")}
                    className="text-[11px]"
                  >
                    <ImageDown className="mr-1.5 h-3.5 w-3.5" />
                    {t("mosaics.actions.saveSequential")}
                  </Button>
                )}

                <Button
                  size="sm"
                  variant="outline"
                  disabled={exporting || selectedFrames.length === 0}
                  onClick={() => void handleStartExport("zip")}
                  className="text-[11px]"
                >
                  <Archive className="mr-1.5 h-3.5 w-3.5" />
                  {t("mosaics.actions.exportZip")}
                </Button>
              </div>
            </div>

            {lastResult && (
              <div
                role="status"
                className="rounded-[5px] border border-[var(--border-strong)] bg-[var(--background)] p-2.5 text-xs"
              >
                <div className="flex items-center gap-1.5 font-medium text-[var(--foreground)]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--status-ok)]" />
                  {t("mosaics.feedback.successTitle")}
                </div>
                <p className="mt-1 text-[11px] text-[var(--muted-foreground)]">
                  {t("mosaics.feedback.successDetails", {
                    sheets: lastResult.sheetsGenerated,
                    frames: lastResult.exportedFrames,
                    size: formatFileSize(lastResult.totalBytes),
                  })}
                </p>
                <p className="mt-1 break-all font-mono text-[10px] text-[var(--muted-foreground)]">
                  {lastResult.outputPath}
                </p>
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-[5px] border border-[var(--border-strong)] bg-[var(--background)] p-2.5 text-xs text-[var(--status-error)]"
              >
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Overwrite Confirmation Dialog */}
      <Dialog
        open={pendingOverwrite !== null}
        onOpenChange={(open) => {
          if (!open) setPendingOverwrite(null);
        }}
      >
        <DialogContent closeLabel={t("aiContext.overwrite.cancel")}>
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-warn)]" />
            <div>
              <DialogTitle>{t("aiContext.overwrite.title")}</DialogTitle>
              <DialogDescription>
                {t("aiContext.overwrite.description")}
              </DialogDescription>
            </div>
          </div>

          {pendingOverwrite && (
            <p className="mt-3 break-all rounded-[4px] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--muted-foreground)]">
              {pendingOverwrite.targetPath}
            </p>
          )}

          <div className="mt-4 flex justify-end gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setPendingOverwrite(null)}
            >
              {t("aiContext.overwrite.cancel")}
            </Button>
            <Button size="sm" onClick={() => void handleConfirmOverwrite()}>
              {t("aiContext.overwrite.confirm")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
