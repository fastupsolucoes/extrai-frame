import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Archive,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Copy,
  FileJson,
  FileText,
  FolderCode,
  FolderOutput,
  RotateCcw,
  ShieldCheck,
  Sparkles,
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
  ContextExportKind,
  ContextExportRequest,
  ContextExportResult,
  OutputImageFormat,
  ResolutionPreset,
} from "@/engine";
import type { SupportedLanguage } from "@/i18n";
import { formatFileSize, formatTimestamp } from "@/lib/format";
import { cn } from "@/lib/utils";
import { usePreferences } from "@/stores/preferences-context";
import { useSession, type SessionFrame } from "@/stores/session-context";
import {
  buildContextMarkdownPreview,
  buildInstructionsTextPreview,
  buildManifestJsonPreview,
  estimateContextPackageBytes,
} from "@/features/ai-context/preview";
import {
  CONTEXT_TEMPLATE_IDS,
  getContextTemplate,
  type ContextTemplateId,
} from "@/features/ai-context/templates";

interface AiContextWorkspaceProps {
  onGoToVideos: () => void;
  onGoToExtract: () => void;
  onGoToGallery: () => void;
}

type PreviewTab = "markdown" | "instructions" | "manifest";

const RESOLUTION_OPTIONS: ResolutionPreset[] = [
  "original",
  "p1080",
  "p720",
  "p480",
];
const FORMAT_OPTIONS: OutputImageFormat[] = ["png", "jpg", "webp"];

function defaultTitleFromFileName(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^/.]+$/, "");
  return withoutExt.replace(/[_-]+/g, " ").trim();
}

function buildDefaultFileStem(title: string): string {
  const normalized = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 44);
  if (!normalized) return "contexto-ia";
  if (normalized.startsWith("contexto-") || normalized.startsWith("context-")) {
    return normalized;
  }
  return `contexto-${normalized}`;
}

export function AiContextWorkspace({
  onGoToVideos,
  onGoToExtract,
  onGoToGallery,
}: AiContextWorkspaceProps) {
  const { t } = useTranslation();
  const { preferences, setExportLanguage } = usePreferences();
  const {
    activeVideo,
    activeVideoFrames,
    toggleFrameImportant,
    updateFrameAnnotation,
    pickExportDirectory,
    pickSaveFile,
    exportAiContext,
    toAssetUrl,
  } = useSession();

  const exportLanguage: SupportedLanguage = preferences.exportLanguage;

  const [templateId, setTemplateId] = useState<ContextTemplateId>("uiAnalysis");
  const initialTemplate = getContextTemplate("uiAnalysis", exportLanguage);
  const [title, setTitle] = useState<string>("");
  const [objective, setObjective] = useState<string>(initialTemplate.objective);
  const [generalDescription, setGeneralDescription] = useState<string>("");
  const [instructions, setInstructions] = useState<string>(
    initialTemplate.instructions
  );
  const [additionalInfo, setAdditionalInfo] = useState<string>("");

  // Frame ordering & inclusion overrides relative to activeVideoFrames
  const [orderedIds, setOrderedIds] = useState<string[]>([]);
  const [excludedIds, setExcludedIds] = useState<Set<string>>(() => new Set());

  // Package configuration
  const [resolution, setResolution] = useState<ResolutionPreset>("p1080");
  const [outputFormat, setOutputFormat] = useState<OutputImageFormat>("png");
  const [quality, setQuality] = useState<number>(90);
  const [maxImagesInput, setMaxImagesInput] = useState<string>("");
  const [includeMosaic, setIncludeMosaic] = useState<boolean>(true);

  // Preview & export state
  const [previewTab, setPreviewTab] = useState<PreviewTab>("markdown");
  const [exporting, setExporting] = useState<boolean>(false);
  const [lastResult, setLastResult] = useState<ContextExportResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [pendingOverwrite, setPendingOverwrite] = useState<{
    request: ContextExportRequest;
    targetPath: string;
  } | null>(null);

  // Sync default title when active video changes
  const activeVideoId = activeVideo?.id ?? null;
  const activeVideoFileName = activeVideo?.metadata.fileName ?? "";
  useEffect(() => {
    if (activeVideoId) {
      setTitle(defaultTitleFromFileName(activeVideoFileName));
      setLastResult(null);
      setErrorMessage(null);
    }
  }, [activeVideoId, activeVideoFileName]);

  // Keep orderedIds synchronized with activeVideoFrames (preserving custom user order)
  useEffect(() => {
    const activeIds = activeVideoFrames.map((f) => f.id);
    const activeSet = new Set(activeIds);
    setOrderedIds((prev) => {
      const kept = prev.filter((id) => activeSet.has(id));
      const keptSet = new Set(kept);
      const added = activeIds.filter((id) => !keptSet.has(id));
      const next = [...kept, ...added];
      if (
        next.length === prev.length &&
        next.every((id, index) => id === prev[index])
      ) {
        return prev;
      }
      return next;
    });
    setExcludedIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (activeSet.has(id)) {
          next.add(id);
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [activeVideoFrames]);

  const orderedFrames = useMemo<SessionFrame[]>(() => {
    const map = new Map(activeVideoFrames.map((f) => [f.id, f]));
    const result: SessionFrame[] = [];
    for (const id of orderedIds) {
      const frame = map.get(id);
      if (frame) result.push(frame);
    }
    for (const frame of activeVideoFrames) {
      if (!orderedIds.includes(frame.id)) {
        result.push(frame);
      }
    }
    return result;
  }, [activeVideoFrames, orderedIds]);

  const maxImagesLimit = useMemo<number | null>(() => {
    const trimmed = maxImagesInput.trim();
    if (!trimmed) return null;
    const parsed = Number.parseInt(trimmed, 10);
    if (!Number.isFinite(parsed) || parsed <= 0) return null;
    return parsed;
  }, [maxImagesInput]);

  const checkedFrames = useMemo(
    () => orderedFrames.filter((f) => !excludedIds.has(f.id)),
    [orderedFrames, excludedIds]
  );

  const selectedFrames = useMemo(
    () =>
      maxImagesLimit ? checkedFrames.slice(0, maxImagesLimit) : checkedFrames,
    [checkedFrames, maxImagesLimit]
  );

  const selectedIdSet = useMemo(
    () => new Set(selectedFrames.map((f) => f.id)),
    [selectedFrames]
  );

  const importantCount = useMemo(
    () => orderedFrames.filter((f) => f.important).length,
    [orderedFrames]
  );

  const handleSelectTemplate = (nextId: ContextTemplateId) => {
    setTemplateId(nextId);
    if (nextId !== "custom") {
      const tpl = getContextTemplate(nextId, exportLanguage);
      setObjective(tpl.objective);
      setInstructions(tpl.instructions);
    }
  };

  const handleChangeExportLanguage = (nextLang: SupportedLanguage) => {
    if (nextLang === exportLanguage) return;
    if (templateId !== "custom") {
      const prevTpl = getContextTemplate(templateId, exportLanguage);
      const nextTpl = getContextTemplate(templateId, nextLang);
      if (objective.trim() === prevTpl.objective.trim()) {
        setObjective(nextTpl.objective);
      }
      if (instructions.trim() === prevTpl.instructions.trim()) {
        setInstructions(nextTpl.instructions);
      }
    }
    setExportLanguage(nextLang);
  };

  const handleToggleInclude = (frameId: string) => {
    setExcludedIds((prev) => {
      const next = new Set(prev);
      if (next.has(frameId)) {
        next.delete(frameId);
      } else {
        next.add(frameId);
      }
      return next;
    });
  };

  const handleIncludeAll = () => {
    setExcludedIds(new Set());
  };

  const handleOnlyImportant = () => {
    const next = new Set<string>();
    for (const frame of orderedFrames) {
      if (!frame.important) {
        next.add(frame.id);
      }
    }
    setExcludedIds(next);
  };

  const handleResetOrder = () => {
    const chronological = [...activeVideoFrames]
      .sort(
        (a, b) =>
          a.timestampSeconds - b.timestampSeconds ||
          a.sequenceNumber - b.sequenceNumber
      )
      .map((f) => f.id);
    setOrderedIds(chronological);
  };

  const handleMoveFrame = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= orderedFrames.length) return;
    const ids = orderedFrames.map((f) => f.id);
    const [moved] = ids.splice(index, 1);
    if (!moved) return;
    ids.splice(targetIndex, 0, moved);
    setOrderedIds(ids);
  };

  const previewInput = useMemo(() => {
    if (!activeVideo) return null;
    return {
      language: exportLanguage,
      templateId,
      title,
      objective,
      generalDescription,
      instructions,
      additionalInfo,
      video: activeVideo.metadata,
      frames: selectedFrames,
      resolution,
      outputFormat,
      quality,
    };
  }, [
    activeVideo,
    exportLanguage,
    templateId,
    title,
    objective,
    generalDescription,
    instructions,
    additionalInfo,
    selectedFrames,
    resolution,
    outputFormat,
    quality,
  ]);

  const markdownPreview = useMemo(
    () => (previewInput ? buildContextMarkdownPreview(previewInput) : ""),
    [previewInput]
  );

  const instructionsPreview = useMemo(
    () => (previewInput ? buildInstructionsTextPreview(previewInput) : ""),
    [previewInput]
  );

  const manifestPreview = useMemo(
    () => (previewInput ? buildManifestJsonPreview(previewInput) : ""),
    [previewInput]
  );

  const estimatedBytes = useMemo(
    () =>
      estimateContextPackageBytes(
        selectedFrames,
        resolution,
        outputFormat,
        quality
      ),
    [selectedFrames, resolution, outputFormat, quality]
  );

  const activePreviewText =
    previewTab === "markdown"
      ? markdownPreview
      : previewTab === "instructions"
        ? instructionsPreview
        : manifestPreview;

  const buildRequest = (
    kind: ContextExportKind,
    destinationPath: string,
    overwrite: boolean
  ): ContextExportRequest | null => {
    if (!activeVideo) return null;
    return {
      kind,
      destinationPath,
      overwrite,
      language: exportLanguage,
      templateId,
      title: title.trim(),
      objective: objective.trim(),
      generalDescription: generalDescription.trim(),
      instructions: instructions.trim(),
      additionalInfo: additionalInfo.trim(),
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
      resolution,
      outputFormat,
      quality,
      includeMosaic,
    };
  };

  const executeExport = async (request: ContextExportRequest) => {
    setExporting(true);
    setErrorMessage(null);
    setLastResult(null);
    try {
      const result = await exportAiContext(request);
      setLastResult(result);
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.includes("TARGET_ALREADY_EXISTS:")) {
        const idx = raw.indexOf("TARGET_ALREADY_EXISTS:");
        const targetPath = raw.slice(idx + "TARGET_ALREADY_EXISTS:".length).trim();
        setPendingOverwrite({ request, targetPath });
      } else if (raw.includes("DESKTOP_RUNTIME_REQUIRED")) {
        setErrorMessage(t("aiContext.feedback.desktopRequiredError"));
      } else if (raw.includes("NO_FRAMES_SELECTED")) {
        setErrorMessage(t("aiContext.feedback.noFramesError"));
      } else {
        setErrorMessage(t("aiContext.feedback.exportError"));
      }
    } finally {
      setExporting(false);
    }
  };

  const handleStartExport = async (
    kind: ContextExportKind,
    mode: "folder" | "projectFolder" | "zip" | "markdown" | "json"
  ) => {
    if (!activeVideo) return;
    if (selectedFrames.length === 0) {
      setErrorMessage(t("aiContext.feedback.noFramesError"));
      return;
    }

    setErrorMessage(null);
    const stem = buildDefaultFileStem(title || activeVideo.metadata.fileName);

    try {
      let destinationPath: string | null = null;
      if (mode === "folder") {
        destinationPath = await pickExportDirectory(
          t("aiContext.dialogs.pickFolderTitle")
        );
      } else if (mode === "projectFolder") {
        destinationPath = await pickExportDirectory(
          t("aiContext.dialogs.pickProjectFolderTitle")
        );
      } else if (mode === "zip") {
        destinationPath = await pickSaveFile({
          title: t("aiContext.dialogs.saveZipTitle"),
          defaultPath: `${stem}.zip`,
          filterName: t("aiContext.dialogs.zipFilter"),
          extensions: ["zip"],
        });
      } else if (mode === "markdown") {
        destinationPath = await pickSaveFile({
          title: t("aiContext.dialogs.saveMarkdownTitle"),
          defaultPath: "contexto.md",
          filterName: t("aiContext.dialogs.markdownFilter"),
          extensions: ["md"],
        });
      } else {
        destinationPath = await pickSaveFile({
          title: t("aiContext.dialogs.saveJsonTitle"),
          defaultPath: "manifesto.json",
          filterName: t("aiContext.dialogs.jsonFilter"),
          extensions: ["json"],
        });
      }

      if (!destinationPath) return;

      const request = buildRequest(kind, destinationPath, false);
      if (!request) return;
      await executeExport(request);
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.includes("DESKTOP_RUNTIME_REQUIRED")) {
        setErrorMessage(t("aiContext.feedback.desktopRequiredError"));
      } else {
        setErrorMessage(t("aiContext.feedback.exportError"));
      }
    }
  };

  const handleConfirmOverwrite = async () => {
    if (!pendingOverwrite) return;
    const req: ContextExportRequest = {
      ...pendingOverwrite.request,
      overwrite: true,
    };
    setPendingOverwrite(null);
    await executeExport(req);
  };

  const handleCopyInstructions = async () => {
    setErrorMessage(null);
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(instructionsPreview);
      } else {
        const ta = document.createElement("textarea");
        ta.value = instructionsPreview;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorMessage(t("aiContext.feedback.copyError"));
    }
  };

  if (!activeVideo) {
    return (
      <div className="flex h-full flex-col">
        <div className="border-b border-[var(--border)] px-5 py-3">
          <h1 className="text-sm font-semibold tracking-tight">
            {t("aiContext.title")}
          </h1>
          <p className="text-xs text-[var(--muted-foreground)]">
            {t("aiContext.subtitle")}
          </p>
        </div>

        <div className="flex flex-1 items-center justify-center p-8">
          <div className="max-w-md rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
            <Sparkles className="mx-auto mb-2.5 h-5 w-5 text-[var(--muted-foreground)]" />
            <h2 className="text-sm font-semibold">
              {t("aiContext.emptyNoVideoTitle")}
            </h2>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              {t("aiContext.emptyNoVideoBody")}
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
            {t("aiContext.title")}
          </h1>
          <p className="text-xs text-[var(--muted-foreground)]">
            {t("aiContext.subtitle")}
          </p>
        </div>

        <div className="flex flex-1 items-center justify-center p-8">
          <div className="max-w-md rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
            <Sparkles className="mx-auto mb-2.5 h-5 w-5 text-[var(--muted-foreground)]" />
            <h2 className="text-sm font-semibold">
              {t("aiContext.emptyNoFramesTitle")}
            </h2>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              {t("aiContext.emptyNoFramesBody")}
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

  const isCapped =
    maxImagesLimit !== null && checkedFrames.length > maxImagesLimit;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-3">
        <div>
          <h1 className="text-sm font-semibold tracking-tight">
            {t("aiContext.title")}
          </h1>
          <p className="text-xs text-[var(--muted-foreground)]">
            {t("aiContext.subtitle")}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium text-[var(--muted-foreground)]">
              {t("aiContext.exportLanguageLabel")}:
            </span>
            <div
              className="inline-flex rounded-[4px] border border-[var(--border)] bg-[var(--surface)] p-0.5"
              role="group"
              aria-label={t("aiContext.exportLanguageLabel")}
            >
              {(["pt-BR", "en-US"] as const).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => handleChangeExportLanguage(lang)}
                  className={cn(
                    "rounded-[3px] px-2 py-0.5 text-[11px] font-medium transition-colors",
                    exportLanguage === lang
                      ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                      : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                  )}
                >
                  {lang}
                </button>
              ))}
            </div>
          </div>

          <Button size="sm" variant="outline" onClick={onGoToGallery}>
            {t("aiContext.goToGallery")}
          </Button>
        </div>
      </div>

      {/* Main 2-column body */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        {/* Left column: Template, text fields & ordered frames */}
        <div className="min-w-0 flex-1 space-y-5 p-5 lg:overflow-y-auto">
          {/* Template & Metadata */}
          <section className="space-y-3 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="space-y-1">
                <label
                  htmlFor="ai-context-template"
                  className="block text-[11px] font-medium text-[var(--foreground)]"
                >
                  {t("aiContext.templateLabel")}
                </label>
                <select
                  id="ai-context-template"
                  value={templateId}
                  onChange={(e) =>
                    handleSelectTemplate(e.target.value as ContextTemplateId)
                  }
                  className="h-8 w-full rounded-[4px] border border-[var(--border)] bg-[var(--background)] px-2 text-xs text-[var(--foreground)] focus:border-[var(--border-strong)] focus:outline-none"
                >
                  {CONTEXT_TEMPLATE_IDS.map((id) => (
                    <option key={id} value={id}>
                      {t(`aiContext.templates.${id}`)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="ai-context-title"
                  className="block text-[11px] font-medium text-[var(--foreground)]"
                >
                  {t("aiContext.fields.titleLabel")}
                </label>
                <input
                  id="ai-context-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t("aiContext.fields.titlePlaceholder")}
                  className="h-8 w-full rounded-[4px] border border-[var(--border)] bg-[var(--background)] px-2.5 text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:border-[var(--border-strong)] focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="ai-context-objective"
                className="block text-[11px] font-medium text-[var(--foreground)]"
              >
                {t("aiContext.fields.objectiveLabel")}
              </label>
              <textarea
                id="ai-context-objective"
                rows={2}
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                placeholder={t("aiContext.fields.objectivePlaceholder")}
                className="w-full resize-y rounded-[4px] border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:border-[var(--border-strong)] focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="ai-context-description"
                className="block text-[11px] font-medium text-[var(--foreground)]"
              >
                {t("aiContext.fields.generalDescriptionLabel")}
              </label>
              <textarea
                id="ai-context-description"
                rows={2}
                value={generalDescription}
                onChange={(e) => setGeneralDescription(e.target.value)}
                placeholder={t("aiContext.fields.generalDescriptionPlaceholder")}
                className="w-full resize-y rounded-[4px] border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:border-[var(--border-strong)] focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="ai-context-instructions"
                className="block text-[11px] font-medium text-[var(--foreground)]"
              >
                {t("aiContext.fields.instructionsLabel")}
              </label>
              <textarea
                id="ai-context-instructions"
                rows={4}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder={t("aiContext.fields.instructionsPlaceholder")}
                className="w-full resize-y rounded-[4px] border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:border-[var(--border-strong)] focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="ai-context-additional"
                className="block text-[11px] font-medium text-[var(--foreground)]"
              >
                {t("aiContext.fields.additionalInfoLabel")}
              </label>
              <textarea
                id="ai-context-additional"
                rows={2}
                value={additionalInfo}
                onChange={(e) => setAdditionalInfo(e.target.value)}
                placeholder={t("aiContext.fields.additionalInfoPlaceholder")}
                className="w-full resize-y rounded-[4px] border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:border-[var(--border-strong)] focus:outline-none"
              />
            </div>
          </section>

          {/* Frame inclusion, ordering and per-frame annotations */}
          <section className="space-y-3 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-semibold text-[var(--foreground)]">
                  {t("aiContext.framesSection.title")}
                </h2>
                <p className="text-[11px] text-[var(--muted-foreground)]">
                  {t("aiContext.framesSection.countSummary", {
                    selected: selectedFrames.length,
                    total: orderedFrames.length,
                  })}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleIncludeAll}
                  className="h-7 px-2 text-[11px]"
                >
                  {t("aiContext.framesSection.selectAll")}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={importantCount === 0}
                  onClick={handleOnlyImportant}
                  className="h-7 px-2 text-[11px]"
                >
                  <Star className="mr-1 h-3 w-3" />
                  {t("aiContext.framesSection.onlyImportant")} ({importantCount})
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleResetOrder}
                  className="h-7 px-2 text-[11px]"
                >
                  <RotateCcw className="mr-1 h-3 w-3" />
                  {t("aiContext.framesSection.resetOrder")}
                </Button>
              </div>
            </div>

            {isCapped && (
              <div className="rounded-[4px] border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-[11px] text-[var(--muted-foreground)]">
                {t("aiContext.framesSection.cappedNotice", {
                  max: maxImagesLimit,
                })}
              </div>
            )}

            <div className="space-y-2">
              {orderedFrames.map((frame, index) => {
                const isChecked = !excludedIds.has(frame.id);
                const isExported = selectedIdSet.has(frame.id);

                return (
                  <div
                    key={frame.id}
                    className={cn(
                      "flex items-start gap-2.5 rounded-[5px] border border-[var(--border)] bg-[var(--background)] p-2 transition-opacity",
                      !isExported && "opacity-55"
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => handleToggleInclude(frame.id)}
                      aria-label={t("aiContext.framesSection.includeFrame")}
                      className="mt-1 h-3.5 w-3.5 shrink-0 accent-[var(--primary)]"
                    />

                    <div className="relative h-12 w-20 shrink-0 overflow-hidden rounded-[3px] border border-[var(--border)] bg-black">
                      <img
                        src={toAssetUrl(frame.thumbnailPath)}
                        alt={`Frame ${index + 1}`}
                        loading="lazy"
                        className="h-full w-full object-contain"
                      />
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="font-mono font-semibold text-[var(--foreground)]">
                          #{String(index + 1).padStart(2, "0")}
                        </span>
                        <span className="font-mono text-[var(--muted-foreground)]">
                          {formatTimestamp(frame.timestampSeconds)}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleFrameImportant(frame.id)}
                          aria-label={t("aiContext.framesSection.importantBadge")}
                          className={cn(
                            "inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] transition-colors",
                            frame.important
                              ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                              : "border border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                          )}
                        >
                          <Star
                            className="h-2.5 w-2.5"
                            fill={frame.important ? "currentColor" : "none"}
                          />
                          {t("aiContext.framesSection.importantBadge")}
                        </button>
                      </div>

                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        <input
                          type="text"
                          value={frame.description}
                          onChange={(e) =>
                            updateFrameAnnotation(frame.id, {
                              description: e.target.value,
                            })
                          }
                          placeholder={t(
                            "aiContext.framesSection.descriptionPlaceholder"
                          )}
                          className="h-7 w-full rounded-[3px] border border-[var(--border)] bg-[var(--surface)] px-2 text-[11px] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:border-[var(--border-strong)] focus:outline-none"
                        />
                        <input
                          type="text"
                          value={frame.notes}
                          onChange={(e) =>
                            updateFrameAnnotation(frame.id, {
                              notes: e.target.value,
                            })
                          }
                          placeholder={t(
                            "aiContext.framesSection.notesPlaceholder"
                          )}
                          className="h-7 w-full rounded-[3px] border border-[var(--border)] bg-[var(--surface)] px-2 text-[11px] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:border-[var(--border-strong)] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        disabled={index === 0}
                        onClick={() => handleMoveFrame(index, -1)}
                        aria-label={t("aiContext.framesSection.moveUp")}
                        className="h-6 w-6"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        disabled={index === orderedFrames.length - 1}
                        onClick={() => handleMoveFrame(index, 1)}
                        aria-label={t("aiContext.framesSection.moveDown")}
                        className="h-6 w-6"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right column: Export settings, actions & live preview */}
        <aside className="flex w-full shrink-0 flex-col border-t border-[var(--border)] bg-[var(--surface)] lg:w-[440px] lg:border-t-0 lg:border-l xl:w-[490px] lg:overflow-y-auto">
          {/* Package configuration */}
          <div className="space-y-3 border-b border-[var(--border)] p-4">
            <h2 className="text-xs font-semibold text-[var(--foreground)]">
              {t("aiContext.exportSettings.title")}
            </h2>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label
                  htmlFor="ai-export-resolution"
                  className="block text-[11px] font-medium text-[var(--muted-foreground)]"
                >
                  {t("aiContext.exportSettings.resolutionLabel")}
                </label>
                <select
                  id="ai-export-resolution"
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

              <div className="space-y-1">
                <label
                  htmlFor="ai-export-format"
                  className="block text-[11px] font-medium text-[var(--muted-foreground)]"
                >
                  {t("aiContext.exportSettings.formatLabel")}
                </label>
                <select
                  id="ai-export-format"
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
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label
                  htmlFor="ai-export-max-images"
                  className="block text-[11px] font-medium text-[var(--muted-foreground)]"
                >
                  {t("aiContext.exportSettings.maxImagesLabel")}
                </label>
                <input
                  id="ai-export-max-images"
                  type="number"
                  min={1}
                  max={500}
                  value={maxImagesInput}
                  onChange={(e) => setMaxImagesInput(e.target.value)}
                  placeholder={t("aiContext.exportSettings.maxImagesUnlimited")}
                  className="h-8 w-full rounded-[4px] border border-[var(--border)] bg-[var(--background)] px-2 text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:border-[var(--border-strong)] focus:outline-none"
                />
              </div>

              {outputFormat !== "png" && (
                <div className="space-y-1">
                  <label
                    htmlFor="ai-export-quality"
                    className="block text-[11px] font-medium text-[var(--muted-foreground)]"
                  >
                    {t("aiContext.exportSettings.qualityLabel", {
                      value: quality,
                    })}
                  </label>
                  <input
                    id="ai-export-quality"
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

            <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--foreground)]">
              <input
                type="checkbox"
                checked={includeMosaic}
                onChange={(e) => setIncludeMosaic(e.target.checked)}
                className="h-3.5 w-3.5 accent-[var(--primary)]"
              />
              <span>{t("aiContext.exportSettings.includeMosaicLabel")}</span>
            </label>

            <div className="flex items-center justify-between rounded-[4px] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-xs">
              <span className="text-[var(--muted-foreground)]">
                {t("aiContext.exportSettings.estimatedSize")}
              </span>
              <span className="font-mono font-semibold text-[var(--foreground)]">
                {formatFileSize(estimatedBytes)}
              </span>
            </div>

            <div className="flex items-start gap-1.5 text-[11px] text-[var(--muted-foreground)]">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{t("aiContext.exportSettings.privacyNote")}</span>
            </div>
          </div>

          {/* Export Actions */}
          <div className="space-y-2.5 border-b border-[var(--border)] p-4">
            <h2 className="text-xs font-semibold text-[var(--foreground)]">
              {t("aiContext.actions.title")}
            </h2>

            <Button
              size="sm"
              className="w-full"
              disabled={exporting || selectedFrames.length === 0}
              onClick={() => void handleStartExport("zip", "zip")}
            >
              <Archive className="mr-1.5 h-3.5 w-3.5" />
              {exporting
                ? t("aiContext.actions.exporting")
                : t("aiContext.actions.exportZip")}
            </Button>

            <div className="grid grid-cols-2 gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={exporting || selectedFrames.length === 0}
                onClick={() => void handleStartExport("folder", "folder")}
                className="justify-start text-[11px]"
              >
                <FolderOutput className="mr-1.5 h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {t("aiContext.actions.exportFolder")}
                </span>
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={exporting || selectedFrames.length === 0}
                onClick={() =>
                  void handleStartExport("folder", "projectFolder")
                }
                className="justify-start text-[11px]"
              >
                <FolderCode className="mr-1.5 h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {t("aiContext.actions.exportProjectFolder")}
                </span>
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={exporting || selectedFrames.length === 0}
                onClick={() =>
                  void handleStartExport("markdownOnly", "markdown")
                }
                className="justify-start text-[11px]"
              >
                <FileText className="mr-1.5 h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {t("aiContext.actions.exportMarkdown")}
                </span>
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={exporting || selectedFrames.length === 0}
                onClick={() => void handleStartExport("jsonOnly", "json")}
                className="justify-start text-[11px]"
              >
                <FileJson className="mr-1.5 h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {t("aiContext.actions.exportJson")}
                </span>
              </Button>
            </div>

            <Button
              size="sm"
              variant="secondary"
              className="w-full"
              disabled={selectedFrames.length === 0}
              onClick={() => void handleCopyInstructions()}
            >
              {copied ? (
                <>
                  <Check className="mr-1.5 h-3.5 w-3.5" />
                  {t("aiContext.actions.copied")}
                </>
              ) : (
                <>
                  <Copy className="mr-1.5 h-3.5 w-3.5" />
                  {t("aiContext.actions.copyInstructions")}
                </>
              )}
            </Button>

            {lastResult && (
              <div
                role="status"
                className="rounded-[5px] border border-[var(--border-strong)] bg-[var(--background)] p-2.5 text-xs"
              >
                <div className="flex items-center gap-1.5 font-medium text-[var(--foreground)]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--status-ok)]" />
                  {t("aiContext.feedback.successTitle")}
                </div>
                <p className="mt-1 text-[11px] text-[var(--muted-foreground)]">
                  {t("aiContext.feedback.successDetails", {
                    frames: lastResult.exportedFrames,
                    files: lastResult.filesWritten.length,
                    size: formatFileSize(lastResult.totalBytes),
                  })}
                </p>
                <p className="mt-1 break-all font-mono text-[10px] text-[var(--muted-foreground)]">
                  {t("aiContext.feedback.outputPathLabel")}{" "}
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

          {/* Live Preview */}
          <div className="flex min-h-[260px] flex-1 flex-col p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-[var(--foreground)]">
                {t("aiContext.preview.title")}
              </h2>

              <div
                className="inline-flex rounded-[4px] border border-[var(--border)] bg-[var(--background)] p-0.5"
                role="tablist"
              >
                {(
                  [
                    ["markdown", t("aiContext.preview.tabMarkdown")],
                    ["instructions", t("aiContext.preview.tabInstructions")],
                    ["manifest", t("aiContext.preview.tabManifest")],
                  ] as const
                ).map(([tabKey, label]) => (
                  <button
                    key={tabKey}
                    type="button"
                    role="tab"
                    aria-selected={previewTab === tabKey}
                    onClick={() => setPreviewTab(tabKey)}
                    className={cn(
                      "rounded-[3px] px-2 py-0.5 font-mono text-[10px] transition-colors",
                      previewTab === tabKey
                        ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                        : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <pre
              data-testid="ai-context-preview"
              className="max-h-[380px] flex-1 overflow-auto rounded-[5px] border border-[var(--border)] bg-[var(--background)] p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap break-words text-[var(--foreground)]"
            >
              {activePreviewText}
            </pre>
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
            <Button
              size="sm"
              onClick={() => void handleConfirmOverwrite()}
            >
              {t("aiContext.overwrite.confirm")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
