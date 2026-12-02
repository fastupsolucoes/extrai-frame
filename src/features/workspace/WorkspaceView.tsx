import type { NavSection } from "@/components/layout/types";
import { AiContextWorkspace } from "@/features/ai-context/AiContextWorkspace";
import { ExportsWorkspace } from "@/features/exports/ExportsWorkspace";
import { ExtractionWorkspace } from "@/features/extraction/ExtractionWorkspace";
import { GalleryWorkspace } from "@/features/gallery/GalleryWorkspace";
import { MosaicsWorkspace } from "@/features/mosaics/MosaicsWorkspace";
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

  if (section === "mosaics") {
    return (
      <MosaicsWorkspace
        onGoToVideos={() => onSelectSection("videos")}
        onGoToExtract={() => onSelectSection("extract")}
        onGoToGallery={() => onSelectSection("gallery")}
      />
    );
  }

  return (
    <ExportsWorkspace
      onGoToVideos={() => onSelectSection("videos")}
      onGoToExtract={() => onSelectSection("extract")}
      onGoToAiContext={() => onSelectSection("aiContext")}
      onGoToMosaics={() => onSelectSection("mosaics")}
    />
  );
}
