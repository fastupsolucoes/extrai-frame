import { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Star,
  Trash2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatTimestamp } from "@/lib/format";
import type { SessionFrame } from "@/stores/session-context";

interface FrameLightboxDialogProps {
  frames: SessionFrame[];
  activeFrameId: string | null;
  chronologicalIndexMap: Map<string, number>;
  toAssetUrl: (filePath: string) => string;
  onClose: () => void;
  onNavigate: (frameId: string) => void;
  onToggleImportant: (frameId: string) => void;
  onDiscard: (frameId: string) => void;
  onRestore: (frameId: string) => void;
  onUpdateAnnotation: (
    frameId: string,
    patch: { description?: string; notes?: string }
  ) => void;
}

export function FrameLightboxDialog({
  frames,
  activeFrameId,
  chronologicalIndexMap,
  toAssetUrl,
  onClose,
  onNavigate,
  onToggleImportant,
  onDiscard,
  onRestore,
  onUpdateAnnotation,
}: FrameLightboxDialogProps) {
  const { t } = useTranslation();
  const [actualSize, setActualSize] = useState(false);

  const currentIdx = activeFrameId
    ? frames.findIndex((f) => f.id === activeFrameId)
    : -1;
  const currentFrame = currentIdx >= 0 ? frames[currentIdx] : null;
  const prevFrame = currentIdx > 0 ? frames[currentIdx - 1] : null;
  const nextFrame =
    currentIdx >= 0 && currentIdx < frames.length - 1
      ? frames[currentIdx + 1]
      : null;

  useEffect(() => {
    if (!currentFrame) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key === "ArrowLeft" && prevFrame) {
        event.preventDefault();
        onNavigate(prevFrame.id);
      } else if (event.key === "ArrowRight" && nextFrame) {
        event.preventDefault();
        onNavigate(nextFrame.id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentFrame, nextFrame, onNavigate, prevFrame]);

  if (!currentFrame) {
    return null;
  }

  const chronoNumber =
    chronologicalIndexMap.get(currentFrame.id) ?? currentFrame.sequenceNumber;

  return (
    <Dialog
      open={!!currentFrame}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        closeLabel={t("gallery.lightbox.close")}
        className="flex max-h-[90vh] w-[92vw] max-w-6xl flex-col gap-3 p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pr-8">
          <div className="flex items-center gap-2">
            <DialogTitle className="font-mono text-xs">
              {t("gallery.detail.frameNumber", {
                index: String(chronoNumber).padStart(3, "0"),
              })}{" "}
              • {formatTimestamp(currentFrame.timestampSeconds)}
            </DialogTitle>
            <Badge variant="outline" className="font-mono">
              {currentFrame.width}×{currentFrame.height}
            </Badge>
            <Badge variant="neutral">
              {t(`extraction.results.sourceBadges.${currentFrame.source}`)}
            </Badge>
            {currentFrame.discarded && (
              <Badge variant="error">
                {t("gallery.actions.discardedBadge")}
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              disabled={!prevFrame}
              aria-label={t("gallery.lightbox.previous")}
              onClick={() => prevFrame && onNavigate(prevFrame.id)}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!nextFrame}
              aria-label={t("gallery.lightbox.next")}
              onClick={() => nextFrame && onNavigate(nextFrame.id)}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setActualSize((prev) => !prev)}
            >
              {actualSize ? (
                <ZoomOut className="h-3.5 w-3.5" />
              ) : (
                <ZoomIn className="h-3.5 w-3.5" />
              )}
              <span>
                {actualSize
                  ? t("gallery.lightbox.zoomFit")
                  : t("gallery.lightbox.zoomActual")}
              </span>
            </Button>
            <Button
              variant={currentFrame.important ? "default" : "outline"}
              size="sm"
              onClick={() => onToggleImportant(currentFrame.id)}
            >
              <Star
                className={`h-3.5 w-3.5 ${currentFrame.important ? "fill-current" : ""}`}
              />
              <span>{t("gallery.actions.importantBadge")}</span>
            </Button>
            {currentFrame.discarded ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onRestore(currentFrame.id)}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{t("gallery.actions.restore")}</span>
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onDiscard(currentFrame.id)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{t("gallery.actions.discard")}</span>
              </Button>
            )}
          </div>
        </div>

        {/* High-resolution frame viewport */}
        <div
          className={`flex min-h-[300px] flex-1 items-center justify-center rounded-[5px] border border-[var(--border)] bg-black ${
            actualSize ? "overflow-auto" : "overflow-hidden"
          }`}
        >
          <img
            src={toAssetUrl(currentFrame.filePath)}
            alt={currentFrame.fileName}
            className={
              actualSize
                ? "max-w-none"
                : "max-h-[58vh] w-full object-contain"
            }
          />
        </div>

        {/* Inline description & notes editor */}
        <div className="grid gap-3 border-t border-[var(--border)] pt-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="lightbox-frame-description"
              className="text-[11px] font-medium text-[var(--muted-foreground)]"
            >
              {t("gallery.detail.descriptionLabel")}
            </label>
            <Input
              id="lightbox-frame-description"
              value={currentFrame.description}
              placeholder={t("gallery.detail.descriptionPlaceholder")}
              onChange={(e) =>
                onUpdateAnnotation(currentFrame.id, {
                  description: e.target.value,
                })
              }
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="lightbox-frame-notes"
              className="text-[11px] font-medium text-[var(--muted-foreground)]"
            >
              {t("gallery.detail.notesLabel")}
            </label>
            <Input
              id="lightbox-frame-notes"
              value={currentFrame.notes}
              placeholder={t("gallery.detail.notesPlaceholder")}
              onChange={(e) =>
                onUpdateAnnotation(currentFrame.id, { notes: e.target.value })
              }
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
