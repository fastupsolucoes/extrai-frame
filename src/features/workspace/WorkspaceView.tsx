import { Film, Wrench } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { NavSection } from "@/components/layout/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { SUPPORTED_VIDEO_EXTENSIONS } from "@/engine";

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
    return (
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3">
          <div>
            <h1 className="text-sm font-semibold tracking-tight">
              {t("workspace.videos.title")}
            </h1>
            <p className="text-xs text-[var(--muted-foreground)]">
              {t("workspace.videos.subtitle")}
            </p>
          </div>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center p-8">
          <div className="w-full max-w-xl rounded-[6px] border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[5px] border border-[var(--border)] bg-[var(--background)]">
                <Film className="h-4 w-4 text-[var(--foreground)]" />
              </div>

              <div className="flex flex-1 flex-col gap-2">
                <h2 className="text-sm font-semibold">
                  {t("workspace.videos.emptyTitle")}
                </h2>
                <p className="text-xs text-[var(--muted-foreground)]">
                  {t("workspace.videos.emptyDescription")}
                </p>

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[11px] text-[var(--muted-foreground)]">
                    {t("workspace.videos.supportedFormats")}:
                  </span>
                  {SUPPORTED_VIDEO_EXTENSIONS.map((ext) => (
                    <Badge key={ext} variant="outline" className="font-mono uppercase">
                      {ext}
                    </Badge>
                  ))}
                </div>
              </div>
            </div>

            <Separator className="my-4" />

            <div className="flex flex-col gap-1.5">
              <div className="text-[11px] font-medium uppercase tracking-wide text-[var(--muted-foreground)]">
                {t("workspace.workflow.heading")}
              </div>
              <ol className="flex flex-col gap-1 text-xs text-[var(--foreground)]">
                <li>{t("workspace.workflow.step1")}</li>
                <li>{t("workspace.workflow.step2")}</li>
                <li>{t("workspace.workflow.step3")}</li>
                <li>{t("workspace.workflow.step4")}</li>
                <li>{t("workspace.workflow.step5")}</li>
              </ol>
            </div>

            <Separator className="my-4" />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[11px] text-[var(--muted-foreground)]">
                {t("workspace.videos.stageNotice")}
              </p>
              <Button variant="outline" size="sm" onClick={onOpenSettings}>
                <Wrench className="h-3.5 w-3.5" />
                <span>{t("workspace.videos.openSettingsCta")}</span>
              </Button>
            </div>
          </div>
        </div>
      </div>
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
