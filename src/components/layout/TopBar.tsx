import {
  CircleHelp,
  Film,
  FolderPlus,
  Moon,
  PanelLeft,
  PanelRight,
  Pause,
  Play,
  Settings,
  Square,
  Sun,
  Video,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { ScreenRecordingStatus } from "@/engine";
import { cn } from "@/lib/utils";
import { usePreferences } from "@/stores/preferences-context";

interface TopBarProps {
  sidebarOpen: boolean;
  inspectorOpen: boolean;
  recordingStatus: ScreenRecordingStatus;
  recordingBusy: boolean;
  onToggleSidebar: () => void;
  onToggleInspector: () => void;
  onOpenSettings: () => void;
  onOpenHelp: () => void;
  onImportVideo: () => void;
  onOpenRecorder: () => void;
  onPauseOrResumeRecording: () => void;
  onStopRecording: () => void;
}

function formatTopBarClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function TopBar({
  sidebarOpen,
  inspectorOpen,
  recordingStatus,
  recordingBusy,
  onToggleSidebar,
  onToggleInspector,
  onOpenSettings,
  onOpenHelp,
  onImportVideo,
  onOpenRecorder,
  onPauseOrResumeRecording,
  onStopRecording,
}: TopBarProps) {
  const { t } = useTranslation();
  const { preferences, resolvedTheme, toggleLightDark, setUiLanguage } =
    usePreferences();

  const nextLanguage = preferences.uiLanguage === "pt-BR" ? "en-US" : "pt-BR";

  return (
    <header className="flex h-11 shrink-0 items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-3 select-none">
      <div className="flex items-center gap-2.5">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("topbar.toggleSidebar")}
              aria-pressed={sidebarOpen}
              onClick={onToggleSidebar}
            >
              <PanelLeft className="h-4 w-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{t("topbar.toggleSidebar")}</TooltipContent>
        </Tooltip>

        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-[4px] border border-[var(--border-strong)] bg-[var(--primary)] text-[var(--primary-foreground)]">
            <Film className="h-3.5 w-3.5" />
          </div>
          <span className="text-xs font-semibold tracking-tight">
            {t("app.name")}
          </span>
          <span className="hidden text-xs text-[var(--muted-foreground)] md:inline">
            {t("app.slogan")}
          </span>
          <Badge variant="neutral" className="hidden sm:inline-flex">
            {t("app.offlineBadge")}
          </Badge>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <Button variant="default" size="sm" onClick={onImportVideo}>
          <FolderPlus className="h-3.5 w-3.5" />
          <span>{t("topbar.importVideo")}</span>
        </Button>

        {recordingStatus.state !== "idle" ? (
          <div
            data-testid="topbar-recording-pill"
            className="flex items-center gap-1 rounded-[5px] border border-[var(--border-strong)] bg-[var(--background)] px-2 py-0.5"
          >
            <button
              type="button"
              onClick={onOpenRecorder}
              className="flex items-center gap-1.5 text-xs font-medium"
            >
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  recordingStatus.state === "recording"
                    ? "animate-pulse bg-red-500"
                    : "bg-[var(--status-warn)]"
                )}
              />
              <span className="font-mono text-[11px] font-semibold tabular-nums">
                {formatTopBarClock(recordingStatus.elapsedMs)}
              </span>
            </button>
            <Button
              variant="ghost"
              size="icon"
              disabled={recordingBusy}
              aria-label={
                recordingStatus.state === "recording"
                  ? t("recording.actions.pause")
                  : t("recording.actions.resume")
              }
              onClick={onPauseOrResumeRecording}
              className="h-6 w-6"
            >
              {recordingStatus.state === "recording" ? (
                <Pause className="h-3 w-3" />
              ) : (
                <Play className="h-3 w-3" />
              )}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              disabled={recordingBusy}
              aria-label={t("recording.actions.stopAndImport")}
              onClick={onStopRecording}
              className="h-6 w-6"
            >
              <Square className="h-3 w-3" />
            </Button>
          </div>
        ) : (
          <Button variant="outline" size="sm" onClick={onOpenRecorder}>
            <Video className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t("topbar.recordScreen")}</span>
          </Button>
        )}

        <Separator orientation="vertical" className="mx-1 h-4" />

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="font-mono text-[11px]"
              aria-label={t("topbar.languageQuickSwitch")}
              onClick={() => setUiLanguage(nextLanguage)}
            >
              {preferences.uiLanguage}
            </Button>
          </TooltipTrigger>
          <TooltipContent>{t("topbar.languageQuickSwitch")}</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("topbar.switchTheme")}
              onClick={toggleLightDark}
            >
              {resolvedTheme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent>{t("topbar.switchTheme")}</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("topbar.settings")}
              onClick={onOpenSettings}
            >
              <Settings className="h-4 w-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{t("topbar.settings")}</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("topbar.help")}
              onClick={onOpenHelp}
            >
              <CircleHelp className="h-4 w-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{t("topbar.help")}</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("topbar.toggleInspector")}
              aria-pressed={inspectorOpen}
              onClick={onToggleInspector}
            >
              <PanelRight className="h-4 w-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{t("topbar.toggleInspector")}</TooltipContent>
        </Tooltip>
      </div>
    </header>
  );
}
