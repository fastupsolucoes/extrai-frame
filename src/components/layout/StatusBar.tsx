import { useTranslation } from "react-i18next";
import { Separator } from "@/components/ui/separator";
import type { MediaToolsStatus } from "@/engine";
import { usePreferences } from "@/stores/preferences-context";

interface StatusBarProps {
  mediaStatus: MediaToolsStatus | null;
  checkingMedia: boolean;
  videosCount: number;
  framesCount: number;
  onClickMediaStatus: () => void;
}

export function StatusBar({
  mediaStatus,
  checkingMedia,
  videosCount,
  framesCount,
  onClickMediaStatus,
}: StatusBarProps) {
  const { t } = useTranslation();
  const { preferences } = usePreferences();

  let statusLabel = t("statusbar.toolsChecking");
  let dotColor = "bg-[var(--muted-foreground)]";

  if (!checkingMedia && mediaStatus) {
    if (mediaStatus.runtime === "browser") {
      statusLabel = t("statusbar.toolsBrowserOnly");
      dotColor = "bg-[var(--status-warn)]";
    } else if (mediaStatus.ffmpeg.available && mediaStatus.ffprobe.available) {
      statusLabel = t("statusbar.toolsReady");
      dotColor = "bg-[var(--status-ok)]";
    } else {
      statusLabel = t("statusbar.toolsMissing");
      dotColor = "bg-[var(--status-error)]";
    }
  }

  return (
    <footer className="flex h-7 shrink-0 items-center justify-between border-t border-[var(--border)] bg-[var(--surface)] px-3 text-[11px] text-[var(--muted-foreground)] select-none">
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={onClickMediaStatus}
          className="inline-flex items-center gap-1.5 text-[var(--foreground)] hover:underline cursor-pointer"
        >
          <span className={`h-2 w-2 rounded-full ${dotColor}`} />
          <span>{statusLabel}</span>
        </button>

        <Separator orientation="vertical" className="h-3" />

        <span>
          {mediaStatus?.runtime === "tauri"
            ? t("statusbar.runtimeDesktop")
            : t("statusbar.runtimeBrowser")}
        </span>
      </div>

      <div className="flex items-center gap-2.5 font-mono">
        <span>{t("statusbar.videosCount", { count: videosCount })}</span>
        <Separator orientation="vertical" className="h-3" />
        <span>{t("statusbar.framesCount", { count: framesCount })}</span>
        <Separator orientation="vertical" className="h-3" />
        <span>
          {t("statusbar.exportLang", { lang: preferences.exportLanguage })}
        </span>
      </div>
    </footer>
  );
}
