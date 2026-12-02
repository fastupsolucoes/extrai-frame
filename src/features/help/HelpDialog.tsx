import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";

interface HelpDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const SHORTCUTS = [
  { keys: "Ctrl + B", labelKey: "help.shortcutSidebar" },
  { keys: "Ctrl + I", labelKey: "help.shortcutInspector" },
  { keys: "Ctrl + ,", labelKey: "help.shortcutSettings" },
  { keys: "Ctrl + Shift + T", labelKey: "help.shortcutTheme" },
  { keys: "Space", labelKey: "help.shortcutPlayPause" },
  { keys: ", / .", labelKey: "help.shortcutStepFrame" },
  { keys: "I / O", labelKey: "help.shortcutRange" },
  { keys: "C", labelKey: "help.shortcutCapture" },
] as const;

export function HelpDialog({ open, onOpenChange }: HelpDialogProps) {
  const { t } = useTranslation();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t("help.close")}>
        <DialogTitle>{t("help.title")}</DialogTitle>
        <DialogDescription>{t("help.description")}</DialogDescription>

        <Separator className="my-3.5" />

        <div className="flex flex-col gap-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
            {t("help.shortcutsTitle")}
          </h3>
          <div className="flex flex-col gap-1.5">
            {SHORTCUTS.map((item) => (
              <div
                key={item.keys}
                className="flex items-center justify-between text-xs"
              >
                <span className="text-[var(--foreground)]">
                  {t(item.labelKey)}
                </span>
                <kbd className="rounded-[4px] border border-[var(--border-strong)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[11px]">
                  {item.keys}
                </kbd>
              </div>
            ))}
          </div>
        </div>

        <Separator className="my-3.5" />

        <div className="flex flex-col gap-1">
          <h3 className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
            {t("help.aboutTitle")}
          </h3>
          <p className="text-xs text-[var(--muted-foreground)]">
            {t("help.aboutBody")}
          </p>
        </div>

        <div className="mt-4 flex justify-end">
          <DialogClose asChild>
            <Button variant="secondary" size="sm">
              {t("help.close")}
            </Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
