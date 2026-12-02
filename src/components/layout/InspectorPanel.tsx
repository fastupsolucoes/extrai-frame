import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import type { ExtractionMethod, ExtractionProfile } from "@/engine";
import { formatTimestamp } from "@/lib/format";
import { useSession } from "@/stores/session-context";

const METHODS: readonly ExtractionMethod[] = [
  "smart",
  "interval",
  "count",
  "range",
  "manual",
  "full",
];

const PROFILES: readonly ExtractionProfile[] = [
  "ui",
  "bugs",
  "tutorials",
  "general",
  "compact",
  "detailed",
  "custom",
];

export function InspectorPanel() {
  const { t } = useTranslation();
  const { activeVideo } = useSession();
  const [method, setMethod] = useState<ExtractionMethod>("smart");
  const [profile, setProfile] = useState<ExtractionProfile>("ui");
  const [sensitivity, setSensitivity] = useState<number>(65);
  const [minInterval, setMinInterval] = useState<string>("0.8");
  const [maxFrames, setMaxFrames] = useState<string>("40");
  const [removeDuplicates, setRemoveDuplicates] = useState<boolean>(true);
  const [preserveManual, setPreserveManual] = useState<boolean>(true);

  return (
    <aside
      aria-label={t("inspector.title")}
      className="flex w-72 shrink-0 flex-col border-l border-[var(--border)] bg-[var(--surface)]"
    >
      <div className="flex h-9 items-center border-b border-[var(--border)] px-3 text-xs font-semibold">
        {t("inspector.title")}
      </div>

      <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-3">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="inspector-method"
            className="text-[11px] font-medium text-[var(--muted-foreground)]"
          >
            {t("inspector.methodLabel")}
          </label>
          <select
            id="inspector-method"
            value={method}
            onChange={(e) => setMethod(e.target.value as ExtractionMethod)}
            className="h-8 rounded-[5px] border border-[var(--border)] bg-[var(--background)] px-2 text-xs text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--ring)]"
          >
            {METHODS.map((item) => (
              <option key={item} value={item}>
                {t(`inspector.methods.${item}`)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="inspector-profile"
            className="text-[11px] font-medium text-[var(--muted-foreground)]"
          >
            {t("inspector.profileLabel")}
          </label>
          <select
            id="inspector-profile"
            value={profile}
            onChange={(e) => setProfile(e.target.value as ExtractionProfile)}
            className="h-8 rounded-[5px] border border-[var(--border)] bg-[var(--background)] px-2 text-xs text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--ring)]"
          >
            {PROFILES.map((item) => (
              <option key={item} value={item}>
                {t(`inspector.profiles.${item}`)}
              </option>
            ))}
          </select>
        </div>

        <Separator />

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <label
              htmlFor="inspector-sensitivity"
              className="font-medium text-[var(--muted-foreground)]"
            >
              {t("inspector.sensitivityLabel")}
            </label>
            <span className="font-mono text-[var(--foreground)]">
              {sensitivity}%
            </span>
          </div>
          <input
            id="inspector-sensitivity"
            type="range"
            min={10}
            max={100}
            value={sensitivity}
            onChange={(e) => setSensitivity(Number(e.target.value))}
            className="h-1.5 w-full cursor-pointer accent-[var(--primary)]"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="inspector-min-interval"
              className="text-[11px] font-medium text-[var(--muted-foreground)]"
            >
              {t("inspector.minIntervalLabel")}
            </label>
            <Input
              id="inspector-min-interval"
              type="number"
              step="0.1"
              min="0.1"
              value={minInterval}
              onChange={(e) => setMinInterval(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="inspector-max-frames"
              className="text-[11px] font-medium text-[var(--muted-foreground)]"
            >
              {t("inspector.maxFramesLabel")}
            </label>
            <Input
              id="inspector-max-frames"
              type="number"
              min="1"
              max="500"
              value={maxFrames}
              onChange={(e) => setMaxFrames(e.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-col gap-2 pt-1">
          <label className="flex items-center gap-2 text-xs text-[var(--foreground)] cursor-pointer">
            <input
              type="checkbox"
              checked={removeDuplicates}
              onChange={(e) => setRemoveDuplicates(e.target.checked)}
              className="h-3.5 w-3.5 accent-[var(--primary)]"
            />
            <span>{t("inspector.removeDuplicates")}</span>
          </label>

          <label className="flex items-center gap-2 text-xs text-[var(--foreground)] cursor-pointer">
            <input
              type="checkbox"
              checked={preserveManual}
              onChange={(e) => setPreserveManual(e.target.checked)}
              className="h-3.5 w-3.5 accent-[var(--primary)]"
            />
            <span>{t("inspector.preserveManual")}</span>
          </label>
        </div>
      </div>

      <div className="border-t border-[var(--border)] p-3">
        {activeVideo &&
          (activeVideo.rangeStart !== null || activeVideo.rangeEnd !== null) && (
            <div className="mb-2 rounded-[4px] border border-[var(--border)] bg-[var(--background)] px-2 py-1.5 font-mono text-[11px]">
              <div className="text-[10px] font-sans text-[var(--muted-foreground)]">
                {t("inspector.activeRangeLabel")}
              </div>
              <div>
                {formatTimestamp(activeVideo.rangeStart ?? 0)} →{" "}
                {formatTimestamp(
                  activeVideo.rangeEnd ?? activeVideo.metadata.durationSeconds
                )}
              </div>
            </div>
          )}
        <Button className="w-full" disabled>
          {t("inspector.actionExtract")}
        </Button>
        <p className="mt-2 text-[11px] text-[var(--muted-foreground)]">
          {activeVideo ? t("inspector.stage3Hint") : t("inspector.noVideoHint")}
        </p>
      </div>
    </aside>
  );
}
