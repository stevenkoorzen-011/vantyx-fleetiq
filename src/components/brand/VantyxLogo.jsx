import { Image } from "@/components/ui/image";
import { cn } from "@/lib/utils";

export const VANTYX_LOGO_URL =
  "https://base44.app/api/apps/6b1f75d3cd0da790926c2e0d/files/mp/public/6b1f75d3cd0da790926c2e0d/f6122c4737746f3297e8b596877e2a27_vantyx-systems-logo.png";

/**
 * The official Vantyx Systems lockup, framed as a brand plate so the artwork's
 * dark background reads as intentional on the command-centre surfaces.
 */
export default function VantyxLogo({ width = 240, plate = true, className = "" }) {
  return (
    <span
      className={cn(
        "inline-block overflow-hidden",
        plate && "rounded-xl ring-1 ring-white/10 shadow-[0_24px_50px_-30px_rgba(0,0,0,0.95)]",
        className
      )}
      style={{ width }}
    >
      <Image src={VANTYX_LOGO_URL} alt="Vantyx Systems" fittingType="fit" className="block h-auto w-full" />
    </span>
  );
}