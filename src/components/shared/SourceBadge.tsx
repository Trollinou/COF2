import type React from "react";
import { getExtensionMeta } from "../../config/sourceBooks";
import type { BookSource } from "../../types/cof2";

interface SourceBadgeProps {
  source: BookSource | "atlas";
  size?: "sm" | "md";
  className?: string;
}

const SIZE_CLASSES: Record<"sm" | "md", string> = {
  sm: "text-[9px] px-1.5 py-0.5 rounded-sm border font-mono shrink-0",
  md: "text-[10px] px-2 py-0.5 rounded-sm border font-mono shrink-0",
};

export const SourceBadge: React.FC<SourceBadgeProps> = ({
  source,
  size = "sm",
  className = "",
}) => {
  if (source === "base") {
    return null;
  }

  if (source === "atlas") {
    return (
      <span
        className={`${SIZE_CLASSES[size]} bg-sky-950/90 text-sky-300 border-sky-800 ${className}`.trim()}
      >
        Atlas
      </span>
    );
  }

  const meta = getExtensionMeta(source);
  if (!meta) {
    return null;
  }

  return (
    <span
      className={`${SIZE_CLASSES[size]} ${meta.badgeClass} ${className}`.trim()}
    >
      {meta.label}
    </span>
  );
};
