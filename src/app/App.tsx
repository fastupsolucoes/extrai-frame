import { useCallback, useEffect, useState } from "react";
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

interface AppShellProps {
  engine: ProcessingEngine;
}

function AppShell({ engine }: AppShellProps) {
  const { preferences, toggleLightDark } = usePreferences();
  const [activeSection, setActiveSection] = useState<NavSection>("videos");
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
        setActiveSection("settings");
      } else if (key === "t" && event.shiftKey) {
        event.preventDefault();
        toggleLightDark();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleLightDark]);

  return (
    <TooltipProvider delayDuration={350}>
      <div className="flex h-screen w-screen flex-col overflow-hidden bg-[var(--background)] text-[var(--foreground)]">
        <TopBar
          sidebarOpen={sidebarOpen}
          inspectorOpen={inspectorOpen}
          onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
          onToggleInspector={() => setInspectorOpen((prev) => !prev)}
          onOpenSettings={() => setActiveSection("settings")}
          onOpenHelp={() => setHelpOpen(true)}
          onSelectVideos={() => setActiveSection("videos")}
        />

        <div className="flex min-h-0 flex-1 overflow-hidden">
          {sidebarOpen && (
            <Sidebar
              activeSection={activeSection}
              onSelectSection={setActiveSection}
            />
          )}

          <main className="min-w-0 flex-1 overflow-y-auto bg-[var(--background)]">
            {activeSection === "settings" ? (
              <SettingsView
                mediaStatus={mediaStatus}
                checkingMedia={checkingMedia}
                onRecheckMedia={() => void checkMedia()}
              />
            ) : (
              <WorkspaceView
                section={activeSection}
                onOpenSettings={() => setActiveSection("settings")}
              />
            )}
          </main>

          {inspectorOpen && activeSection !== "settings" && <InspectorPanel />}
        </div>

        <StatusBar
          mediaStatus={mediaStatus}
          checkingMedia={checkingMedia}
          videosCount={0}
          framesCount={0}
          onClickMediaStatus={() => setActiveSection("settings")}
        />

        <HelpDialog open={helpOpen} onOpenChange={setHelpOpen} />
      </div>
    </TooltipProvider>
  );
}

export function App({ engine = processingEngine }: { engine?: ProcessingEngine }) {
  return (
    <PreferencesProvider>
      <AppShell engine={engine} />
    </PreferencesProvider>
  );
}
