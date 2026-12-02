import { useTranslation } from "react-i18next";
import type { NavSection } from "@/components/layout/types";
import { AiContextWorkspace } from "@/features/ai-context/AiContextWorkspace";
import { ExtractionWorkspace } from "@/features/extraction/ExtractionWorkspace";
import { GalleryWorkspace } from "@/features/gallery/GalleryWorkspace";
import { VideosWorkspace } from "@/features/videos/VideosWorkspace";

interface WorkspaceViewProps {
  section: Exclude<NavSection, "settings">;
  onOpenSettings: () => void;
  onSelectSection: (section: NavSection) => void;
  onRequestStartExtraction: () => void;
}

export function WorkspaceView({
  section,
  onOpenSettings,
  onSelectSection,
  onRequestStartExtraction,
}: WorkspaceViewProps) {
  const { t } = useTranslation();

  if (section === "videos") {
    return <VideosWorkspace onOpenSettings={onOpenSettings} />;
  }

  if (section === "extract") {
    return (
      <ExtractionWorkspace
        onGoToVideos={() => onSelectSection("videos")}
        onRequestStartExtraction={onRequestStartExtraction}
      />
    );
  }

  if (section === "gallery") {
    return (
      <GalleryWorkspace
        onGoToVideos={() => onSelectSection("videos")}
        onGoToExtract={() => onSelectSection("extract")}
      />
    );
  }

  if (section === "aiContext") {
    return (
      <AiContextWorkspace
        onGoToVideos={() => onSelectSection("videos")}
        onGoToExtract={() => onSelectSection("extract")}
        onGoToGallery={() => onSelectSection("gallery")}
      />
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-[var(--border)] px-5 py-3">
        <h1 className="text-sm font-semibold tracking-tight">
          {t(`workspace.${section}.title`)}
        </h1>
        <p className="text-xs text-[var(--muted-foreground)]">
          {t(`workspace.${section}.subtitle`)}
        </p>
      </div>

      <div className="flex flex-1 items-center justify-center p-8">
        <div className="max-w-lg rounded-[6px] border border-[var(--border)] bg-[var(--surface)] p-5">
          <p className="text-xs text-[var(--foreground)]">
            {t(`workspace.${section}.stageNotice`)}
          </p>
        </div>
      </div>
    </div>
  );
}
