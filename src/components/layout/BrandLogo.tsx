import { cn } from "@/lib/utils";

/**
 * Displays the official DIGIT innovations logo verbatim (no redraw/recolor).
 * Only place this component on white or light backgrounds.
 */
export function BrandLogo({
  className,
  height = 36,
}: {
  className?: string;
  height?: number;
}) {
  return (
    <img
      src="/digit-logo.png"
      alt="DIGIT innovations"
      style={{ height: `${height}px`, width: "auto" }}
      className={cn("select-none object-contain", className)}
    />
  );
}
