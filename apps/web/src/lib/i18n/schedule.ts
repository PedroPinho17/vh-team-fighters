import type { PublicLocale } from "../locale";
import { localize, pack } from "./pack";

/** Weekday names and the public schedule page. */
export const SCHEDULE_COPY = {
  weekdays: {
    MONDAY: pack("Segunda", "Monday", "Lunes", "Lundi"),
    TUESDAY: pack("Terça", "Tuesday", "Martes", "Mardi"),
    WEDNESDAY: pack("Quarta", "Wednesday", "Miércoles", "Mercredi"),
    THURSDAY: pack("Quinta", "Thursday", "Jueves", "Jeudi"),
    FRIDAY: pack("Sexta", "Friday", "Viernes", "Vendredi"),
    SATURDAY: pack("Sábado", "Saturday", "Sábado", "Samedi"),
    SUNDAY: pack("Domingo", "Sunday", "Domingo", "Dimanche"),
  },
  weekdaysShort: {
    MONDAY: pack("Seg", "Mon", "Lun", "Lun"),
    TUESDAY: pack("Ter", "Tue", "Mar", "Mar"),
    WEDNESDAY: pack("Qua", "Wed", "Mié", "Mer"),
    THURSDAY: pack("Qui", "Thu", "Jue", "Jeu"),
    FRIDAY: pack("Sex", "Fri", "Vie", "Ven"),
    SATURDAY: pack("Sáb", "Sat", "Sáb", "Sam"),
    SUNDAY: pack("Dom", "Sun", "Dom", "Dim"),
  },
  schedule: {
    title: pack("Horários", "Schedule", "Horarios", "Horaires"),
    intro: pack(
      "Treinos semanais da VH Team Fighters.",
      "Weekly training at VH Team Fighters.",
      "Entrenamientos semanales de VH Team Fighters.",
      "Entraînements hebdomadaires de VH Team Fighters.",
    ),
    empty: pack(
      "Horários em atualização. Contacta-nos para saberes as próximas sessões.",
      "The schedule is being updated. Contact us for the next sessions.",
      "Estamos actualizando los horarios. Contáctanos para las próximas sesiones.",
      "Les horaires sont en cours de mise à jour. Contacte-nous pour les prochaines séances.",
    ),
    day: pack("Dia", "Day", "Día", "Jour"),
    time: pack("Hora", "Time", "Hora", "Heure"),
    modality: pack("Modalidade", "Class", "Modalidad", "Discipline"),
    level: pack("Nível", "Level", "Nivel", "Niveau"),
    filterAll: pack("Todas", "All", "Todas", "Toutes"),
    closed: pack("Encerrado", "Closed", "Cerrado", "Fermé"),
    specialHours: pack(
      "Horário especial",
      "Special hours",
      "Horario especial",
      "Horaires spéciaux",
    ),
    noClasses: pack(
      "Sem aulas neste dia.",
      "No classes on this day.",
      "Sin clases este día.",
      "Pas de cours ce jour-là.",
    ),
    upcomingNotice: pack(
      "Em breve: {title} ({date})",
      "Coming up: {title} ({date})",
      "Próximamente: {title} ({date})",
      "À venir : {title} ({date})",
    ),
    dayPickerLabel: pack(
      "Dia da semana",
      "Day of the week",
      "Día de la semana",
      "Jour de la semaine",
    ),
    /** Joiner for compact day ranges (Seg a Sex / Mon–Fri / Lun a Vie / Lun à Ven). */
    dayRangeJoiner: pack("{start} a {end}", "{start}–{end}", "{start} a {end}", "{start} à {end}"),
    allLevels: pack(
      "Todos os níveis",
      "All levels",
      "Todos los niveles",
      "Tous les niveaux",
    ),
    nextTraining: pack("Próximo treino", "Next session", "Próximo entreno", "Prochaine séance"),
    nextTrainingEmpty: pack(
      "Sem treinos agendados de momento.",
      "No sessions scheduled right now.",
      "No hay entrenos programados por ahora.",
      "Aucune séance prévue pour le moment.",
    ),
    nextTrainingLine: pack(
      "{when} · {time} — {modalities}",
      "{when} · {time} — {modalities}",
      "{when} · {time} — {modalities}",
      "{when} · {time} — {modalities}",
    ),
    modalitySummary: pack(
      "Resumo por modalidade",
      "Summary by class",
      "Resumen por modalidad",
      "Résumé par discipline",
    ),
    modalitySummaryLink: pack(
      "Ver modalidades",
      "See classes",
      "Ver modalidades",
      "Voir les disciplines",
    ),
    enrollLink: pack("Inscreve-te", "Join us", "Apúntate", "Inscris-toi"),
    viewWeek: pack("Semana", "Week", "Semana", "Semaine"),
    viewByModality: pack("Por modalidade", "By class", "Por modalidad", "Par discipline"),
    viewToggleLabel: pack(
      "Vista do horário",
      "Schedule view",
      "Vista del horario",
      "Vue de l'horaire",
    ),
    tryToday: pack("Experimentar hoje", "Try today", "Probar hoy", "Essayer aujourd'hui"),
    nextTrainingToday: pack(
      "Próximo treino · Hoje",
      "Next session · Today",
      "Próximo entreno · Hoy",
      "Prochaine séance · Aujourd'hui",
    ),
    fitnessTitle: pack("Fitness", "Fitness", "Fitness", "Fitness"),
    fitnessIntro: pack(
      "Modalidades do ginásio sem horário de aula fixo.",
      "Gym classes without a fixed lesson slot.",
      "Modalidades del gimnasio sin horario de clase fijo.",
      "Disciplines de la salle sans créneau de cours fixe.",
    ),
    fitnessScheduleTbd: pack(
      "Horário a definir",
      "Schedule to be defined",
      "Horario por definir",
      "Horaire à définir",
    ),
    gymHoursTitle: pack(
      "Horário do ginásio",
      "Gym opening hours",
      "Horario del gimnasio",
      "Horaires de la salle",
    ),
    ctaTitle: pack(
      "Escolhe um horário e aparece",
      "Pick a slot and show up",
      "Elige un horario y ven",
      "Choisis un horaire et viens",
    ),
    ctaBody: pack(
      "A primeira aula é grátis. Traz roupa confortável e água.",
      "The first class is free. Bring comfortable clothes and water.",
      "La primera clase es gratis. Trae ropa cómoda y agua.",
      "Le premier cours est gratuit. Apporte des vêtements confortables et de l'eau.",
    ),
    freeClass: pack("Aula grátis", "Free class", "Clase gratis", "Cours gratuit"),
    daysColumn: pack("Dias", "Days", "Días", "Jours"),
    coachNote: pack(
      "Todas as aulas são para todos os níveis.",
      "All classes are for every level.",
      "Todas las clases son para todos los niveles.",
      "Tous les cours sont ouverts à tous les niveaux.",
    ),
  },
} as const;

/** Weekday name (MON…SUN) in one language; an unknown code comes back as it is. */
export function weekdayLabel(day: string, locale: PublicLocale): string {
  return (localize(SCHEDULE_COPY.weekdays, locale) as Record<string, string>)[day] ?? day;
}

/** Short weekday name (MON…SUN) in one language; an unknown code comes back as it is. */
export function weekdayShortLabel(day: string, locale: PublicLocale): string {
  return (localize(SCHEDULE_COPY.weekdaysShort, locale) as Record<string, string>)[day] ?? day;
}
