import { useCallback, useEffect, useState } from "react";
import { Upload } from "lucide-react";
import { useTranslation } from "react-i18next";
import { InspectorPanel } from "@/components/layout/InspectorPanel";
import { Sidebar } from "@/components/layout/Sidebar";
import { StatusBar } from "@/components/layout/StatusBar";
import { TopBar } from "@/components/layout/TopBar";
import type { NavSection } from "@/components/layout/types";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  processingEngine,
  type MediaToolsStatus,
  type ProcessingEngine,
} from "@/engine";
import { HelpDialog } from "@/features/help/HelpDialog";
import { SettingsView } from "@/features/settings/SettingsView";
import { WorkspaceView } from "@/features/workspace/WorkspaceView";
import { PreferencesProvider } from "@/stores/preferences";
import { usePreferences } from "@/stores/preferences-context";
import { SessionProvider } from "@/stores/session";
import { useSession } from "@/stores/session-context";

interface AppShellProps {
  engine: ProcessingEngine;
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
}

function AppShell({
  engine,
  activeSection,
  onSelectSection,
}: AppShellProps) {
  const { t } = useTranslation();
  const { preferences, toggleLightDark } = usePreferences();
  const {
    videos,
    frames,
    isDraggingFiles,
    pickAndImportVideos,
  } = useSession();

  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(true);
  const [helpOpen, setHelpOpen] = useState<boolean>(false);
  const [mediaStatus, setMediaStatus] = useState<MediaToolsStatus | null>(null);
  const [checkingMedia, setCheckingMedia] = useState<boolean>(false);

  const checkMedia = useCallback(async () => {
    setCheckingMedia(true);
    try {
      const status = await engine.checkMediaTools({
        ffmpegPath: preferences.customFfmpegPath || null,
        ffprobePath: preferences.customFfprobePath || null,
      });
      setMediaStatus(status);
    } catch {
      setMediaStatus({
        runtime: engine.runtime,
        ffmpeg: {
          available: false,
          source: "none",
          path: null,
          version: null,
          error: "CHECK_FAILED",
        },
        ffprobe: {
          available: false,
          source: "none",
          path: null,
          version: null,
          error: "CHECK_FAILED",
        },
      });
    } finally {
      setCheckingMedia(false);
    }
  }, [engine, preferences.customFfmpegPath, preferences.customFfprobePath]);

  useEffect(() => {
    void checkMedia();
  }, [checkMedia]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      const key = event.key.toLowerCase();

      if (key === "b" && !event.shiftKey) {
        event.preventDefault();
        setSidebarOpen((prev) => !prev);
      } else if (key === "i" && !event.shiftKey) {
        event.preventDefault();
        setInspectorOpen((prev) => !prev);
      } else if (key === "," && !event.shiftKey) {
        event.preventDefault();
        onSelectSection("settings");
      } else if (key === "t" && event.shiftKey) {
        event.preventDefault();
        toggleLightDark();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onSelectSection, toggleLightDark]);

  const handleTopBarImport = () => {
    onSelectSection("videos");
    void pickAndImportVideos();
  };

  return (
    <TooltipProvider delayDuration={350}>
      <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-[var(--background)] text-[var(--foreground)]">
        <TopBar
          sidebarOpen={sidebarOpen}
          inspectorOpen={inspectorOpen}
          onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
          onToggleInspector={() => setInspectorOpen((prev) => !prev)}
          onOpenSettings={() => onSelectSection("settings")}
          onOpenHelp={() => setHelpOpen(true)}
          onImportVideo={handleTopBarImport}
        />

        <div className="flex min-h-0 flex-1 overflow-hidden">
          {sidebarOpen && (
            <Sidebar
              activeSection={activeSection}
              onSelectSection={onSelectSection}
            />
          )}

          <main className="min-w-0 flex-1 overflow-hidden bg-[var(--background)]">
            {activeSection === "settings" ? (
              <div className="h-full overflow-y-auto">
                <SettingsView
                  mediaStatus={mediaStatus}
                  checkingMedia={checkingMedia}
                  onRecheckMedia={() => void checkMedia()}
                />
              </div>
            ) : (
              <WorkspaceView
                section={activeSection}
                onOpenSettings={() => onSelectSection("settings")}
              />
            )}
          </main>

          {inspectorOpen && activeSection !== "settings" && <InspectorPanel />}
        </div>

        <StatusBar
          mediaStatus={mediaStatus}
          checkingMedia={checkingMedia}
          videosCount={videos.length}
          framesCount={frames.length}
          onClickMediaStatus={() => onSelectSection("settings")}
        />

        <HelpDialog open={helpOpen} onOpenChange={setHelpOpen} />

        {isDraggingFiles && (
          <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-black/60">
            <div className="flex flex-col items-center gap-2 rounded-[6px] border border-[var(--border-strong)] bg-[var(--background)] px-8 py-6 text-center shadow-lg">
              <Upload className="h-6 w-6 text-[var(--foreground)]" />
              <div className="text-sm font-semibold">
                {t("videos.dropOverlayTitle")}
              </div>
              <p className="text-xs text-[var(--muted-foreground)]">
                {t("videos.dropOverlaySubtitle")}
              </p>
            </div>
          </div>
        )}
      </div>
    </TooltipProvider>
  );
}

function AppContainer({ engine }: { engine: ProcessingEngine }) {
  const [activeSection, setActiveSection] = useState<NavSection>("videos");

  const handleVideosImported = useCallback(() => {
    setActiveSection("videos");
  }, []);

  return (
    <SessionProvider engine={engine} onVideosImported={handleVideosImported}>
      <AppShell
        engine={engine}
        activeSection={activeSection}
        onSelectSection={setActiveSection}
      />
    </SessionProvider>
  );
}

export function App({ engine = processingEngine }: { engine?: ProcessingEngine }) {
  return (
    <PreferencesProvider>
      <AppContainer engine={engine} />
    </PreferencesProvider>
  );
}
