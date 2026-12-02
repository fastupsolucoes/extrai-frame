import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Download,
  FileText,
  FolderOutput,
  ShieldCheck,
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
  ConventionalExportKind,
  ConventionalExportRequest,
  ConventionalExportResult,
  OutputImageFormat,
  PdfLayoutMode,
  ResolutionPreset,
} from "@/engine";
import {
  estimateConventionalBytes,
  previewCustomFrameNames,
} from "@/features/exports/naming";
import { formatFileSize } from "@/lib/format";
import { cn } from "@/lib/utils";
import { usePreferences } from "@/stores/preferences-context";
import { useSession } from "@/stores/session-context";

interface ExportsWorkspaceProps {
  onGoToVideos: () => void;
  onGoToExtract: () => void;
  onGoToAiContext: () => void;
  onGoToMosaics: () => void;
}

const RESOLUTION_OPTIONS: ResolutionPreset[] = [
  "original",
  "p1080",
  "p720",
  "p480",
];
const FORMAT_OPTIONS: OutputImageFormat[] = ["png", "jpg", "webp"];
const NAMING_TOKENS = [
  "{prefix}",
  "{video}",
  "{index}",
  "{timestamp}",
  "{source}",
] as const;

function defaultTitleFromFileName(fileName: string): string {
  return fileName.replace(/\.[^/.]+$/, "").replace(/[_-]+/g, " ").trim();
}

export function ExportsWorkspace({
  onGoToVideos,
  onGoToExtract,
  onGoToAiContext,
  onGoToMosaics,
}: ExportsWorkspaceProps) {
  const { t } = useTranslation();
  const { preferences } = usePreferences();
  const {
    activeVideo,
    activeVideoFrames,
    pickExportDirectory,
    pickSaveFile,
    exportConventional,
  } = useSession();

  const [kind, setKind] = useState<ConventionalExportKind>("imagesFolder");
  const [onlyImportant, setOnlyImportant] = useState<boolean>(false);
  const [title, setTitle] = useState<string>("");
  const [prefix, setPrefix] = useState<string>("frame");
  const [namingPattern, setNamingPattern] = useState<string>(
    "{prefix}_{index}_{timestamp}"
  );
  const [resolution, setResolution] = useState<ResolutionPreset>("original");
  const [outputFormat, setOutputFormat] = useState<OutputImageFormat>("png");
  const [quality, setQuality] = useState<number>(90);
  const [pdfLayout, setPdfLayout] = useState<PdfLayoutMode>("twoPerPagePortrait");

  const [exporting, setExporting] = useState<boolean>(false);
  const [lastResult, setLastResult] = useState<ConventionalExportResult | null>(
    null
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingOverwrite, setPendingOverwrite] = useState<{
    request: ConventionalExportRequest;
    targetPath: string;
  } | null>(null);

  const activeVideoId = activeVideo?.id ?? null;
  const activeVideoFileName = activeVideo?.metadata.fileName ?? "";
  useEffect(() => {
    if (activeVideoId) {
      setTitle(defaultTitleFromFileName(activeVideoFileName));
      setLastResult(null);
      setErrorMessage(null);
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

  const sampleNames = useMemo(() => {
    if (!activeVideo) return [];
    return previewCustomFrameNames(
      selectedFrames.slice(0, 6),
      activeVideo.metadata.fileName,
      namingPattern,
      prefix,
      outputFormat
    );
  }, [activeVideo, selectedFrames, namingPattern, prefix, outputFormat]);

  const estimatedBytes = useMemo(
    () =>
      estimateConventionalBytes(
        selectedFrames,
        resolution,
        outputFormat,
        quality,
        kind === "pdfDocument"
      ),
    [selectedFrames, resolution, outputFormat, quality, kind]
  );

  const pdfPageCount = useMemo(() => {
    if (selectedFrames.length === 0) return 0;
    const perPage = pdfLayout === "onePerPageLandscape" ? 1 : 2;
    return Math.ceil(selectedFrames.length / perPage);
  }, [selectedFrames.length, pdfLayout]);

  const appendToken = (token: string) => {
    setNamingPattern((prev) => {
      const trimmed = prev.trim();
      return trimmed ? `${trimmed}_${token}` : token;
    });
  };

  const buildRequest = (
    destinationPath: string,
    overwrite: boolean
  ): ConventionalExportRequest | null => {
    if (!activeVideo) return null;
    return {
      kind,
      destinationPath,
      overwrite,
      language: preferences.exportLanguage,
      title: title.trim(),
      namingPattern: namingPattern.trim(),
      prefix: prefix.trim(),
      resolution,
      outputFormat,
      quality,
      pdfLayout,
      video: {
        fileName: activeVideo.metadata.fileName,
        extension: activeVideo.metadata.extension,
        fileSizeBytes: activeVideo.metadata.fileSizeBytes,
        durationSeconds: activeVideo.metadata.durationSeconds,
        width: activeVideo.metadata.width,
        height: activeVideo.metadata.height,
        fps: activeVideo.metadata.fps,
        codec: activeVideo.metadata.codec,
        formatName: activeVideo.metadata.formatName,
      },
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
    };
  };

  const executeExport = async (request: ConventionalExportRequest) => {
    setExporting(true);
    setErrorMessage(null);
    setLastResult(null);
    try {
      const res = await exportConventional(request);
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
        setErrorMessage(t("exports.feedback.desktopRequiredError"));
      } else if (raw.includes("NO_FRAMES_SELECTED")) {
        setErrorMessage(t("exports.feedback.noFramesError"));
      } else {
        setErrorMessage(t("exports.feedback.exportError"));
      }
    } finally {
      setExporting(false);
    }
  };

  const handleStartExport = async () => {
    if (!activeVideo) return;
    if (selectedFrames.length === 0) {
      setErrorMessage(t("exports.feedback.noFramesError"));
      return;
    }

    setErrorMessage(null);
    try {
      let destinationPath: string | null = null;
      if (kind === "imagesFolder") {
        destinationPath = await pickExportDirectory(
          t("exports.dialogs.pickFolderTitle")
        );
      } else if (kind === "imagesZip") {
        destinationPath = await pickSaveFile({
          title: t("exports.dialogs.saveZipTitle"),
          defaultPath: "frames-exportados.zip",
          filterName: t("aiContext.dialogs.zipFilter"),
          extensions: ["zip"],
        });
      } else {
        destinationPath = await pickSaveFile({
          title: t("exports.dialogs.savePdfTitle"),
          defaultPath: "frames-extraiframe.pdf",
          filterName: t("exports.dialogs.pdfFilter"),
          extensions: ["pdf"],
        });
      }

      if (!destinationPath) return;
      const req = buildRequest(destinationPath, false);
      if (!req) return;
      await executeExport(req);
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.includes("DESKTOP_RUNTIME_REQUIRED")) {
        setErrorMessage(t("exports.feedback.desktopRequiredError"));
      } else {
        setErrorMessage(t("exports.feedback.exportError"));
      }
    }
  };

  const handleConfirmOverwrite = async () => {
    if (!pendingOverwrite) return;
    const req: ConventionalExportRequest = {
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
            {t("exports.title")}
          </h1>
          <p className="text-xs text-[var(--muted-foreground)]">
            {t("exports.subtitle")}
          </p>
        </div>
        <div className="flex flex-1 items-center justify-center p-8">
          <div className="max-w-md rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
            <Download className="mx-auto mb-2.5 h-5 w-5 text-[var(--muted-foreground)]" />
            <h2 className="text-sm font-semibold">
              {t("aiContext.emptyNoVideoTitle")}
            </h2>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              {t("exports.emptyNoVideoBody")}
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
            {t("exports.title")}
          </h1>
          <p className="text-xs text-[var(--muted-foreground)]">
            {t("exports.subtitle")}
          </p>
        </div>
        <div className="flex flex-1 items-center justify-center p-8">
          <div className="max-w-md rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
            <Download className="mx-auto mb-2.5 h-5 w-5 text-[var(--muted-foreground)]" />
            <h2 className="text-sm font-semibold">
              {t("exports.emptyNoFramesTitle")}
            </h2>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              {t("exports.emptyNoFramesBody")}
            </p>
            <div className="mt-4 flex justify-center">
              <Button size="sm" onClick={onGoToExtract}>
                {t("aiContext.goToExtract")}
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isPdf = kind === "pdfDocument";

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-3">
        <div>
          <h1 className="text-sm font-semibold tracking-tight">
            {t("exports.title")}
          </h1>
          <p className="text-xs text-[var(--muted-foreground)]">
            {t("exports.subtitle")}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={onGoToAiContext}>
            {t("nav.aiContext")}
          </Button>
          <Button size="sm" variant="outline" onClick={onGoToMosaics}>
            {t("nav.mosaics")}
          </Button>
        </div>
      </div>

      {/* Main 2-column body */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        {/* Left: Mode, format, resize & naming */}
        <div className="min-w-0 flex-1 space-y-5 p-5 lg:overflow-y-auto">
          {/* Output Kind selector */}
          <section className="space-y-3 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-4">
            <h2 className="text-xs font-semibold text-[var(--foreground)]">
              {t("exports.kindSectionTitle")}
            </h2>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {(
                [
                  ["imagesFolder", FolderOutput],
                  ["imagesZip", Archive],
                  ["pdfDocument", FileText],
                ] as const
              ).map(([modeKey, Icon]) => {
                const active = kind === modeKey;
                return (
                  <button
                    key={modeKey}
                    type="button"
                    onClick={() => setKind(modeKey)}
                    className={cn(
                      "flex flex-col items-start gap-1 rounded-[5px] border p-3 text-left transition-colors",
                      active
                        ? "border-[var(--foreground)] bg-[var(--background)]"
                        : "border-[var(--border)] bg-transparent hover:border-[var(--border-strong)]"
                    )}
                  >
                    <Icon className="h-4 w-4 text-[var(--foreground)]" />
                    <span className="text-xs font-semibold text-[var(--foreground)]">
                      {t(`exports.kinds.${modeKey}.title`)}
                    </span>
                    <span className="text-[11px] text-[var(--muted-foreground)]">
                      {t(`exports.kinds.${modeKey}.desc`)}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Scope, Resolution & Format */}
          <section className="space-y-3 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-[var(--foreground)]">
                {t("exports.paramsSectionTitle")}
              </h2>

              <div
                className="inline-flex rounded-[4px] border border-[var(--border)] bg-[var(--background)] p-0.5"
                role="group"
              >
                <button
                  type="button"
                  onClick={() => setOnlyImportant(false)}
                  className={cn(
                    "rounded-[3px] px-2.5 py-0.5 text-[11px] font-medium transition-colors",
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
                  onClick={() => setOnlyImportant(true)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-[3px] px-2.5 py-0.5 text-[11px] font-medium transition-colors disabled:opacity-40",
                    onlyImportant
                      ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                      : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                  )}
                >
                  <Star className="h-3 w-3" />
                  {t("mosaics.scopeImportant", { count: importantCount })}
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="conv-export-title"
                className="block text-[11px] font-medium text-[var(--muted-foreground)]"
              >
                {t("exports.fields.titleLabel")}
              </label>
              <input
                id="conv-export-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t("exports.fields.titlePlaceholder")}
                className="h-8 w-full rounded-[4px] border border-[var(--border)] bg-[var(--background)] px-2.5 text-xs text-[var(--foreground)] focus:border-[var(--border-strong)] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label
                  htmlFor="conv-export-resolution"
                  className="block text-[11px] font-medium text-[var(--muted-foreground)]"
                >
                  {t("aiContext.exportSettings.resolutionLabel")}
                </label>
                <select
                  id="conv-export-resolution"
                  value={resolution}
                  onChange={(e) =>
                    setResolution(e.target.value as ResolutionPreset)
                  }
                  className="h-8 w-full rounded-[4px] border border-[var(--border)] bg-[var(--background)] px-2 text-xs text-[var(--foreground)] focus:border-[var(--border-strong)] focus:outline-none"
                >
                  {RESOLUTION_OPTIONS.map((res) => (
                    <option key={res} value={res}>
                      {t(`extraction.resolutions.${res}`)}
                    </option>
                  ))}
                </select>
              </div>

              {isPdf ? (
                <div className="space-y-1">
                  <label
                    htmlFor="conv-pdf-layout"
                    className="block text-[11px] font-medium text-[var(--muted-foreground)]"
                  >
                    {t("exports.fields.pdfLayoutLabel")}
                  </label>
                  <select
                    id="conv-pdf-layout"
                    value={pdfLayout}
                    onChange={(e) =>
                      setPdfLayout(e.target.value as PdfLayoutMode)
                    }
                    className="h-8 w-full rounded-[4px] border border-[var(--border)] bg-[var(--background)] px-2 text-xs text-[var(--foreground)] focus:border-[var(--border-strong)] focus:outline-none"
                  >
                    <option value="twoPerPagePortrait">
                      {t("exports.pdfLayouts.twoPerPagePortrait")}
                    </option>
                    <option value="onePerPageLandscape">
                      {t("exports.pdfLayouts.onePerPageLandscape")}
                    </option>
                  </select>
                </div>
              ) : (
                <div className="space-y-1">
                  <label
                    htmlFor="conv-export-format"
                    className="block text-[11px] font-medium text-[var(--muted-foreground)]"
                  >
                    {t("aiContext.exportSettings.formatLabel")}
                  </label>
                  <select
                    id="conv-export-format"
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
              )}
            </div>

            {(isPdf || outputFormat !== "png") && (
              <div className="space-y-1">
                <label
                  htmlFor="conv-export-quality"
                  className="block text-[11px] font-medium text-[var(--muted-foreground)]"
                >
                  {t("aiContext.exportSettings.qualityLabel", {
                    value: quality,
                  })}
                </label>
                <input
                  id="conv-export-quality"
                  type="range"
                  min={40}
                  max={100}
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                  className="w-full accent-[var(--primary)]"
                />
              </div>
            )}
          </section>

          {/* Custom naming section (for Folder & ZIP) */}
          {!isPdf && (
            <section className="space-y-3 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-4">
              <h2 className="text-xs font-semibold text-[var(--foreground)]">
                {t("exports.namingSectionTitle")}
              </h2>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <label
                    htmlFor="conv-prefix"
                    className="block text-[11px] font-medium text-[var(--muted-foreground)]"
                  >
                    {t("exports.fields.prefixLabel")}
                  </label>
                  <input
                    id="conv-prefix"
                    type="text"
                    value={prefix}
                    onChange={(e) => setPrefix(e.target.value)}
                    className="h-8 w-full rounded-[4px] border border-[var(--border)] bg-[var(--background)] px-2.5 font-mono text-xs text-[var(--foreground)] focus:border-[var(--border-strong)] focus:outline-none"
                  />
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <label
                    htmlFor="conv-pattern"
                    className="block text-[11px] font-medium text-[var(--muted-foreground)]"
                  >
                    {t("exports.fields.patternLabel")}
                  </label>
                  <input
                    id="conv-pattern"
                    type="text"
                    value={namingPattern}
                    onChange={(e) => setNamingPattern(e.target.value)}
                    className="h-8 w-full rounded-[4px] border border-[var(--border)] bg-[var(--background)] px-2.5 font-mono text-xs text-[var(--foreground)] focus:border-[var(--border-strong)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-[var(--muted-foreground)]">
                  {t("exports.tokensHint")}
                </span>
                {NAMING_TOKENS.map((tok) => (
                  <button
                    key={tok}
                    type="button"
                    onClick={() => appendToken(tok)}
                    className="rounded-[3px] border border-[var(--border)] bg-[var(--background)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--foreground)] hover:border-[var(--border-strong)]"
                  >
                    {tok}
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Right: Output preview & action */}
        <aside className="flex w-full shrink-0 flex-col border-t border-[var(--border)] bg-[var(--surface)] lg:w-[390px] lg:border-t-0 lg:border-l lg:overflow-y-auto">
          <div className="space-y-3 border-b border-[var(--border)] p-4">
            <h2 className="text-xs font-semibold text-[var(--foreground)]">
              {t("exports.summaryTitle")}
            </h2>

            <div className="space-y-1.5 rounded-[5px] border border-[var(--border)] bg-[var(--background)] p-3 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--muted-foreground)]">
                  {t("exports.summaryFrames")}
                </span>
                <span className="font-mono font-semibold">
                  {selectedFrames.length}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--muted-foreground)]">
                  {t("aiContext.exportSettings.resolutionLabel")}
                </span>
                <span className="font-mono">
                  {t(`extraction.resolutions.${resolution}`)}
                </span>
              </div>
              {isPdf ? (
                <div className="flex justify-between">
                  <span className="text-[var(--muted-foreground)]">
                    {t("exports.summaryPdfPages")}
                  </span>
                  <span className="font-mono">{pdfPageCount}</span>
                </div>
              ) : (
                <div className="flex justify-between">
                  <span className="text-[var(--muted-foreground)]">
                    {t("aiContext.exportSettings.formatLabel")}
                  </span>
                  <span className="font-mono uppercase">{outputFormat}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-[var(--border)] pt-1.5">
                <span className="text-[var(--muted-foreground)]">
                  {t("mosaics.estimatedOutput")}
                </span>
                <span className="font-mono font-semibold">
                  ~{formatFileSize(estimatedBytes)}
                </span>
              </div>
            </div>

            <div className="flex items-start gap-1.5 text-[11px] text-[var(--muted-foreground)]">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{t("aiContext.exportSettings.privacyNote")}</span>
            </div>

            <Button
              size="sm"
              className="w-full"
              disabled={exporting || selectedFrames.length === 0}
              onClick={() => void handleStartExport()}
            >
              <Download className="mr-1.5 h-3.5 w-3.5" />
              {exporting
                ? t("exports.actions.exporting")
                : t(`exports.actions.${kind}`)}
            </Button>

            {lastResult && (
              <div
                role="status"
                className="rounded-[5px] border border-[var(--border-strong)] bg-[var(--background)] p-2.5 text-xs"
              >
                <div className="flex items-center gap-1.5 font-medium text-[var(--foreground)]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--status-ok)]" />
                  {t("exports.feedback.successTitle")}
                </div>
                <p className="mt-1 text-[11px] text-[var(--muted-foreground)]">
                  {t("aiContext.feedback.successDetails", {
                    frames: lastResult.exportedFrames,
                    files: lastResult.filesWritten.length,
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

          {/* Generated filenames / PDF pages preview */}
          <div className="flex-1 space-y-2 p-4">
            <h2 className="text-xs font-semibold text-[var(--foreground)]">
              {isPdf
                ? t("exports.pdfPreviewTitle")
                : t("exports.filesPreviewTitle")}
            </h2>

            {isPdf ? (
              <div className="space-y-1.5 rounded-[5px] border border-[var(--border)] bg-[var(--background)] p-3 text-xs text-[var(--muted-foreground)]">
                <p>
                  {t("exports.pdfPreviewSummary", {
                    pages: pdfPageCount,
                    frames: selectedFrames.length,
                  })}
                </p>
                <p className="text-[11px]">{t("exports.pdfPreviewIncludes")}</p>
              </div>
            ) : (
              <ul
                data-testid="export-filenames-preview"
                className="space-y-1 rounded-[5px] border border-[var(--border)] bg-[var(--background)] p-3 font-mono text-[11px] text-[var(--foreground)]"
              >
                {sampleNames.map((name) => (
                  <li key={name} className="truncate">
                    {name}
                  </li>
                ))}
                {selectedFrames.length > sampleNames.length && (
                  <li className="text-[var(--muted-foreground)]">
                    {t("exports.moreFilesCount", {
                      count: selectedFrames.length - sampleNames.length,
                    })}
                  </li>
                )}
              </ul>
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
