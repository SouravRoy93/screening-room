// The one header every page uses: where you are, and what you can do here.
import type { ReactNode } from "react";
import { useLocation } from "wouter";
import { ChevronLeft, Search } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { openPalette } from "@/components/command-palette";

export function PageHead({ title, back, children }: {
  title?: string;
  /** Detail pages say where Back goes. */
  back?: { label: string; href: string };
  children?: ReactNode;
}) {
  const [, nav] = useLocation();
  const { user } = useAuth();
  return (
    <header className="ph">
      <div className="ph-in">
        {back && (
          <button className="ph-back" onClick={() => nav(back.href)}>
            <ChevronLeft size={18} strokeWidth={1.5} aria-hidden /> {back.label}
          </button>
        )}
        {title && <h1 className="ph-title">{title}</h1>}
        <div className="ph-actions">
          {children}
          {user && (
            <button className="icon-btn ph-search" onClick={openPalette} aria-label="Search">
              <Search size={18} strokeWidth={1.5} aria-hidden />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
