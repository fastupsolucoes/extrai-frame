import { useEffect, useState } from "react";
import { RefreshCw, ShieldCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import type { BinaryStatus, MediaToolsStatus } from "@/engine";
import type { SupportedLanguage } from "@/i18n";
import { type ThemeMode, usePreferences } from "@/stores/preferences-context";

interface SettingsViewProps {
  mediaStatus: MediaToolsStatus | null;
  checkingMedia: boolean;
  onRecheckMedia: () => void;
}

function BinaryRow({
  name,
  status,
  isBrowserRuntime,
}: {
  name: string;
  status: BinaryStatus | undefined;
  isBrowserRuntime: boolean;
}) {
  const { t } = useTranslation();

  const badgeVariant = isBrowserRuntime
    ? "warn"
    : status?.available
      ? "ok"
      : "error";

  const badgeLabel = isBrowserRuntime
    ? t("settings.mediaTools.statusUnavailableRuntime")
    : status?.available
      ? t("settings.mediaTools.statusReady")
      : t("settings.mediaTools.statusMissing");

  return (
    <div className="grid grid-cols-[110px_1fr] gap-y-1 border-b border-[var(--border)] py-2.5 last:border-b-0">
      <div className="flex items-start gap-2">
        <span className="font-mono text-xs font-semibold">{name}</span>
      </div>

      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <Badge variant={badgeVariant}>{badgeLabel}</Badge>
          {status && !isBrowserRuntime && (
            <span className="text-[11px] text-[var(--muted-foreground)]">
              {t("settings.mediaTools.sourceLabel")}:{" "}
              {t(`settings.mediaTools.sources.${status.source}`)}
            </span>
          )}
        </div>

        {status?.version && (
          <div className="font-mono text-[11px] text-[var(--muted-foreground)]">
            {t("settings.mediaTools.versionLabel")}: {status.version}
          </div>
        )}

        {status?.path && (
          <div className="break-all font-mono text-[11px] text-[var(--muted-foreground)]">
            {t("settings.mediaTools.resolvedPathLabel")}: {status.path}
          </div>
        )}
      </div>
    </div>
  );
}

export function SettingsView({
  mediaStatus,
  checkingMedia,
  onRecheckMedia,
}: SettingsViewProps) {
  const { t } = useTranslation();
  const {
    preferences,
    setTheme,
    setUiLanguage,
    setExportLanguage,
    setCustomMediaPaths,
  } = usePreferences();

  const [ffmpegDraft, setFfmpegDraft] = useState(preferences.customFfmpegPath);
  const [ffprobeDraft, setFfprobeDraft] = useState(
    preferences.customFfprobePath
  );

  useEffect(() => {
    setFfmpegDraft(preferences.customFfmpegPath);
    setFfprobeDraft(preferences.customFfprobePath);
  }, [preferences.customFfmpegPath, preferences.customFfprobePath]);

  const isBrowserRuntime = mediaStatus?.runtime === "browser";

  const themes: readonly { id: ThemeMode; labelKey: string }[] = [
    { id: "light", labelKey: "settings.appearance.light" },
    { id: "dark", labelKey: "settings.appearance.dark" },
    { id: "system", labelKey: "settings.appearance.system" },
  ];

  const handleSavePaths = (e: React.FormEvent) => {
    e.preventDefault();
    setCustomMediaPaths(ffmpegDraft, ffprobeDraft);
  };

  const handleClearPaths = () => {
    setFfmpegDraft("");
    setFfprobeDraft("");
    setCustomMediaPaths("", "");
  };

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-6">
      <header>
        <h1 className="text-base font-semibold tracking-tight">
          {t("settings.title")}
        </h1>
        <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
          {t("settings.subtitle")}
        </p>
      </header>

      <Separator />

      <section className="flex flex-col gap-3">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
          {t("settings.appearance.title")}
        </h2>

        <div className="flex items-center justify-between gap-4">
          <span className="text-xs font-medium">
            {t("settings.appearance.themeLabel")}
          </span>
          <div className="inline-flex rounded-[5px] border border-[var(--border)] bg-[var(--surface)] p-0.5">
            {themes.map((item) => {
              const active = preferences.theme === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTheme(item.id)}
                  aria-pressed={active}
                  className={`rounded-[4px] px-3 py-1 text-xs transition-colors cursor-pointer ${
                    active
                      ? "bg-[var(--primary)] font-medium text-[var(--primary-foreground)]"
                      : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                  }`}
                >
                  {t(item.labelKey)}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <Separator />

      <section className="flex flex-col gap-4">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
          {t("settings.language.title")}
        </h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="ui-language-select" className="text-xs font-medium">
              {t("settings.language.uiLabel")}
            </label>
            <select
              id="ui-language-select"
              value={preferences.uiLanguage}
              onChange={(e) =>
                setUiLanguage(e.target.value as SupportedLanguage)
              }
              className="h-8 rounded-[5px] border border-[var(--border)] bg-[var(--background)] px-2.5 text-xs text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--ring)]"
            >
              <option value="pt-BR">{t("settings.language.ptBR")}</option>
              <option value="en-US">{t("settings.language.enUS")}</option>
            </select>
            <p className="text-[11px] text-[var(--muted-foreground)]">
              {t("settings.language.uiHint")}
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="export-language-select"
              className="text-xs font-medium"
            >
              {t("settings.language.exportLabel")}
            </label>
            <select
              id="export-language-select"
              value={preferences.exportLanguage}
              onChange={(e) =>
                setExportLanguage(e.target.value as SupportedLanguage)
              }
              className="h-8 rounded-[5px] border border-[var(--border)] bg-[var(--background)] px-2.5 text-xs text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--ring)]"
            >
              <option value="pt-BR">{t("settings.language.ptBR")}</option>
              <option value="en-US">{t("settings.language.enUS")}</option>
            </select>
            <p className="text-[11px] text-[var(--muted-foreground)]">
              {t("settings.language.exportHint")}
            </p>
          </div>
        </div>
      </section>

      <Separator />

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
              {t("settings.mediaTools.title")}
            </h2>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              {t("settings.mediaTools.description")}
            </p>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={onRecheckMedia}
            disabled={checkingMedia}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${checkingMedia ? "animate-spin" : ""}`}
            />
            <span>
              {checkingMedia
                ? t("settings.mediaTools.checking")
                : t("settings.mediaTools.recheck")}
            </span>
          </Button>
        </div>

        {isBrowserRuntime && (
          <div className="rounded-[5px] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--muted-foreground)]">
            {t("settings.mediaTools.browserRuntimeNotice")}
          </div>
        )}

        <div className="rounded-[5px] border border-[var(--border)] bg-[var(--surface)] px-3">
          <BinaryRow
            name="ffmpeg"
            status={mediaStatus?.ffmpeg}
            isBrowserRuntime={isBrowserRuntime}
          />
          <BinaryRow
            name="ffprobe"
            status={mediaStatus?.ffprobe}
            isBrowserRuntime={isBrowserRuntime}
          />
        </div>

        <form onSubmit={handleSavePaths} className="mt-1 flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="custom-ffmpeg-path"
              className="text-xs font-medium"
            >
              {t("settings.mediaTools.ffmpegPathLabel")}
            </label>
            <Input
              id="custom-ffmpeg-path"
              value={ffmpegDraft}
              onChange={(e) => setFfmpegDraft(e.target.value)}
              placeholder={t("settings.mediaTools.pathPlaceholder")}
              className="font-mono"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="custom-ffprobe-path"
              className="text-xs font-medium"
            >
              {t("settings.mediaTools.ffprobePathLabel")}
            </label>
            <Input
              id="custom-ffprobe-path"
              value={ffprobeDraft}
              onChange={(e) => setFfprobeDraft(e.target.value)}
              placeholder={t("settings.mediaTools.pathPlaceholder")}
              className="font-mono"
            />
          </div>

          <div className="flex items-center gap-2">
            <Button type="submit" size="sm">
              {t("settings.mediaTools.savePaths")}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleClearPaths}
            >
              {t("settings.mediaTools.clearPaths")}
            </Button>
          </div>
        </form>
      </section>

      <Separator />

      <section className="flex items-start gap-2.5 text-xs text-[var(--muted-foreground)]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--foreground)]" />
        <div>
          <div className="font-medium text-[var(--foreground)]">
            {t("settings.privacy.title")}
          </div>
          <p className="mt-0.5">{t("settings.privacy.description")}</p>
        </div>
      </section>
    </div>
  );
}
