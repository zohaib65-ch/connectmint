import Image from "next/image";
import { cn } from "@/lib/utils";

type Variant = "full" | "icon" | "on-dark" | "icon-on-dark";

/** One source for each variant: the SVGs in public/brand (generated with the favicon and app icons). */
const SRC: Record<Variant, { src: string; width: number; height: number }> = {
  full: { src: "/brand/collabmint-logo.svg", width: 420, height: 130 },
  "on-dark": { src: "/brand/collabmint-logo-on-dark.svg", width: 420, height: 130 },
  icon: { src: "/brand/collabmint-icon.svg", width: 64, height: 64 },
  "icon-on-dark": { src: "/brand/collabmint-icon-on-dark.svg", width: 64, height: 64 },
};

/** CollabMint product logo. Camps keep their own logo; this is the product brand (auth, wizard, platform, footer). */
export function BrandLogo({ variant = "full", className }: { variant?: Variant; className?: string }) {
  const s = SRC[variant];
  return (
    <Image
      src={s.src}
      width={s.width}
      height={s.height}
      alt={variant.startsWith("icon") ? "CollabMint" : "CollabMint by Ellamintal"}
      unoptimized
      priority
      className={cn(variant.startsWith("icon") ? "size-8" : "h-10 w-auto", "shrink-0", className)}
    />
  );
}
