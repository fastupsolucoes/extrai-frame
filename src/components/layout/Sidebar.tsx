import {
  Download,
  Film,
  Grid2x2,
  Images,
  Scissors,
  Settings,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import type { NavSection } from "@/components/layout/types";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
}

interface NavItem {
  id: NavSection;
  labelKey: string;
  icon: LucideIcon;
  featured?: boolean;
}

const WORKFLOW_ITEMS: readonly NavItem[] = [
  { id: "videos", labelKey: "nav.videos", icon: Film },
  { id: "extract", labelKey: "nav.extract", icon: Scissors },
  { id: "gallery", labelKey: "nav.gallery", icon: Images },
  {
    id: "aiContext",
    labelKey: "nav.aiContext",
    icon: Sparkles,
    featured: true,
  },
  { id: "mosaics", labelKey: "nav.mosaics", icon: Grid2x2 },
  { id: "exports", labelKey: "nav.exports", icon: Download },
];

export function Sidebar({ activeSection, onSelectSection }: SidebarProps) {
  const { t } = useTranslation();

  return (
    <aside
      aria-label={t("nav.sectionWorkflow")}
      className="flex w-52 shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)] p-2 select-none"
    >
      <div className="px-2 py-1.5 text-[11px] font-medium tracking-wide text-[var(--muted-foreground)] uppercase">
        {t("nav.sectionWorkflow")}
      </div>

      <nav className="flex flex-1 flex-col gap-0.5">
        {WORKFLOW_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex h-8 w-full items-center gap-2 rounded-[5px] px-2.5 text-left text-xs transition-colors cursor-pointer",
                isActive
                  ? "bg-[var(--primary)] font-medium text-[var(--primary-foreground)]"
                  : "text-[var(--foreground)] hover:bg-[var(--accent)]"
              )}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{t(item.labelKey)}</span>
              {item.featured && !isActive && (
                <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[var(--foreground)]/50" />
              )}
            </button>
          );
        })}
      </nav>

      <Separator className="my-2" />

      <div className="px-2 py-1 text-[11px] font-medium tracking-wide text-[var(--muted-foreground)] uppercase">
        {t("nav.sectionSystem")}
      </div>

      <button
        type="button"
        onClick={() => onSelectSection("settings")}
        aria-current={activeSection === "settings" ? "page" : undefined}
        className={cn(
          "flex h-8 w-full items-center gap-2 rounded-[5px] px-2.5 text-left text-xs transition-colors cursor-pointer",
          activeSection === "settings"
            ? "bg-[var(--primary)] font-medium text-[var(--primary-foreground)]"
            : "text-[var(--foreground)] hover:bg-[var(--accent)]"
        )}
      >
        <Settings className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{t("nav.settings")}</span>
      </button>
    </aside>
  );
}
