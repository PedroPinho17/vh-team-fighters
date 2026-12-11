import {
  Crosshair,
  Dumbbell,
  Flame,
  Heart,
  Medal,
  Shield,
  Sparkles,
  Trophy,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
  CLUB_PILLAR_ICONS,
  resolveClubPillarIcon,
  type ClubPillarIcon,
} from "@vh/shared";

/** Static map — never import Lucide by user string. */
export const CLUB_PILLAR_ICON_MAP: Record<ClubPillarIcon, LucideIcon> = {
  crosshair: Crosshair,
  sparkles: Sparkles,
  shield: Shield,
  dumbbell: Dumbbell,
  flame: Flame,
  heart: Heart,
  trophy: Trophy,
  users: Users,
  medal: Medal,
};

export const CLUB_PILLAR_ICON_LABELS_PT: Record<ClubPillarIcon, string> = {
  crosshair: "Mira",
  sparkles: "Brilho",
  shield: "Escudo",
  dumbbell: "Haltere",
  flame: "Chama",
  heart: "Coração",
  trophy: "Troféu",
  users: "Pessoas",
  medal: "Medalha",
};

export function ClubPillarIconView({
  name,
  slotIndex = 0,
  className,
}: {
  name: string | null | undefined;
  slotIndex?: number;
  className?: string;
}) {
  const resolved = resolveClubPillarIcon(name, slotIndex);
  const Icon = CLUB_PILLAR_ICON_MAP[resolved];
  return <Icon className={className} aria-hidden strokeWidth={1.75} />;
}

export { CLUB_PILLAR_ICONS };
