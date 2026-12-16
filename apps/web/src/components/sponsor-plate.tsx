import { MediaImage } from "@/components/ui/media-image";
import { SPONSOR_PLATE_CLASS } from "@/lib/sponsors-public";
import type { PublicSponsor } from "@/lib/site-content";
import { cn, mediaUrl } from "@/lib/utils";

/** Plate heights used on the site (px): homepage 120 / 72, page 170 / 110 / 72. */
export type SponsorPlateHeight = 72 | 110 | 120 | 170;

const HEIGHT_CLASS: Record<SponsorPlateHeight, string> = {
  72: "h-[72px]",
  110: "h-[110px]",
  120: "h-[120px]",
  170: "h-[170px]",
};

/** Logo box inside the plate (leaves the plate's padding around the logo). */
const LOGO_BOX_CLASS: Record<SponsorPlateHeight, string> = {
  72: "h-10",
  110: "h-[72px]",
  120: "h-20",
  170: "h-[120px]",
};

type Props = {
  sponsor: PublicSponsor;
  height: SponsorPlateHeight;
  className?: string;
  /** Small tier label in the plate's corner (homepage «Ouro»). */
  badge?: string;
};

/**
 * A sponsor's logo in colour on a light plate (#F4F1EA, 10px radius), object-contain so
 * every logo keeps its shape. Without a logo, the name is written on the plate instead.
 */
export function SponsorPlate({ sponsor, height, className, badge }: Props) {
  const logo = mediaUrl(sponsor.logoUrl);
  return (
    <div
      className={cn(SPONSOR_PLATE_CLASS, "relative w-full", HEIGHT_CLASS[height], className)}
      data-testid="sponsor-plate"
      data-height={height}
    >
      {badge ? (
        <span className="absolute left-3 top-3 rounded-full bg-[#F6E7B8] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-[#7A5A12]">
          {badge}
        </span>
      ) : null}
      {logo ? (
        <span className={cn("relative block w-full", LOGO_BOX_CLASS[height])}>
          <MediaImage
            src={logo}
            alt={sponsor.name}
            fill
            sizes="(min-width: 1024px) 400px, 50vw"
            className="object-contain"
          />
        </span>
      ) : (
        <span className="font-display text-xl tracking-wide text-ink">{sponsor.name}</span>
      )}
    </div>
  );
}
