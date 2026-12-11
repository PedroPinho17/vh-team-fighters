"use client";

import type { ReactNode } from "react";
import { isPeopleCoachRole } from "@/lib/people-form";

/** Renders career / Percurso / Graduações / CV blocks only when Função = Treinador. */
export function PeopleCareerGate({
  role,
  children,
}: {
  role: string | null | undefined;
  children: ReactNode;
}) {
  if (!isPeopleCoachRole(role)) return null;
  return <div data-testid="people-career-sections">{children}</div>;
}
