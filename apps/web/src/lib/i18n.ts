import type { PublicLocale } from "./locale";

type Pack = Record<PublicLocale, string>;

function pack(pt: string, en: string, es: string, fr: string): Pack {
  return { pt, en, es, fr };
}

/** Every public UI string, once per language. Admin stays on the Portuguese copy. */
export const UI_COPY = {
  nav: {
    "/": pack("Início", "Home", "Inicio", "Accueil"),
    "/lutadores": pack("Lutadores", "Fighters", "Luchadores", "Combattants"),
    "/coaches": pack("Coaches", "Coaches", "Entrenadores", "Coaches"),
    "/horarios": pack("Horários", "Schedule", "Horarios", "Horaires"),
    "/eventos": pack("Eventos", "Events", "Eventos", "Événements"),
    "/noticias": pack("Notícias", "News", "Noticias", "Actualités"),
    "/galeria": pack("Galeria", "Gallery", "Galería", "Galerie"),
    "/associacao": pack("Associação", "Association", "Asociación", "Association"),
    "/patrocinadores": pack("Patrocinadores", "Sponsors", "Patrocinadores", "Sponsors"),
    "/contactos": pack("Contactos", "Contact", "Contacto", "Contact"),
  },
  menuOpen: pack("Abrir menu", "Open menu", "Abrir menú", "Ouvrir le menu"),
  menuClose: pack("Fechar menu", "Close menu", "Cerrar menú", "Fermer le menu"),
  mainNav: pack("Principal", "Main", "Principal", "Principal"),
  mobileMenu: pack("Menu móvel", "Mobile menu", "Menú móvil", "Menu mobile"),
  language: pack("Idioma", "Language", "Idioma", "Langue"),
  homeLink: pack("início", "home", "inicio", "accueil"),
  footer: {
    sponsors: pack("Patrocinadores", "Sponsors", "Patrocinadores", "Sponsors"),
    seeAll: pack("Ver todos", "See all", "Ver todos", "Tout voir"),
    contact: pack("Contactos", "Contact", "Contacto", "Contact"),
    privacy: pack("Privacidade", "Privacy", "Privacidad", "Confidentialité"),
    association: pack("Associação", "Association", "Asociación", "Association"),
  },
  cta: {
    enroll: pack("Inscreve-te", "Join us", "Apúntate", "Inscris-toi"),
    learnMore: pack("Saber mais", "Learn more", "Saber más", "En savoir plus"),
  },
  enrollment: {
    name: pack("Nome", "Name", "Nombre", "Nom"),
    email: pack("Email", "Email", "Email", "E-mail"),
    phone: pack("Telefone", "Phone", "Teléfono", "Téléphone"),
    message: pack("Mensagem", "Message", "Mensaje", "Message"),
    placeholder: pack(
      "Objetivo, experiência, horários preferidos...",
      "Goal, experience, preferred times...",
      "Objetivo, experiencia, horarios preferidos...",
      "Objectif, expérience, horaires souhaités...",
    ),
    privacyBefore: pack("Li e aceito a", "I have read and accept the", "He leído y acepto la", "J'ai lu et j'accepte la"),
    privacyLink: pack(
      "política de privacidade",
      "privacy policy",
      "política de privacidad",
      "politique de confidentialité",
    ),
    privacyAfter: pack(
      ". Os dados serão usados apenas para contacto sobre a inscrição.",
      ". Your details are used only to contact you about joining.",
      ". Los datos se usarán solo para contactarte sobre la inscripción.",
      ". Les données servent uniquement à te contacter au sujet de l'inscription.",
    ),
    requiredConsent: pack(
      "É necessário aceitar a política de privacidade.",
      "You need to accept the privacy policy.",
      "Tienes que aceptar la política de privacidad.",
      "Tu dois accepter la politique de confidentialité.",
    ),
    sending: pack("A enviar...", "Sending...", "Enviando...", "Envoi..."),
    submit: pack("Enviar inscrição", "Send application", "Enviar inscripción", "Envoyer l'inscription"),
    success: pack(
      "Inscrição enviada. Entramos em contacto em breve.",
      "Application sent. We'll be in touch soon.",
      "Inscripción enviada. Te contactamos pronto.",
      "Inscription envoyée. Nous te contactons bientôt.",
    ),
    error: pack("Erro ao enviar", "Could not send", "Error al enviar", "Erreur d'envoi"),
    closed: pack(
      "As inscrições online estão temporariamente fechadas. Contacta-nos por telefone ou email.",
      "Online applications are temporarily closed. Call or email the club.",
      "Las inscripciones online están cerradas temporalmente. Llámanos o escríbenos.",
      "Les inscriptions en ligne sont temporairement fermées. Appelle ou écris au club.",
    ),
  },
  chat: {
    title: pack("Dúvidas", "Questions", "Dudas", "Questions"),
    close: pack("Fechar chat", "Close chat", "Cerrar chat", "Fermer le chat"),
    closeShort: pack("Fechar", "Close", "Cerrar", "Fermer"),
    intro: pack(
      "Informações públicas do clube: horários, modalidades e contactos.",
      "Public club information: schedule, classes and contact details.",
      "Información pública del club: horarios, modalidades y contacto.",
      "Infos publiques du club : horaires, disciplines et contact.",
    ),
    empty: pack(
      "Pergunta sobre modalidades, horários, localização ou como te inscreveres.",
      "Ask about classes, the schedule, where we are, or how to join.",
      "Pregunta por modalidades, horarios, ubicación o cómo inscribirte.",
      "Demande les disciplines, les horaires, l'adresse ou comment t'inscrire.",
    ),
    writing: pack("A escrever resposta…", "Writing a reply…", "Escribiendo la respuesta…", "Rédaction de la réponse…"),
    unavailable: pack(
      "Não foi possível obter resposta. Tenta novamente ou visita /contactos.",
      "No reply just now. Try again or visit /contactos.",
      "No hubo respuesta. Inténtalo de nuevo o visita /contactos.",
      "Pas de réponse pour le moment. Réessaie ou va sur /contactos.",
    ),
    placeholder: pack(
      "Escreve a tua dúvida…",
      "Type your question…",
      "Escribe tu duda…",
      "Écris ta question…",
    ),
    message: pack("Mensagem", "Message", "Mensaje", "Message"),
    send: pack("Enviar", "Send", "Enviar", "Envoyer"),
  },
  chatQuestions: [
    pack(
      "Que modalidades existem?",
      "Which classes do you offer?",
      "¿Qué modalidades hay?",
      "Quelles disciplines proposez-vous ?",
    ),
    pack(
      "Onde fica o ginásio?",
      "Where is the gym?",
      "¿Dónde está el gimnasio?",
      "Où se trouve la salle ?",
    ),
    pack(
      "Como faço uma inscrição?",
      "How do I join?",
      "¿Cómo me inscribo?",
      "Comment m'inscrire ?",
    ),
  ],
  offline: {
    metaTitle: pack("Sem ligação", "Offline", "Sin conexión", "Hors ligne"),
    heading: pack(
      "Sem ligação à internet",
      "No internet connection",
      "Sin conexión a internet",
      "Pas de connexion internet",
    ),
    body: pack(
      "Não foi possível carregar esta página. Verifica a tua ligação e tenta novamente.",
      "This page could not be loaded. Check your connection and try again.",
      "No se pudo cargar esta página. Comprueba tu conexión e inténtalo de nuevo.",
      "Impossible de charger cette page. Vérifie ta connexion et réessaie.",
    ),
    hint: pack(
      "Os horários e contactos voltam a estar disponíveis assim que estiveres online.",
      "The schedule and contact details will be back as soon as you are online.",
      "Los horarios y el contacto vuelven a estar disponibles cuando tengas conexión.",
      "Les horaires et les contacts reviendront dès que tu seras en ligne.",
    ),
    retry: pack("Tentar novamente", "Try again", "Reintentar", "Réessayer"),
  },
  weekdays: {
    MONDAY: pack("Segunda", "Monday", "Lunes", "Lundi"),
    TUESDAY: pack("Terça", "Tuesday", "Martes", "Mardi"),
    WEDNESDAY: pack("Quarta", "Wednesday", "Miércoles", "Mercredi"),
    THURSDAY: pack("Quinta", "Thursday", "Jueves", "Jeudi"),
    FRIDAY: pack("Sexta", "Friday", "Viernes", "Vendredi"),
    SATURDAY: pack("Sábado", "Saturday", "Sábado", "Samedi"),
    SUNDAY: pack("Domingo", "Sunday", "Domingo", "Dimanche"),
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
  },
  contact: {
    fallbackTitle: pack("Contactos", "Contact", "Contacto", "Contact"),
    fallbackIntro: pack(
      "Fala connosco ou deixa a tua inscrição para treinar.",
      "Talk to us or leave your details to start training.",
      "Habla con nosotros o deja tu inscripción para entrenar.",
      "Écris-nous ou laisse ton inscription pour t'entraîner.",
    ),
    address: pack("Morada", "Address", "Dirección", "Adresse"),
    phone: pack("Telefone", "Phone", "Teléfono", "Téléphone"),
    email: pack("Email", "Email", "Email", "E-mail"),
    social: pack("Redes", "Social", "Redes", "Réseaux"),
    hoursTitle: pack("Horário de abertura", "Opening hours", "Horario de apertura", "Horaires d'ouverture"),
    closed: pack("Encerrado", "Closed", "Cerrado", "Fermé"),
    enrollTitle: pack("Inscrição", "Join", "Inscripción", "Inscription"),
    mapTitle: pack("Mapa VH Team Fighters", "VH Team Fighters map", "Mapa VH Team Fighters", "Plan VH Team Fighters"),
  },
  home: {
    subtitle: pack(
      "Kickboxing com atitude, disciplina e resultados",
      "Kickboxing with attitude, discipline and results",
      "Kickboxing con actitud, disciplina y resultados",
      "Kickboxing avec attitude, discipline et résultats",
    ),
    team: pack("A equipa", "The team", "El equipo", "L'équipe"),
    teamBody: pack(
      "Treina com uma equipa focada em técnica, condição física e mentalidade de combate.",
      "Train with a team focused on technique, fitness and a fighter's mindset.",
      "Entrena con un equipo centrado en la técnica, la forma física y la mentalidad de combate.",
      "Entraîne-toi avec une équipe tournée vers la technique, la condition physique et l'esprit de combat.",
    ),
    modalities: pack("Modalidades", "Classes", "Modalidades", "Disciplines"),
    fighters: pack("Lutadores", "Fighters", "Luchadores", "Combattants"),
    teamEmpty: pack(
      "Em breve: conhece os atletas da equipa.",
      "Coming soon: meet the team.",
      "Pronto: conoce a los atletas del equipo.",
      "Bientôt : découvre les athlètes de l'équipe.",
    ),
    events: pack("Próximos eventos", "Upcoming events", "Próximos eventos", "Prochains événements"),
    eventsEmpty: pack(
      "Sem eventos publicados de momento.",
      "No events published right now.",
      "No hay eventos publicados por ahora.",
      "Aucun événement publié pour le moment.",
    ),
    faqTitle: pack("Perguntas frequentes", "Frequently asked questions", "Preguntas frecuentes", "Questions fréquentes"),
    faqIntro: pack(
      "Respostas rápidas sobre treinos e inscrição.",
      "Quick answers about training and joining.",
      "Respuestas rápidas sobre entrenos e inscripción.",
      "Réponses rapides sur l'entraînement et l'inscription.",
    ),
  },
  plans: {
    title: pack("Preços", "Pricing", "Precios", "Tarifs"),
    loadError: pack(
      "Não foi possível carregar os planos de treino de momento. Volta a tentar mais tarde ou contacta o clube.",
      "Training plans could not be loaded just now. Try again later or contact the club.",
      "No se pudieron cargar los planes de entreno. Inténtalo más tarde o contacta al club.",
      "Impossible de charger les formules pour le moment. Réessaie plus tard ou contacte le club.",
    ),
    empty: pack(
      "Ainda não há planos de treino públicos. Contacta-nos para saberes as mensalidades.",
      "There are no public training plans yet. Contact us to ask about fees.",
      "Todavía no hay planes públicos. Contáctanos para saber las cuotas.",
      "Il n'y a pas encore de formules publiques. Contacte-nous pour les tarifs.",
    ),
    intro: pack(
      "Mensalidades de treino atualizadas. Escolhe o plano que se adequa à tua rotina.",
      "Up-to-date training fees. Pick the plan that fits your routine.",
      "Cuotas de entreno actualizadas. Elige el plan que encaja con tu rutina.",
      "Cotisations à jour. Choisis la formule qui colle à ton rythme.",
    ),
    cycleMonthly: pack("mensal", "monthly", "mensual", "mensuel"),
    cycleAnnual: pack("anual", "yearly", "anual", "annuel"),
    cycleLabel: pack("Ciclo", "Cycle", "Ciclo", "Cycle"),
  },
} as const;

export type Messages = {
  nav: Record<string, string>;
  menuOpen: string;
  menuClose: string;
  mainNav: string;
  mobileMenu: string;
  language: string;
  homeLink: string;
  footer: { sponsors: string; seeAll: string; contact: string; privacy: string; association: string };
  cta: { enroll: string; learnMore: string };
  enrollment: Record<keyof (typeof UI_COPY)["enrollment"], string>;
  chat: Record<keyof (typeof UI_COPY)["chat"], string>;
  chatQuestions: string[];
  offline: Record<keyof (typeof UI_COPY)["offline"], string>;
  weekdays: Record<string, string>;
  schedule: Record<keyof (typeof UI_COPY)["schedule"], string>;
  contact: Record<keyof (typeof UI_COPY)["contact"], string>;
  home: Record<keyof (typeof UI_COPY)["home"], string>;
  plans: Record<keyof (typeof UI_COPY)["plans"], string>;
};

function isPack(value: unknown): value is Pack {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const row = value as Partial<Pack>;
  return (
    typeof row.pt === "string" &&
    typeof row.en === "string" &&
    typeof row.es === "string" &&
    typeof row.fr === "string"
  );
}

function mapTree(node: unknown, locale: PublicLocale): unknown {
  if (isPack(node)) return node[locale];
  if (Array.isArray(node)) return node.map((item) => mapTree(item, locale));
  if (node && typeof node === "object") {
    return Object.fromEntries(
      Object.entries(node).map(([key, value]) => [key, mapTree(value, locale)]),
    );
  }
  return node;
}

export function t(locale: PublicLocale): Messages {
  return mapTree(UI_COPY, locale) as Messages;
}

/** Standard nav labels stay in the dictionary. Custom CMS labels are kept as returned. */
export function navLabel(href: string, label: string, locale: PublicLocale): string {
  const translated = t(locale).nav[href];
  const portuguese = UI_COPY.nav[href as keyof typeof UI_COPY.nav]?.pt;
  if (translated && portuguese && label === portuguese) return translated;
  return label;
}

export function weekdayLabel(day: string, locale: PublicLocale): string {
  return t(locale).weekdays[day] ?? day;
}

export function planCycleLabel(cycle: string, locale: PublicLocale): string {
  const copy = t(locale).plans;
  return cycle === "ANNUAL" ? copy.cycleAnnual : copy.cycleMonthly;
}

/** Walks the source tree so tests can prove every language has the same strings. */
export function dictionaryPacks(): Pack[] {
  const found: Pack[] = [];
  const walk = (node: unknown) => {
    if (isPack(node)) {
      found.push(node);
      return;
    }
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (node && typeof node === "object") Object.values(node).forEach(walk);
  };
  walk(UI_COPY);
  return found;
}
