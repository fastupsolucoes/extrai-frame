import { useEffect, useMemo, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  CheckSquare,
  Columns2,
  Film,
  Grid2x2,
  Images,
  List,
  Maximize2,
  MessageSquareText,
  RotateCcw,
  Search,
  Star,
  Trash2,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import type { FrameSource } from "@/engine";
import { FrameCompareDialog } from "@/features/gallery/FrameCompareDialog";
import { FrameLightboxDialog } from "@/features/gallery/FrameLightboxDialog";
import { formatTimestamp } from "@/lib/format";
import { cn } from "@/lib/utils";
import { type SessionFrame, useSession } from "@/stores/session-context";

type ViewMode = "grid" | "list";
type StatusFilter = "active" | "discarded" | "all";
type SortOption = "timeAsc" | "timeDesc" | "scoreDesc" | "importantFirst";
type SourceFilter = "all" | FrameSource;

const SOURCE_OPTIONS: readonly SourceFilter[] = [
  "all",
  "smart",
  "manual",
  "interval",
  "count",
  "range",
  "full",
];

interface GalleryWorkspaceProps {
  onGoToVideos: () => void;
  onGoToExtract: () => void;
}

export function GalleryWorkspace({
  onGoToVideos,
  onGoToExtract,
}: GalleryWorkspaceProps) {
  const { t } = useTranslation();
  const {
    activeVideo,
    allActiveVideoFrames,
    discardFrames,
    restoreFrames,
    restoreAllDiscardedForVideo,
    toggleFrameImportant,
    setFramesImportant,
    updateFrameAnnotation,
    toAssetUrl,
  } = useSession();

  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("active");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [importantOnly, setImportantOnly] = useState<boolean>(false);
  const [annotatedOnly, setAnnotatedOnly] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<SortOption>("timeAsc");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [focusedFrameId, setFocusedFrameId] = useState<string | null>(null);
  const [lastClickedIndex, setLastClickedIndex] = useState<number | null>(null);

  const [lightboxFrameId, setLightboxFrameId] = useState<string | null>(null);
  const [compareOpen, setCompareOpen] = useState<boolean>(false);
  const [comparePair, setComparePair] = useState<[string | null, string | null]>([
    null,
    null,
  ]);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [gridColumns, setGridColumns] = useState<number>(3);

  // Compute stable chronological index (1..N) across all frames of the active video
  const chronologicalIndexMap = useMemo(() => {
    const sorted = [...allActiveVideoFrames].sort(
      (a, b) =>
        a.timestampSeconds - b.timestampSeconds ||
        a.sequenceNumber - b.sequenceNumber
    );
    const map = new Map<string, number>();
    sorted.forEach((f, idx) => map.set(f.id, idx + 1));
    return map;
  }, [allActiveVideoFrames]);

  const counts = useMemo(() => {
    let active = 0;
    let discarded = 0;
    for (const frame of allActiveVideoFrames) {
      if (frame.discarded) {
        discarded += 1;
      } else {
        active += 1;
      }
    }
    return { active, discarded, all: allActiveVideoFrames.length };
  }, [allActiveVideoFrames]);

  const filteredFrames = useMemo<SessionFrame[]>(() => {
    const query = searchQuery.trim().toLowerCase();

    const filtered = allActiveVideoFrames.filter((frame) => {
      if (statusFilter === "active" && frame.discarded) return false;
      if (statusFilter === "discarded" && !frame.discarded) return false;
      if (sourceFilter !== "all" && frame.source !== sourceFilter) return false;
      if (importantOnly && !frame.important) return false;
      if (
        annotatedOnly &&
        frame.description.trim().length === 0 &&
        frame.notes.trim().length === 0
      ) {
        return false;
      }
      if (query.length > 0) {
        const tsText = formatTimestamp(frame.timestampSeconds).toLowerCase();
        const matches =
          tsText.includes(query) ||
          frame.fileName.toLowerCase().includes(query) ||
          frame.description.toLowerCase().includes(query) ||
          frame.notes.toLowerCase().includes(query);
        if (!matches) return false;
      }
      return true;
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      if (sortBy === "timeAsc") {
        return (
          a.timestampSeconds - b.timestampSeconds ||
          a.sequenceNumber - b.sequenceNumber
        );
      }
      if (sortBy === "timeDesc") {
        return (
          b.timestampSeconds - a.timestampSeconds ||
          b.sequenceNumber - a.sequenceNumber
        );
      }
      if (sortBy === "scoreDesc") {
        return (
          (b.changeScore ?? 0) - (a.changeScore ?? 0) ||
          a.timestampSeconds - b.timestampSeconds
        );
      }
      // importantFirst
      if (a.important !== b.important) {
        return a.important ? -1 : 1;
      }
      return a.timestampSeconds - b.timestampSeconds;
    });

    return sorted;
  }, [
    allActiveVideoFrames,
    annotatedOnly,
    importantOnly,
    searchQuery,
    sortBy,
    sourceFilter,
    statusFilter,
  ]);

  // Keep responsive grid column count synced to scroll container width
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || typeof ResizeObserver === "undefined") {
      return;
    }

    const updateCols = (width: number) => {
      if (width >= 1040) setGridColumns(4);
      else if (width >= 720) setGridColumns(3);
      else if (width >= 440) setGridColumns(2);
      else setGridColumns(1);
    };

    updateCols(el.clientWidth || 760);

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        updateCols(entry.contentRect.width);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [allActiveVideoFrames.length]);

  // Prune selection when active video changes
  useEffect(() => {
    setSelectedIds(new Set());
    setFocusedFrameId(null);
    setLastClickedIndex(null);
  }, [activeVideo?.id]);

  // Keep focusedFrameId pointing to a valid frame when available
  const focusedFrame = useMemo(() => {
    if (focusedFrameId) {
      const found = allActiveVideoFrames.find((f) => f.id === focusedFrameId);
      if (found) return found;
    }
    return filteredFrames[0] ?? null;
  }, [allActiveVideoFrames, filteredFrames, focusedFrameId]);

  const rowCount =
    viewMode === "grid"
      ? Math.ceil(filteredFrames.length / Math.max(1, gridColumns))
      : filteredFrames.length;

  const virtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: () => (viewMode === "grid" ? 216 : 82),
    overscan: 4,
    initialRect: { width: 960, height: 640 },
  });

  useEffect(() => {
    virtualizer.measure();
  }, [viewMode, gridColumns, filteredFrames.length, virtualizer]);

  if (!activeVideo) {
    return (
      <div className="flex h-full flex-col">
        <div className="border-b border-[var(--border)] px-5 py-3">
          <h1 className="text-sm font-semibold tracking-tight">
            {t("gallery.title")}
          </h1>
          <p className="text-xs text-[var(--muted-foreground)]">
            {t("gallery.subtitle")}
          </p>
        </div>

        <div className="flex flex-1 items-center justify-center p-8">
          <div className="flex max-w-md flex-col items-center gap-3 rounded-[6px] border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-6 text-center">
            <Film className="h-6 w-6 text-[var(--muted-foreground)]" />
            <div className="text-sm font-semibold">
              {t("gallery.noVideoTitle")}
            </div>
            <p className="text-xs text-[var(--muted-foreground)]">
              {t("gallery.noVideoDescription")}
            </p>
            <Button variant="default" size="sm" onClick={onGoToVideos}>
              {t("gallery.goToVideos")}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (allActiveVideoFrames.length === 0) {
    return (
      <div className="flex h-full flex-col">
        <div className="border-b border-[var(--border)] px-5 py-3">
          <h1 className="text-sm font-semibold tracking-tight">
            {t("gallery.title")}
          </h1>
          <p className="text-xs text-[var(--muted-foreground)]">
            {t("gallery.subtitle")}
          </p>
        </div>

        <div className="flex flex-1 items-center justify-center p-8">
          <div className="flex max-w-md flex-col items-center gap-3 rounded-[6px] border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-6 text-center">
            <Images className="h-6 w-6 text-[var(--muted-foreground)]" />
            <div className="text-sm font-semibold">
              {t("gallery.noFramesTitle")}
            </div>
            <p className="text-xs text-[var(--muted-foreground)]">
              {t("gallery.noFramesDescription")}
            </p>
            <div className="flex items-center gap-2">
              <Button variant="default" size="sm" onClick={onGoToExtract}>
                {t("gallery.goToExtract")}
              </Button>
              <Button variant="outline" size="sm" onClick={onGoToVideos}>
                {t("gallery.goToVideos")}
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const selectedArray = Array.from(selectedIds);
  const selectedActiveIds = selectedArray.filter((id) => {
    const f = allActiveVideoFrames.find((item) => item.id === id);
    return f && !f.discarded;
  });
  const selectedDiscardedIds = selectedArray.filter((id) => {
    const f = allActiveVideoFrames.find((item) => item.id === id);
    return f && f.discarded;
  });

  const handleCardClick = (
    frame: SessionFrame,
    index: number,
    event: React.MouseEvent
  ) => {
    setFocusedFrameId(frame.id);

    if (event.shiftKey && lastClickedIndex !== null) {
      const start = Math.min(lastClickedIndex, index);
      const end = Math.max(lastClickedIndex, index);
      const next = new Set(selectedIds);
      for (let i = start; i <= end; i += 1) {
        const item = filteredFrames[i];
        if (item) next.add(item.id);
      }
      setSelectedIds(next);
      return;
    }

    if (event.ctrlKey || event.metaKey) {
      const next = new Set(selectedIds);
      if (next.has(frame.id)) next.delete(frame.id);
      else next.add(frame.id);
      setSelectedIds(next);
      setLastClickedIndex(index);
      return;
    }

    setLastClickedIndex(index);
  };

  const toggleSelectCheckbox = (frameId: string, index: number) => {
    setFocusedFrameId(frameId);
    setLastClickedIndex(index);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(frameId)) next.delete(frameId);
      else next.add(frameId);
      return next;
    });
  };

  const handleSelectAllFiltered = () => {
    setSelectedIds(new Set(filteredFrames.map((f) => f.id)));
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
  };

  const handleOpenCompare = (anchorFrame?: SessionFrame) => {
    if (allActiveVideoFrames.length < 2) return;

    if (anchorFrame) {
      const list =
        filteredFrames.length >= 2 ? filteredFrames : allActiveVideoFrames;
      const idx = list.findIndex((f) => f.id === anchorFrame.id);
      const neighbor =
        idx >= 0 && idx < list.length - 1
          ? list[idx + 1]
          : idx > 0
            ? list[idx - 1]
            : list.find((f) => f.id !== anchorFrame.id);
      if (neighbor) {
        setComparePair([anchorFrame.id, neighbor.id]);
        setCompareOpen(true);
      }
      return;
    }

    if (selectedArray.length >= 2) {
      setComparePair([selectedArray[0]!, selectedArray[1]!]);
      setCompareOpen(true);
    }
  };

  const clearAllFilters = () => {
    setStatusFilter("active");
    setSourceFilter("all");
    setImportantOnly(false);
    setAnnotatedOnly(false);
    setSearchQuery("");
  };

  const renderGridCard = (frame: SessionFrame, index: number) => {
    const chronoNum =
      chronologicalIndexMap.get(frame.id) ?? frame.sequenceNumber;
    const isSelected = selectedIds.has(frame.id);
    const isFocused = focusedFrame?.id === frame.id;
    const hasAnnotations =
      frame.description.trim().length > 0 || frame.notes.trim().length > 0;

    return (
      <div
        key={frame.id}
        onClick={(e) => handleCardClick(frame, index, e)}
        onDoubleClick={() => setLightboxFrameId(frame.id)}
        className={cn(
          "group flex flex-col overflow-hidden rounded-[5px] border bg-[var(--surface)] transition-colors cursor-pointer",
          isSelected || isFocused
            ? "border-[var(--foreground)]"
            : "border-[var(--border)] hover:border-[var(--border-strong)]",
          frame.discarded && "opacity-65"
        )}
      >
        <div className="relative aspect-video w-full overflow-hidden bg-black">
          <img
            src={toAssetUrl(frame.thumbnailPath)}
            alt={frame.fileName}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-contain"
          />

          {/* Selection checkbox */}
          <label
            onClick={(e) => e.stopPropagation()}
            className="absolute top-1.5 left-1.5 flex h-5 w-5 items-center justify-center rounded-[3px] bg-black/70 cursor-pointer"
          >
            <input
              type="checkbox"
              aria-label={t("gallery.detail.frameNumber", {
                index: String(chronoNum).padStart(3, "0"),
              })}
              checked={isSelected}
              onChange={() => toggleSelectCheckbox(frame.id, index)}
              className="h-3.5 w-3.5 accent-white cursor-pointer"
            />
          </label>

          {/* Status & quick icons */}
          <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
            {frame.important && (
              <span
                title={t("gallery.actions.importantBadge")}
                className="flex h-5 w-5 items-center justify-center rounded-[3px] bg-[var(--primary)] text-[var(--primary-foreground)]"
              >
                <Star className="h-3 w-3 fill-current" />
              </span>
            )}
            {hasAnnotations && (
              <span
                title={t("gallery.actions.annotatedBadge")}
                className="flex h-5 w-5 items-center justify-center rounded-[3px] bg-black/75 text-white"
              >
                <MessageSquareText className="h-3 w-3" />
              </span>
            )}
          </div>

          {frame.discarded && (
            <Badge
              variant="error"
              className="absolute bottom-1.5 left-1.5 bg-black/80"
            >
              {t("gallery.actions.discardedBadge")}
            </Badge>
          )}
        </div>

        <div className="flex items-center justify-between gap-1 px-2 py-1.5">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-mono text-[11px] font-medium">
              <span>#{String(chronoNum).padStart(3, "0")}</span>
              <span className="truncate text-[var(--muted-foreground)]">
                {formatTimestamp(frame.timestampSeconds)}
              </span>
            </div>
            <div className="mt-0.5 truncate text-[10px] text-[var(--muted-foreground)]">
              {frame.description.trim() ||
                t(`extraction.results.sourceBadges.${frame.source}`)}
            </div>
          </div>

          <div
            className="flex shrink-0 items-center gap-0.5"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label={t("gallery.actions.inspect")}
              title={t("gallery.actions.inspect")}
              onClick={() => setLightboxFrameId(frame.id)}
              className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)] cursor-pointer"
            >
              <Maximize2 className="h-3 w-3" />
            </button>
            <button
              type="button"
              aria-label={t("gallery.actions.compare")}
              title={t("gallery.actions.compare")}
              disabled={allActiveVideoFrames.length < 2}
              onClick={() => handleOpenCompare(frame)}
              className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:opacity-35 cursor-pointer"
            >
              <Columns2 className="h-3 w-3" />
            </button>
            <button
              type="button"
              aria-label={t("gallery.actions.toggleImportant")}
              title={t("gallery.actions.toggleImportant")}
              onClick={() => toggleFrameImportant(frame.id)}
              className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)] cursor-pointer"
            >
              <Star
                className={`h-3 w-3 ${frame.important ? "fill-current text-[var(--foreground)]" : ""}`}
              />
            </button>
            {frame.discarded ? (
              <button
                type="button"
                aria-label={t("gallery.actions.restore")}
                title={t("gallery.actions.restore")}
                onClick={() => restoreFrames([frame.id])}
                className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)] cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            ) : (
              <button
                type="button"
                aria-label={t("gallery.actions.discard")}
                title={t("gallery.actions.discard")}
                onClick={() => discardFrames([frame.id])}
                className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)] cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderListRow = (frame: SessionFrame, index: number) => {
    const chronoNum =
      chronologicalIndexMap.get(frame.id) ?? frame.sequenceNumber;
    const isSelected = selectedIds.has(frame.id);
    const isFocused = focusedFrame?.id === frame.id;

    return (
      <div
        key={frame.id}
        onClick={(e) => handleCardClick(frame, index, e)}
        onDoubleClick={() => setLightboxFrameId(frame.id)}
        className={cn(
          "flex h-[74px] items-center gap-3 rounded-[5px] border bg-[var(--surface)] px-2.5 transition-colors cursor-pointer",
          isSelected || isFocused
            ? "border-[var(--foreground)]"
            : "border-[var(--border)] hover:border-[var(--border-strong)]",
          frame.discarded && "opacity-65"
        )}
      >
        <input
          type="checkbox"
          aria-label={t("gallery.detail.frameNumber", {
            index: String(chronoNum).padStart(3, "0"),
          })}
          checked={isSelected}
          onClick={(e) => e.stopPropagation()}
          onChange={() => toggleSelectCheckbox(frame.id, index)}
          className="h-3.5 w-3.5 shrink-0 accent-[var(--primary)] cursor-pointer"
        />

        <div className="h-14 w-24 shrink-0 overflow-hidden rounded-[3px] bg-black">
          <img
            src={toAssetUrl(frame.thumbnailPath)}
            alt={frame.fileName}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-contain"
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
            <span className="font-semibold">
              #{String(chronoNum).padStart(3, "0")}
            </span>
            <span>{formatTimestamp(frame.timestampSeconds)}</span>
            <Badge variant="neutral">
              {t(`extraction.results.sourceBadges.${frame.source}`)}
            </Badge>
            {frame.changeReason && (
              <Badge variant="outline">
                {t(`extraction.results.reasonBadges.${frame.changeReason}`)}
              </Badge>
            )}
            {frame.important && (
              <Badge variant="outline">
                {t("gallery.actions.importantBadge")}
              </Badge>
            )}
            {frame.discarded && (
              <Badge variant="error">
                {t("gallery.actions.discardedBadge")}
              </Badge>
            )}
          </div>

          <p className="mt-1 truncate text-xs text-[var(--muted-foreground)]">
            {frame.description.trim() || frame.notes.trim() || frame.fileName}
          </p>
        </div>

        <div
          className="flex shrink-0 items-center gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("gallery.actions.inspect")}
            onClick={() => setLightboxFrameId(frame.id)}
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("gallery.actions.compare")}
            disabled={allActiveVideoFrames.length < 2}
            onClick={() => handleOpenCompare(frame)}
          >
            <Columns2 className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("gallery.actions.toggleImportant")}
            onClick={() => toggleFrameImportant(frame.id)}
          >
            <Star
              className={`h-3.5 w-3.5 ${frame.important ? "fill-current" : ""}`}
            />
          </Button>
          {frame.discarded ? (
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("gallery.actions.restore")}
              onClick={() => restoreFrames([frame.id])}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("gallery.actions.discard")}
              onClick={() => discardFrames([frame.id])}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      {/* Gallery Header + Filter & Sort Bar */}
      <div className="flex flex-col gap-2 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 rounded-[5px] border border-[var(--border)] bg-[var(--background)] p-0.5">
            {(["active", "discarded", "all"] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                aria-pressed={statusFilter === status}
                className={cn(
                  "rounded-[4px] px-2.5 py-1 text-xs transition-colors cursor-pointer",
                  statusFilter === status
                    ? "bg-[var(--primary)] font-medium text-[var(--primary-foreground)]"
                    : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                )}
              >
                {t(`gallery.filterStatus.${status}`, {
                  count: counts[status],
                })}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="relative w-52">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted-foreground)]" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t("gallery.searchPlaceholder")}
                className="h-7 pl-8 text-xs"
              />
            </div>

            <select
              aria-label={t("gallery.filterSourceLabel")}
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as SourceFilter)}
              className="h-7 rounded-[5px] border border-[var(--border)] bg-[var(--background)] px-2 text-xs text-[var(--foreground)]"
            >
              {SOURCE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt === "all"
                    ? t("gallery.filterSourceAll")
                    : t(`extraction.results.sourceBadges.${opt}`)}
                </option>
              ))}
            </select>

            <Button
              variant={importantOnly ? "default" : "outline"}
              size="sm"
              className="h-7"
              aria-pressed={importantOnly}
              onClick={() => setImportantOnly((prev) => !prev)}
            >
              <Star
                className={`h-3 w-3 ${importantOnly ? "fill-current" : ""}`}
              />
              <span>{t("gallery.filterImportantOnly")}</span>
            </Button>

            <Button
              variant={annotatedOnly ? "default" : "outline"}
              size="sm"
              className="h-7"
              aria-pressed={annotatedOnly}
              onClick={() => setAnnotatedOnly((prev) => !prev)}
            >
              <MessageSquareText className="h-3 w-3" />
              <span>{t("gallery.filterAnnotatedOnly")}</span>
            </Button>

            <select
              aria-label={t("gallery.sortLabel")}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="h-7 rounded-[5px] border border-[var(--border)] bg-[var(--background)] px-2 text-xs text-[var(--foreground)]"
            >
              <option value="timeAsc">
                {t("gallery.sortOptions.timeAsc")}
              </option>
              <option value="timeDesc">
                {t("gallery.sortOptions.timeDesc")}
              </option>
              <option value="scoreDesc">
                {t("gallery.sortOptions.scoreDesc")}
              </option>
              <option value="importantFirst">
                {t("gallery.sortOptions.importantFirst")}
              </option>
            </select>

            <div className="inline-flex rounded-[5px] border border-[var(--border)] bg-[var(--background)] p-0.5">
              <button
                type="button"
                aria-label={t("gallery.viewGrid")}
                aria-pressed={viewMode === "grid"}
                onClick={() => setViewMode("grid")}
                className={cn(
                  "rounded-[4px] p-1 cursor-pointer",
                  viewMode === "grid"
                    ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                    : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                )}
              >
                <Grid2x2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label={t("gallery.viewList")}
                aria-pressed={viewMode === "list"}
                onClick={() => setViewMode("list")}
                className={cn(
                  "rounded-[4px] p-1 cursor-pointer",
                  viewMode === "list"
                    ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                    : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                )}
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Batch Selection Action Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              className="h-6 px-2 text-[11px]"
              onClick={handleSelectAllFiltered}
              disabled={filteredFrames.length === 0}
            >
              <CheckSquare className="h-3 w-3" />
              <span>{t("gallery.selection.selectAll")}</span>
            </Button>

            {selectedIds.size > 0 && (
              <>
                <span className="font-mono text-[11px] text-[var(--muted-foreground)]">
                  {t("gallery.selection.count", { count: selectedIds.size })}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-[11px]"
                  onClick={handleClearSelection}
                >
                  {t("gallery.selection.clear")}
                </Button>
                <Separator orientation="vertical" className="h-3.5" />
                <Button
                  variant="outline"
                  size="sm"
                  className="h-6 px-2 text-[11px]"
                  onClick={() => setFramesImportant(selectedArray, true)}
                >
                  <Star className="h-3 w-3" />
                  <span>{t("gallery.selection.markImportant")}</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-6 px-2 text-[11px]"
                  disabled={selectedArray.length < 2}
                  onClick={() => handleOpenCompare()}
                >
                  <Columns2 className="h-3 w-3" />
                  <span>{t("gallery.selection.compareSelected")}</span>
                </Button>
                {selectedActiveIds.length > 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-6 px-2 text-[11px]"
                    onClick={() => {
                      discardFrames(selectedActiveIds);
                      handleClearSelection();
                    }}
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>{t("gallery.selection.discardSelected")}</span>
                  </Button>
                )}
                {selectedDiscardedIds.length > 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-6 px-2 text-[11px]"
                    onClick={() => {
                      restoreFrames(selectedDiscardedIds);
                      handleClearSelection();
                    }}
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>{t("gallery.selection.restoreSelected")}</span>
                  </Button>
                )}
              </>
            )}
          </div>

          {counts.discarded > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-[11px]"
              onClick={() => restoreAllDiscardedForVideo(activeVideo.id)}
            >
              <RotateCcw className="h-3 w-3" />
              <span>
                {t("gallery.selection.restoreAll", { count: counts.discarded })}
              </span>
            </Button>
          )}
        </div>
      </div>

      {/* Main Split: Virtualized Gallery + Right Annotation Editor */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div
          ref={scrollContainerRef}
          className="min-w-0 flex-1 overflow-y-auto p-3"
        >
          {filteredFrames.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
              <p className="text-xs text-[var(--muted-foreground)]">
                {t("gallery.emptyFiltered")}
              </p>
              <Button variant="outline" size="sm" onClick={clearAllFilters}>
                {t("gallery.clearFilters")}
              </Button>
            </div>
          ) : (
            <div
              style={{
                height: `${virtualizer.getTotalSize()}px`,
                width: "100%",
                position: "relative",
              }}
            >
              {virtualizer.getVirtualItems().map((virtualRow) => {
                if (viewMode === "list") {
                  const frame = filteredFrames[virtualRow.index];
                  if (!frame) return null;
                  return (
                    <div
                      key={frame.id}
                      style={{
                        position: "absolute",
                        top: 0,
                        left: 0,
                        width: "100%",
                        transform: `translateY(${virtualRow.start}px)`,
                      }}
                      className="pb-2"
                    >
                      {renderListRow(frame, virtualRow.index)}
                    </div>
                  );
                }

                const startIndex = virtualRow.index * gridColumns;
                const rowItems = filteredFrames.slice(
                  startIndex,
                  startIndex + gridColumns
                );
                return (
                  <div
                    key={virtualRow.key}
                    style={{
                      position: "absolute",
                      top: 0,
                      left: 0,
                      width: "100%",
                      transform: `translateY(${virtualRow.start}px)`,
                      gridTemplateColumns: `repeat(${gridColumns}, minmax(0, 1fr))`,
                    }}
                    className="grid gap-2.5 pb-2.5"
                  >
                    {rowItems.map((frame, colIdx) =>
                      renderGridCard(frame, startIndex + colIdx)
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Focused Frame Annotation & Detail Panel */}
        <aside
          aria-label={t("gallery.detail.heading")}
          className="flex w-72 shrink-0 flex-col border-l border-[var(--border)] bg-[var(--surface)]"
        >
          <div className="flex h-9 items-center border-b border-[var(--border)] px-3 text-xs font-semibold">
            {t("gallery.detail.heading")}
          </div>

          {focusedFrame ? (
            <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-3">
              <div className="overflow-hidden rounded-[5px] border border-[var(--border)] bg-black">
                <img
                  src={toAssetUrl(focusedFrame.thumbnailPath)}
                  alt={focusedFrame.fileName}
                  className="aspect-video w-full object-contain"
                />
              </div>

              <div className="flex items-center justify-between gap-1.5">
                <span className="font-mono text-xs font-semibold">
                  {t("gallery.detail.frameNumber", {
                    index: String(
                      chronologicalIndexMap.get(focusedFrame.id) ??
                        focusedFrame.sequenceNumber
                    ).padStart(3, "0"),
                  })}
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-6 px-2 text-[11px]"
                    onClick={() => setLightboxFrameId(focusedFrame.id)}
                  >
                    <Maximize2 className="h-3 w-3" />
                    <span>{t("gallery.actions.inspect")}</span>
                  </Button>
                </div>
              </div>

              <dl className="grid grid-cols-2 gap-x-2 gap-y-1.5 rounded-[5px] border border-[var(--border)] bg-[var(--background)] p-2 text-[11px]">
                <div>
                  <dt className="text-[10px] text-[var(--muted-foreground)]">
                    {t("gallery.detail.timestamp")}
                  </dt>
                  <dd className="font-mono">
                    {formatTimestamp(focusedFrame.timestampSeconds)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-[var(--muted-foreground)]">
                    {t("gallery.detail.dimensions")}
                  </dt>
                  <dd className="font-mono">
                    {focusedFrame.width}×{focusedFrame.height}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-[var(--muted-foreground)]">
                    {t("gallery.detail.source")}
                  </dt>
                  <dd>
                    {t(`extraction.results.sourceBadges.${focusedFrame.source}`)}
                  </dd>
                </div>
                {focusedFrame.changeReason && (
                  <div>
                    <dt className="text-[10px] text-[var(--muted-foreground)]">
                      {t("gallery.detail.reason")}
                    </dt>
                    <dd>
                      {t(
                        `extraction.results.reasonBadges.${focusedFrame.changeReason}`
                      )}
                    </dd>
                  </div>
                )}
              </dl>

              <div className="flex items-center gap-1.5">
                <Button
                  variant={focusedFrame.important ? "default" : "outline"}
                  size="sm"
                  className="flex-1"
                  onClick={() => toggleFrameImportant(focusedFrame.id)}
                >
                  <Star
                    className={`h-3.5 w-3.5 ${focusedFrame.important ? "fill-current" : ""}`}
                  />
                  <span>{t("gallery.actions.importantBadge")}</span>
                </Button>

                {focusedFrame.discarded ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    onClick={() => restoreFrames([focusedFrame.id])}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{t("gallery.actions.restore")}</span>
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    onClick={() => discardFrames([focusedFrame.id])}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{t("gallery.actions.discard")}</span>
                  </Button>
                )}
              </div>

              <Separator />

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="gallery-frame-description"
                  className="text-[11px] font-medium text-[var(--muted-foreground)]"
                >
                  {t("gallery.detail.descriptionLabel")}
                </label>
                <textarea
                  id="gallery-frame-description"
                  rows={3}
                  value={focusedFrame.description}
                  placeholder={t("gallery.detail.descriptionPlaceholder")}
                  onChange={(e) =>
                    updateFrameAnnotation(focusedFrame.id, {
                      description: e.target.value,
                    })
                  }
                  className="w-full resize-y rounded-[5px] border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--ring)]"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="gallery-frame-notes"
                  className="text-[11px] font-medium text-[var(--muted-foreground)]"
                >
                  {t("gallery.detail.notesLabel")}
                </label>
                <textarea
                  id="gallery-frame-notes"
                  rows={3}
                  value={focusedFrame.notes}
                  placeholder={t("gallery.detail.notesPlaceholder")}
                  onChange={(e) =>
                    updateFrameAnnotation(focusedFrame.id, {
                      notes: e.target.value,
                    })
                  }
                  className="w-full resize-y rounded-[5px] border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--ring)]"
                />
              </div>

              <p className="mt-auto text-[10px] text-[var(--muted-foreground)]">
                {t("gallery.detail.nonDestructiveNote")}
              </p>
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center p-4 text-center text-xs text-[var(--muted-foreground)]">
              {t("gallery.detail.selectHint")}
            </div>
          )}
        </aside>
      </div>

      {/* High-Resolution Zoom Lightbox */}
      <FrameLightboxDialog
        frames={filteredFrames}
        activeFrameId={lightboxFrameId}
        chronologicalIndexMap={chronologicalIndexMap}
        toAssetUrl={toAssetUrl}
        onClose={() => setLightboxFrameId(null)}
        onNavigate={(id) => {
          setLightboxFrameId(id);
          setFocusedFrameId(id);
        }}
        onToggleImportant={toggleFrameImportant}
        onDiscard={(id) => discardFrames([id])}
        onRestore={(id) => restoreFrames([id])}
        onUpdateAnnotation={updateFrameAnnotation}
      />

      {/* Side-by-Side Comparison Dialog */}
      <FrameCompareDialog
        open={compareOpen}
        frames={allActiveVideoFrames}
        leftFrameId={comparePair[0]}
        rightFrameId={comparePair[1]}
        chronologicalIndexMap={chronologicalIndexMap}
        toAssetUrl={toAssetUrl}
        onClose={() => setCompareOpen(false)}
        onChangePair={(leftId, rightId) => setComparePair([leftId, rightId])}
        onToggleImportant={toggleFrameImportant}
        onDiscard={(id) => discardFrames([id])}
        onRestore={(id) => restoreFrames([id])}
      />
    </div>
  );
}
