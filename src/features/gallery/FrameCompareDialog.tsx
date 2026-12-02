import { ArrowLeftRight, RotateCcw, Star, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { formatTimestamp } from "@/lib/format";
import type { SessionFrame } from "@/stores/session-context";

interface FrameCompareDialogProps {
  open: boolean;
  frames: SessionFrame[];
  leftFrameId: string | null;
  rightFrameId: string | null;
  chronologicalIndexMap: Map<string, number>;
  toAssetUrl: (filePath: string) => string;
  onClose: () => void;
  onChangePair: (leftId: string, rightId: string) => void;
  onToggleImportant: (frameId: string) => void;
  onDiscard: (frameId: string) => void;
  onRestore: (frameId: string) => void;
}

export function FrameCompareDialog({
  open,
  frames,
  leftFrameId,
  rightFrameId,
  chronologicalIndexMap,
  toAssetUrl,
  onClose,
  onChangePair,
  onToggleImportant,
  onDiscard,
  onRestore,
}: FrameCompareDialogProps) {
  const { t } = useTranslation();

  if (!open || frames.length < 2) {
    return null;
  }

  const leftFrame =
    frames.find((f) => f.id === leftFrameId) ?? frames[0] ?? null;
  const rightFrame =
    frames.find((f) => f.id === rightFrameId) ?? frames[1] ?? null;

  if (!leftFrame || !rightFrame) {
    return null;
  }

  const deltaSeconds = Math.abs(
    rightFrame.timestampSeconds - leftFrame.timestampSeconds
  );

  const renderSlot = (
    frame: SessionFrame,
    slotLabel: string,
    selectId: string,
    onSelectChange: (nextId: string) => void
  ) => {
    const idx = chronologicalIndexMap.get(frame.id) ?? frame.sequenceNumber;
    return (
      <div className="flex min-w-0 flex-1 flex-col gap-2 rounded-[5px] border border-[var(--border)] bg-[var(--surface)] p-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
              {slotLabel}
            </span>
            <select
              id={selectId}
              aria-label={slotLabel}
              value={frame.id}
              onChange={(e) => onSelectChange(e.target.value)}
              className="h-7 min-w-0 flex-1 rounded-[4px] border border-[var(--border)] bg-[var(--background)] px-2 font-mono text-[11px] text-[var(--foreground)]"
            >
              {frames.map((item) => {
                const itemIdx =
                  chronologicalIndexMap.get(item.id) ?? item.sequenceNumber;
                return (
                  <option key={item.id} value={item.id}>
                    #{String(itemIdx).padStart(3, "0")} •{" "}
                    {formatTimestamp(item.timestampSeconds)}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="flex items-center gap-1">
            <Button
              variant={frame.important ? "default" : "outline"}
              size="icon"
              aria-label={t("gallery.actions.toggleImportant")}
              onClick={() => onToggleImportant(frame.id)}
            >
              <Star
                className={`h-3.5 w-3.5 ${frame.important ? "fill-current" : ""}`}
              />
            </Button>

            {frame.discarded ? (
              <Button
                variant="outline"
                size="icon"
                aria-label={t("gallery.actions.restore")}
                onClick={() => onRestore(frame.id)}
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
            ) : (
              <Button
                variant="outline"
                size="icon"
                aria-label={t("gallery.actions.discard")}
                onClick={() => onDiscard(frame.id)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>

        <div className="flex aspect-video w-full items-center justify-center overflow-hidden rounded-[4px] bg-black">
          <img
            src={toAssetUrl(frame.filePath)}
            alt={frame.fileName}
            className="h-full w-full object-contain"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
          <Badge variant="outline">#{String(idx).padStart(3, "0")}</Badge>
          <span>{formatTimestamp(frame.timestampSeconds)}</span>
          <Badge variant="neutral">
            {t(`extraction.results.sourceBadges.${frame.source}`)}
          </Badge>
          {frame.changeReason && (
            <Badge variant="neutral">
              {t(`extraction.results.reasonBadges.${frame.changeReason}`)}
            </Badge>
          )}
          {frame.discarded && (
            <Badge variant="error">{t("gallery.actions.discardedBadge")}</Badge>
          )}
        </div>

        <p className="truncate text-xs text-[var(--muted-foreground)]">
          {frame.description || t("gallery.compare.noDescription")}
        </p>
      </div>
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
    >
      <DialogContent
        closeLabel={t("gallery.compare.close")}
        className="flex max-h-[90vh] w-[94vw] max-w-6xl flex-col gap-3 p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pr-8">
          <div className="flex items-center gap-2.5">
            <DialogTitle>{t("gallery.compare.title")}</DialogTitle>
            <Badge variant="outline" className="font-mono">
              {t("gallery.compare.timeDelta", {
                delta: formatTimestamp(deltaSeconds),
              })}
            </Badge>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => onChangePair(rightFrame.id, leftFrame.id)}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            <span>{t("gallery.compare.swap")}</span>
          </Button>
        </div>

        <div className="grid gap-3 overflow-y-auto md:grid-cols-2">
          {renderSlot(
            leftFrame,
            t("gallery.compare.slotA"),
            "compare-slot-a",
            (nextId) => onChangePair(nextId, rightFrame.id)
          )}
          {renderSlot(
            rightFrame,
            t("gallery.compare.slotB"),
            "compare-slot-b",
            (nextId) => onChangePair(leftFrame.id, nextId)
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
