import { useTranslation } from "react-i18next";
import type { NavSection } from "@/components/layout/types";
import { VideosWorkspace } from "@/features/videos/VideosWorkspace";

interface WorkspaceViewProps {
  section: Exclude<NavSection, "settings">;
  onOpenSettings: () => void;
}

export function WorkspaceView({
  section,
  onOpenSettings,
}: WorkspaceViewProps) {
  const { t } = useTranslation();

  if (section === "videos") {
    return <VideosWorkspace onOpenSettings={onOpenSettings} />;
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
