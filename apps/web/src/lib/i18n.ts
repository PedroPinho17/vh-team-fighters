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
    "/modalidades": pack("Modalidades", "Classes", "Modalidades", "Disciplines"),
    "/historia": pack("História", "History", "Historia", "Histoire"),
    "/graduacoes": pack("Graduações", "Belts & ranks", "Graduaciones", "Graduations"),
    "group.clube": pack("O Clube", "The Club", "El Club", "Le Club"),
    "group.novidades": pack("Novidades", "Newsroom", "Novedades", "Actualités"),
    "group.treinar": pack("Treinar", "Train", "Entrenar", "S'entraîner"),
    "group.contactos": pack("Contactos", "Contact", "Contacto", "Contact"),
    aulaGratis: pack("Aula grátis", "Free class", "Clase gratis", "Cours gratuit"),
    inscricao: pack("Inscrição", "Sign up", "Inscripción", "Inscription"),
  },
  menuOpen: pack("Abrir menu", "Open menu", "Abrir menú", "Ouvrir le menu"),
  menuClose: pack("Fechar menu", "Close menu", "Cerrar menú", "Fermer le menu"),
  mainNav: pack("Principal", "Main", "Principal", "Principal"),
  mobileMenu: pack("Menu móvel", "Mobile menu", "Menú móvil", "Menu mobile"),
  language: pack("Idioma", "Language", "Idioma", "Langue"),
  homeLink: pack("início", "home", "inicio", "accueil"),
  submenu: pack("Submenu", "Submenu", "Submenú", "Sous-menu"),
  howToGet: pack("Como chegar", "Directions", "Cómo llegar", "Itinéraire"),
    footer: {
    sponsors: pack("Patrocinadores", "Sponsors", "Patrocinadores", "Sponsors"),
    seeAll: pack("Ver todos", "See all", "Ver todos", "Tout voir"),
    contact: pack("Contactos", "Contact", "Contacto", "Contact"),
    privacy: pack("Privacidade", "Privacy", "Privacidad", "Confidentialité"),
    association: pack("Associação", "Association", "Asociación", "Association"),
    legal: pack("Legal", "Legal", "Legal", "Mentions légales"),
    map: pack("Ver no mapa", "View on map", "Ver en el mapa", "Voir sur la carte"),
    phone: pack("Telefone", "Phone", "Teléfono", "Téléphone"),
    email: pack("Email", "Email", "Email", "E-mail"),
    hours: pack("Horário", "Hours", "Horario", "Horaires"),
    tagline: pack(
      "Kickboxing com atitude, disciplina e resultados.",
      "Kickboxing with attitude, discipline and results.",
      "Kickboxing con actitud, disciplina y resultados.",
      "Kickboxing avec attitude, discipline et résultats.",
    ),
    trialCta: pack(
      "Aula experimental grátis",
      "Free trial class",
      "Clase de prueba gratis",
      "Cours d'essai gratuit",
    ),
    rightsReserved: pack(
      "Todos os direitos reservados",
      "All rights reserved",
      "Todos los derechos reservados",
      "Tous droits réservés",
    ),
    backToTop: pack("Voltar ao topo", "Back to top", "Volver arriba", "Retour en haut"),
    socialInstagram: pack("Instagram", "Instagram", "Instagram", "Instagram"),
    socialFacebook: pack("Facebook", "Facebook", "Facebook", "Facebook"),
    socialWhatsapp: pack("WhatsApp", "WhatsApp", "WhatsApp", "WhatsApp"),
  },
  cta: {
    enroll: pack("Inscreve-te", "Join us", "Apúntate", "Inscris-toi"),
    learnMore: pack("Saber mais", "Learn more", "Saber más", "En savoir plus"),
  },
  modalities: {
    title: pack("Modalidades", "Classes", "Modalidades", "Disciplines"),
    intro: pack(
      "Treinos de combate para todos os níveis.",
      "Combat training for every level.",
      "Entrenamiento de combate para todos los niveles.",
      "Entraînement de combat pour tous les niveaux.",
    ),
    metaDescription: pack(
      "Modalidades da VH Team Fighters: boxe, kickboxing e mais.",
      "VH Team Fighters classes: boxing, kickboxing and more.",
      "Modalidades de VH Team Fighters: boxeo, kickboxing y más.",
      "Disciplines de VH Team Fighters : boxe, kickboxing et plus.",
    ),
    empty: pack(
      "Modalidades em atualização. Contacta-nos para saberes o que podes treinar.",
      "Classes are being updated. Contact us to see what you can train.",
      "Estamos actualizando las modalidades. Contáctanos para saber qué puedes entrenar.",
      "Les disciplines sont en cours de mise à jour. Contacte-nous pour savoir ce que tu peux pratiquer.",
    ),
    scheduleLink: pack("Ver horários", "See schedule", "Ver horarios", "Voir les horaires"),
    coachesHeading: pack(
      "Treinadores desta modalidade",
      "Coaches for this class",
      "Entrenadores de esta modalidad",
      "Coaches de cette discipline",
    ),
    scheduleHeading: pack("Horário", "Schedule", "Horario", "Horaires"),
  },

  history: {
    title: pack("História", "History", "Historia", "Histoire"),
    metaDescription: pack(
      "A história da VH Team Fighters em Lobão.",
      "The story of VH Team Fighters in Lobão.",
      "La historia de VH Team Fighters en Lobão.",
      "L'histoire de VH Team Fighters à Lobão.",
    ),
    founded: pack("Fundação", "Founded", "Fundación", "Fondation"),
    founder: pack("Fundador / Coach", "Founder / Coach", "Fundador / Coach", "Fondateur / Coach"),
    founderBadge: pack(
      "Fundador · Head coach",
      "Founder · Head coach",
      "Fundador · Head coach",
      "Fondateur · Head coach",
    ),
    breadcrumbClub: pack("O Clube", "The Club", "El Club", "Le Club"),
    meetTeam: pack("Conhecer equipa", "Meet the team", "Conocer al equipo", "Découvrir l'équipe"),
    talkNow: pack("Falar agora", "Talk now", "Hablar ahora", "Parler maintenant"),
    nextChapterCta: pack(
      "Escreve o próximo capítulo connosco",
      "Write the next chapter with us",
      "Escribe el próximo capítulo con nosotros",
      "Écris le prochain chapitre avec nous",
    ),
    yearNavLabel: pack(
      "Ir para o ano",
      "Jump to year",
      "Ir al año",
      "Aller à l'année",
    ),
    timeline: pack("Linha temporal", "Timeline", "Línea temporal", "Chronologie"),
    gallery: pack("Momentos", "Moments", "Momentos", "Moments"),
    empty: pack(
      "A história do clube está a ser preparada. Volta em breve.",
      "The club's story is being prepared. Check back soon.",
      "La historia del club se está preparando. Vuelve pronto.",
      "L'histoire du club est en préparation. Reviens bientôt.",
    ),
    expandAll: pack("Expandir tudo", "Expand all", "Expandir todo", "Tout développer"),
    collapseAll: pack("Recolher tudo", "Collapse all", "Recoger todo", "Tout réduire"),
    hasPhoto: pack("Com fotografia", "Has photo", "Con fotografía", "Avec photo"),
    exampleNote: pack(
      "Texto de exemplo — substituir no backoffice",
      "Sample text — replace in the back office",
      "Texto de ejemplo — sustituir en el backoffice",
      "Texte d'exemple — à remplacer dans le back-office",
    ),
  },
  graduacoes: {
    title: pack("Graduações", "Belts & ranks", "Graduaciones", "Graduations"),
    metaDescription: pack(
      "Escalas de cintos e atletas com graduação pública na VH Team Fighters.",
      "Belt scales and athletes with a public rank at VH Team Fighters.",
      "Escalas de cinturones y atletas con graduación pública en VH Team Fighters.",
      "Échelles de ceintures et athlètes avec grade public à VH Team Fighters.",
    ),
    intro: pack(
      "Atletas que optaram por mostrar a graduação no site.",
      "Athletes who chose to show their rank on the site.",
      "Atletas que eligieron mostrar su graduación en el sitio.",
      "Athlètes qui ont choisi d'afficher leur grade sur le site.",
    ),
    empty: pack(
      "Ainda não existem graduações públicas registadas.",
      "No public ranks are listed yet.",
      "Aún no hay graduaciones públicas registradas.",
      "Il n'y a pas encore de grades publics enregistrés.",
    ),
    promotedAt: pack("Desde", "Since", "Desde", "Depuis"),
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
    closeShort: pack("×", "×", "×", "×"),
    newConversation: pack(
      "Nova conversa",
      "New chat",
      "Nueva conversación",
      "Nouvelle conversation",
    ),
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
  contact: {
    fallbackTitle: pack("Contactos", "Contact", "Contacto", "Contact"),
    metaDescription: pack(
      "Morada, horários e inscrição na VH Team Fighters em Lobão.",
      "Address, schedule and sign-up at VH Team Fighters in Lobão.",
      "Dirección, horarios e inscripción en VH Team Fighters en Lobão.",
      "Adresse, horaires et inscription à VH Team Fighters à Lobão.",
    ),
    fallbackIntro: pack(
      "Fala connosco ou deixa a tua inscrição para treinar.",
      "Talk to us or leave your details to start training.",
      "Habla con nosotros o deja tu inscripción para entrenar.",
      "Écris-nous ou laisse ton inscription pour t'entraîner.",
    ),
    address: pack("Morada do ginásio", "Gym address", "Dirección del gimnasio", "Adresse du gymnase"),
    phone: pack("Telefone", "Phone", "Teléfono", "Téléphone"),
    email: pack("Email", "Email", "Email", "E-mail"),
    social: pack("Redes", "Social", "Redes", "Réseaux"),
    hoursTitle: pack("Horário de abertura", "Opening hours", "Horario de apertura", "Horaires d'ouverture"),
    closed: pack("Encerrado", "Closed", "Cerrado", "Fermé"),
    enrollTitle: pack("Inscrição", "Join", "Inscripción", "Inscription"),
    mapTitle: pack("Mapa VH Team Fighters", "VH Team Fighters map", "Mapa VH Team Fighters", "Plan VH Team Fighters"),
    talkTitle: pack("Fala connosco", "Talk to us", "Habla con nosotros", "Parle-nous"),
    talkIntro: pack(
      "Dúvidas, inscrição ou aula experimental — a forma mais rápida é ligar ou mandar mensagem.",
      "Questions, sign-up or a trial class — the fastest way is to call or send a message.",
      "Dudas, inscripción o clase de prueba: lo más rápido es llamar o enviar un mensaje.",
      "Questions, inscription ou cours d'essai — le plus rapide est d'appeler ou d'envoyer un message.",
    ),
    callLabel: pack("Ligar", "Call", "Llamar", "Appeler"),
    whatsappLabel: pack("WhatsApp", "WhatsApp", "WhatsApp", "WhatsApp"),
    whatsappAction: pack("Enviar mensagem", "Send a message", "Enviar mensaje", "Envoyer un message"),
    emailLabel: pack("Email", "Email", "Email", "E-mail"),
    leaveRequest: pack("Deixa o teu pedido", "Leave your request", "Deja tu pedido", "Laisse ta demande"),
    responseTime: pack(
      "Respondemos em breve.",
      "We reply soon.",
      "Respondemos en breve.",
      "Nous répondons bientôt.",
    ),
    classScheduleLink: pack(
      "Ver horário das aulas",
      "See class schedule",
      "Ver horario de las clases",
      "Voir l'horaire des cours",
    ),
    associationCard: pack("Associação", "Association", "Asociación", "Association"),
  },
  home: {
    heroCrestAlt: pack(
      "Emblema de {clubName}",
      "{clubName} crest",
      "Emblema de {clubName}",
      "Emblème de {clubName}",
    ),
    subtitle: pack(
      "Kickboxing com atitude, disciplina e resultados",
      "Kickboxing with attitude, discipline and results",
      "Kickboxing con actitud, disciplina y resultados",
      "Kickboxing avec attitude, discipline et résultats",
    ),
    team: pack("A equipa", "The team", "El equipo", "L'équipe"),
    club: pack("O clube", "The club", "El club", "Le club"),
    clubLink: pack(
      "Conhece a nossa história",
      "Discover our history",
      "Conoce nuestra historia",
      "Découvre notre histoire",
    ),
    pillarTechniqueTitle: pack("Técnica", "Technique", "Técnica", "Technique"),
    pillarTechniqueBody: pack(
      "Fundamentos sólidos e progressão clara, do primeiro treino à competição.",
      "Solid fundamentals and clear progression, from the first session to competition.",
      "Fundamentos sólidos y progresión clara, del primer entreno a la competición.",
      "Bases solides et progression claire, de la première séance à la compétition.",
    ),
    pillarFitnessTitle: pack("Condição física", "Fitness", "Condición física", "Condition physique"),
    pillarFitnessBody: pack(
      "Força, resistência e mobilidade para aguentares o ritmo dentro e fora do ringue.",
      "Strength, endurance and mobility to keep the pace in and out of the ring.",
      "Fuerza, resistencia y movilidad para aguantar el ritmo dentro y fuera del ring.",
      "Force, endurance et mobilité pour tenir le rythme dans et hors du ring.",
    ),
    pillarMindsetTitle: pack("Mentalidade", "Mindset", "Mentalidad", "Mentalité"),
    pillarMindsetBody: pack(
      "Disciplina, foco e confiança — no treino, na luta e no dia a dia.",
      "Discipline, focus and confidence — in training, in fights and every day.",
      "Disciplina, foco y confianza — en el entreno, en la pelea y en el día a día.",
      "Discipline, concentration et confiance — à l'entraînement, en combat et au quotidien.",
    ),
    teamBody: pack(
      "Treina com uma equipa focada em técnica, condição física e mentalidade de combate.",
      "Train with a team focused on technique, fitness and a fighter's mindset.",
      "Entrena con un equipo centrado en la técnica, la forma física y la mentalidad de combate.",
      "Entraîne-toi avec une équipe tournée vers la technique, la condition physique et l'esprit de combat.",
    ),
    modalities: pack("Modalidades", "Classes", "Modalidades", "Disciplines"),
    modalitiesAll: pack("Ver modalidades", "See classes", "Ver modalidades", "Voir les disciplines"),
    fighters: pack("Lutadores", "Fighters", "Luchadores", "Combattants"),
    fightersIntro: pack(
      "Conhece os atletas que representam o clube em treinos e competição.",
      "Meet the athletes who represent the club in training and competition.",
      "Conoce a los atletas que representan al club en entrenos y competición.",
      "Découvre les athlètes qui représentent le club à l'entraînement et en compétition.",
    ),
    coaches: pack("Coaches", "Coaches", "Entrenadores", "Coaches"),
    coachesIntro: pack(
      "Treinadores que orientam técnica, condição física e mentalidade na academia.",
      "Coaches who guide technique, fitness and mindset at the gym.",
      "Entrenadores que guían la técnica, la forma física y la mentalidad en la academia.",
      "Coaches qui orientent la technique, la condition physique et l'état d'esprit à l'académie.",
    ),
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
    news: pack("Últimas notícias", "Latest news", "Últimas noticias", "Dernières actualités"),
    newsEmpty: pack(
      "Ainda sem notícias publicadas.",
      "No news published yet.",
      "Todavía no hay noticias publicadas.",
      "Aucune actualité publiée pour l'instant.",
    ),
    schedule: pack("Horários desta semana", "This week's schedule", "Horarios de esta semana", "Horaires de la semaine"),
    scheduleFull: pack("Ver horário completo", "Full schedule", "Ver horario completo", "Voir tous les horaires"),
    scheduleEmpty: pack(
      "Horários em atualização.",
      "Schedule being updated.",
      "Horarios en actualización.",
      "Horaires en mise à jour.",
    ),
    scheduleFilterAll: pack("Todas", "All", "Todas", "Toutes"),
    today: pack("Hoje", "Today", "Hoy", "Aujourd'hui"),
    nextTraining: pack("Próximo treino", "Next session", "Próximo entreno", "Prochaine séance"),
    tomorrow: pack("Amanhã", "Tomorrow", "Mañana", "Demain"),
    trialCta: pack(
      "Aula experimental grátis",
      "Free trial class",
      "Clase de prueba gratis",
      "Cours d'essai gratuit",
    ),
    sendMessage: pack("Enviar mensagem", "Send a message", "Enviar mensaje", "Envoyer un message"),
    whatsapp: pack("WhatsApp", "WhatsApp", "WhatsApp", "WhatsApp"),
    mapPrivacy: pack(
      "O mapa só carrega quando pedires — protege a tua privacidade.",
      "The map loads only when you ask — better for your privacy.",
      "El mapa solo se carga cuando lo pides — protege tu privacidad.",
      "La carte ne se charge que si tu le demandes — meilleur pour ta vie privée.",
    ),
    loadMap: pack(
      "Carregar mapa",
      "Load map",
      "Cargar mapa",
      "Charger la carte",
    ),
    openMapExternal: pack(
      "Abrir no Google Maps",
      "Open in Google Maps",
      "Abrir en Google Maps",
      "Ouvrir dans Google Maps",
    ),
    mapAttribution: pack(
      "© colaboradores do OpenStreetMap",
      "© OpenStreetMap contributors",
      "© colaboradores de OpenStreetMap",
      "© contributeurs d'OpenStreetMap",
    ),
    mapZoomIn: pack("Aproximar", "Zoom in", "Acercar", "Zoom avant"),
    mapZoomOut: pack("Afastar", "Zoom out", "Alejar", "Zoom arrière"),
    mapClickToEnable: pack(
      "Clica no mapa para ativar o zoom",
      "Click the map to enable zoom",
      "Haz clic en el mapa para activar el zoom",
      "Clique sur la carte pour activer le zoom",
    ),
    faqTitle: pack("Perguntas frequentes", "Frequently asked questions", "Preguntas frecuentes", "Questions fréquentes"),
    faqIntro: pack(
      "Respostas rápidas sobre treinos e inscrição.",
      "Quick answers about training and joining.",
      "Respuestas rápidas sobre entrenos e inscripción.",
      "Réponses rapides sur l'entraînement et l'inscription.",
    ),
    nextTrainingToday: pack(
      "Hoje · Próximo treino",
      "Today · Next session",
      "Hoy · Próximo entreno",
      "Aujourd'hui · Prochaine séance",
    ),
    modalitiesStat: pack("Modalidades", "Classes", "Modalidades", "Disciplines"),
    foundedStat: pack("Fundação", "Founded", "Fundación", "Fondation"),
    trainingDaysStat: pack("Dias de treino", "Training days", "Días de entreno", "Jours d'entraînement"),
    modalitiesAllCount: pack(
      "Ver as {count} modalidades",
      "See all {count} classes",
      "Ver las {count} modalidades",
      "Voir les {count} disciplines",
    ),
    teamTitle: pack("A nossa equipa", "Our team", "Nuestro equipo", "Notre équipe"),
    teamIntro: pack(
      "Coaches e atletas que representam o clube nos treinos e na competição.",
      "Coaches and athletes who represent the club in training and competition.",
      "Entrenadores y atletas que representan al club en entrenos y competición.",
      "Coaches et athlètes qui représentent le club à l'entraînement et en compétition.",
    ),
    seeFullTeam: pack("Ver equipa completa", "See the full team", "Ver equipo completo", "Voir toute l'équipe"),
    roleCoach: pack("Coach", "Coach", "Entrenador", "Coach"),
    roleHeadCoach: pack("Head coach", "Head coach", "Head coach", "Head coach"),
    roleAthlete: pack("Atleta", "Athlete", "Atleta", "Athlète"),
    teamCarouselLabel: pack("Equipa", "Team", "Equipo", "Équipe"),
    teamCarouselPrev: pack("Anterior", "Previous", "Anterior", "Précédent"),
    teamCarouselNext: pack("Seguinte", "Next", "Siguiente", "Suivant"),
    teamCarouselPage: pack(
      "Página {n} de {total}",
      "Page {n} of {total}",
      "Página {n} de {total}",
      "Page {n} sur {total}",
    ),
    teamFounderSince: pack(
      "Fundador do clube em {year}",
      "Club founder in {year}",
      "Fundador del club en {year}",
      "Fondateur du club en {year}",
    ),
    freeClassBandTitle: pack(
      "A primeira aula é por nossa conta",
      "Your first class is on us",
      "La primera clase corre de nuestra cuenta",
      "Le premier cours est pour notre compte",
    ),
    freeClassBandCta: pack(
      "Marcar aula grátis",
      "Book a free class",
      "Reservar clase gratis",
      "Réserver un cours gratuit",
    ),
    until: pack("até", "until", "hasta", "jusqu'à"),
    brandCoverClub: pack("Clube", "Club", "Club", "Club"),
  },
  plans: {
    title: pack("Preços", "Pricing", "Precios", "Tarifs"),
    loadError: pack(
      "Não foi possível carregar os preços de momento. Volta a tentar mais tarde ou contacta o clube.",
      "Prices could not be loaded just now. Try again later or contact the club.",
      "No se pudieron cargar los precios. Inténtalo más tarde o contacta al club.",
      "Impossible de charger les tarifs pour le moment. Réessaie plus tard ou contacte le club.",
    ),
    empty: pack(
      "Os preços ainda não estão publicados. Contacta-nos para saberes as mensalidades.",
      "Prices are not published yet. Contact us to ask about fees.",
      "Los precios aún no están publicados. Contáctanos para saber las cuotas.",
      "Les tarifs ne sont pas encore publiés. Contacte-nous pour les connaître.",
    ),
    intro: pack(
      "Mensalidades de treino atualizadas, para escolheres o que se adequa à tua rotina.",
      "Up-to-date training fees, so you can pick what fits your routine.",
      "Cuotas de entreno actualizadas, para elegir lo que encaja con tu rutina.",
      "Cotisations à jour, pour choisir ce qui colle à ton rythme.",
    ),
    cycleMonthly: pack("mensal", "monthly", "mensual", "mensuel"),
    cycleAnnual: pack("anual", "yearly", "anual", "annuel"),
    cycleLabel: pack("Ciclo", "Cycle", "Ciclo", "Cycle"),
  },
  common: {
    skipToContent: pack(
      "Saltar para o conteúdo",
      "Skip to content",
      "Saltar al contenido",
      "Aller au contenu",
    ),
    backHome: pack("Voltar ao início", "Back to home", "Volver al inicio", "Retour à l'accueil"),
    pageNotFound: pack(
      "Página não encontrada",
      "Page not found",
      "Página no encontrada",
      "Page introuvable",
    ),
    pageNotFoundHint: pack(
      "Esta página não existe ou ainda não foi publicada.",
      "This page does not exist or has not been published yet.",
      "Esta página no existe o aún no se ha publicado.",
      "Cette page n'existe pas ou n'a pas encore été publiée.",
    ),
    siteDescription: pack(
      "Kickboxing em Lobão: treinos, lutadores, eventos e competição.",
      "Kickboxing in Lobão: training, fighters, events and competition.",
      "Kickboxing en Lobão: entrenamientos, luchadores, eventos y competición.",
      "Kickboxing à Lobão : entraînements, combattants, événements et compétition.",
    ),
    siteSlogan: pack(
      "Kickboxing com atitude, disciplina e resultados.",
      "Kickboxing with attitude, discipline and results.",
      "Kickboxing con actitud, disciplina y resultados.",
      "Du kickboxing avec attitude, discipline et résultats.",
    ),
  },
  fighters: {
    title: pack("Lutadores", "Fighters", "Luchadores", "Combattants"),
    intro: pack(
      "Os atletas que representam a VH Team Fighters em competição.",
      "The athletes who represent VH Team Fighters in competition.",
      "Los atletas que representan a VH Team Fighters en competición.",
      "Les athlètes qui représentent VH Team Fighters en compétition.",
    ),
    metaDescription: pack(
      "Atletas da VH Team Fighters: kickboxing e competição.",
      "VH Team Fighters athletes: kickboxing and competition.",
      "Atletas de VH Team Fighters: kickboxing y competición.",
      "Les athlètes de VH Team Fighters : kickboxing et compétition.",
    ),
    empty: pack(
      "Em breve: perfis dos atletas da equipa.",
      "Coming soon: profiles of the team's athletes.",
      "Pronto: perfiles de los atletas del equipo.",
      "Bientôt : les profils des athlètes de l'équipe.",
    ),
    emptyFiltered: pack(
      "Ainda não há lutadores de {modality}.",
      "There are no fighters for {modality} yet.",
      "Todavía no hay luchadores de {modality}.",
      "Il n'y a pas encore de combattants de {modality}.",
    ),
    modalitiesLabel: pack("Modalidades", "Classes", "Modalidades", "Disciplines"),
    filterAll: pack("Todas", "All", "Todas", "Toutes"),
    filterLabel: pack(
      "Filtrar por modalidade",
      "Filter by class",
      "Filtrar por modalidad",
      "Filtrer par discipline",
    ),
    readMore: pack("Ver mais", "Read more", "Ver más", "Voir plus"),
    readLess: pack("Ver menos", "Read less", "Ver menos", "Voir moins"),
    athleteStat: pack("atleta", "athlete", "atleta", "athlète"),
    athletesStat: pack("atletas", "athletes", "atletas", "athlètes"),
    titlesStat: pack(
      "títulos mundiais",
      "world titles",
      "títulos mundiales",
      "titres mondiaux",
    ),
    alsoTrains: pack("Também treina", "Also trains", "También entrena", "Entraîne aussi"),
    viewProfile: pack(
      "Ver perfil completo",
      "View full profile",
      "Ver perfil completo",
      "Voir le profil complet",
    ),
    competeTitle: pack("Queres competir?", "Want to compete?", "¿Quieres competir?", "Tu veux combattre ?"),
    competeBody: pack(
      "Começa nos treinos da equipa. A primeira aula é grátis.",
      "Start with the team sessions. Your first class is free.",
      "Empieza en los entrenos del equipo. La primera clase es gratis.",
      "Commence avec les séances de l'équipe. Le premier cours est gratuit.",
    ),
    competeCta: pack(
      "Marcar aula grátis",
      "Book a free class",
      "Reservar clase gratis",
      "Réserver un cours gratuit",
    ),
    titlesHeading: pack("Títulos", "Titles", "Títulos", "Titres"),
    modalitiesHeading: pack("Modalidades", "Classes", "Modalidades", "Disciplines"),
    closeProfile: pack("Fechar perfil", "Close profile", "Cerrar perfil", "Fermer le profil"),
    previous: pack("Anterior", "Previous", "Anterior", "Précédent"),
    next: pack("Seguinte", "Next", "Siguiente", "Suivant"),
    of: pack("{n} de {m}", "{n} of {m}", "{n} de {m}", "{n} sur {m}"),
    ctaTitle: pack("Treina com campeões", "Train with champions", "Entrena con campeones", "Entraîne-toi avec des champions"),
    ctaBody: pack(
      "A primeira aula é grátis. Não precisas de experiência.",
      "The first class is free. No experience needed.",
      "La primera clase es gratis. No necesitas experiencia.",
      "Le premier cours est gratuit. Pas besoin d'expérience.",
    ),
    bookFreeClass: pack(
      "Marcar aula grátis",
      "Book a free class",
      "Reservar clase gratis",
      "Réserver un cours gratuit",
    ),
    seeSchedule: pack("Ver horários", "See schedule", "Ver horarios", "Voir les horaires"),
  },
  coaches: {
    title: pack("Coaches", "Coaches", "Entrenadores", "Coaches"),
    intro: pack(
      "A equipa técnica por detrás dos treinos.",
      "The coaching team behind every session.",
      "El equipo técnico detrás de cada entrenamiento.",
      "L'équipe technique derrière chaque entraînement.",
    ),
    metaDescription: pack(
      "Equipa técnica da VH Team Fighters.",
      "The VH Team Fighters coaching team.",
      "Equipo técnico de VH Team Fighters.",
      "L'équipe technique de VH Team Fighters.",
    ),
    empty: pack(
      "Em breve: conhece os coaches da equipa.",
      "Coming soon: meet the team's coaches.",
      "Pronto: conoce a los entrenadores del equipo.",
      "Bientôt : découvre les coaches de l'équipe.",
    ),
    emptyFiltered: pack(
      "Ainda não há treinadores de {modality}.",
      "There are no coaches for {modality} yet.",
      "Todavía no hay entrenadores de {modality}.",
      "Il n'y a pas encore d'entraîneurs de {modality}.",
    ),
    modalitiesLabel: pack("Modalidades", "Classes", "Modalidades", "Disciplines"),
    modalitiesHeading: pack(
      "Modalidades que ensina",
      "Classes they teach",
      "Modalidades que enseña",
      "Disciplines qu'il/elle enseigne",
    ),
    titlesHeading: pack("Títulos", "Titles", "Títulos", "Titres"),
    roleBadge: pack("Coach", "Coach", "Entrenador", "Coach"),
    roleHeadCoach: pack("Head coach", "Head coach", "Head coach", "Head coach"),
    filterAll: pack("Todas", "All", "Todas", "Toutes"),
    filterLabel: pack(
      "Filtrar por modalidade",
      "Filter by class",
      "Filtrar por modalidad",
      "Filtrer par discipline",
    ),
    readMore: pack("Ver mais", "Read more", "Ver más", "Voir plus"),
    readLess: pack("Ver menos", "Read less", "Ver menos", "Voir moins"),
    trainWith: pack("Treina com o {name}", "Train with {name}", "Entrena con {name}", "Entraîne-toi avec {name}"),
    bookFreeClass: pack(
      "Marcar aula grátis",
      "Book a free class",
      "Reservar clase gratis",
      "Réserver un cours gratuit",
    ),
    careerTitle: pack("Percurso", "Career path", "Trayectoria", "Parcours"),
    careerSubtitle: pack(
      "Formação, graduações e resultados do {name} como atleta e treinador.",
      "Training, ranks and results of {name} as an athlete and coach.",
      "Formación, graduaciones y resultados de {name} como atleta y entrenador.",
      "Formation, grades et résultats de {name} en tant qu'athlète et coach.",
    ),
    downloadCv: pack(
      "Descarregar CV (PDF)",
      "Download CV (PDF)",
      "Descargar CV (PDF)",
      "Télécharger le CV (PDF)",
    ),
    yearsInMartialArts: pack(
      "anos nas artes marciais",
      "years in martial arts",
      "años en artes marciales",
      "années dans les arts martiaux",
    ),
    foundedClub: pack(
      "fundou a {club}",
      "founded {club}",
      "fundó {club}",
      "a fondé {club}",
    ),
    championsSince: pack("Desde {year}", "Since {year}", "Desde {year}", "Depuis {year}"),
    championsSinceLabel: pack(
      "a formar campeões nacionais",
      "forming national champions",
      "formando campeones nacionales",
      "à former des champions nationaux",
    ),
    timelineHeading: pack(
      "Linha do tempo",
      "Timeline",
      "Línea temporal",
      "Chronologie",
    ),
    credentialsHeading: pack(
      "Graduações e certificações",
      "Ranks and certifications",
      "Graduaciones y certificaciones",
      "Grades et certifications",
    ),
    rankLabel: pack(
      "cinto negro / dan",
      "black belt / dan",
      "cinturón negro / dan",
      "ceinture noire / dan",
    ),
  },
  events: {
    title: pack("Eventos", "Events", "Eventos", "Événements"),
    metaDescription: pack(
      "Combates, open days e eventos da VH Team Fighters.",
      "Fights, open days and events at VH Team Fighters.",
      "Combates, jornadas abiertas y eventos de VH Team Fighters.",
      "Combats, journées portes ouvertes et événements de VH Team Fighters.",
    ),
    empty: pack(
      "Sem eventos publicados de momento. Segue as redes para novidades.",
      "No events published right now. Follow our socials for news.",
      "No hay eventos publicados por ahora. Síguenos en redes para novedades.",
      "Aucun événement publié pour le moment. Suis nos réseaux pour les nouveautés.",
    ),
    back: pack("Eventos", "Events", "Eventos", "Événements"),
    fallbackTitle: pack("Evento", "Event", "Evento", "Événement"),
    opponent: pack("Adversário", "Opponent", "Rival", "Adversaire"),
    result: pack("Resultado", "Result", "Resultado", "Résultat"),
    upcoming: pack("Próximos eventos", "Upcoming events", "Próximos eventos", "Prochains événements"),
    past: pack("Eventos anteriores", "Past events", "Eventos anteriores", "Événements passés"),
  },
  news: {
    title: pack("Notícias", "News", "Noticias", "Actualités"),
    metaDescription: pack(
      "Novidades e artigos da VH Team Fighters.",
      "News and articles from VH Team Fighters.",
      "Novedades y artículos de VH Team Fighters.",
      "Actualités et articles de VH Team Fighters.",
    ),
    empty: pack(
      "Ainda sem notícias publicadas.",
      "No news published yet.",
      "Todavía no hay noticias publicadas.",
      "Aucune actualité publiée pour l'instant.",
    ),
    back: pack("Notícias", "News", "Noticias", "Actualités"),
    fallbackTitle: pack("Notícia", "News", "Noticia", "Actualité"),
    readMore: pack("Ler notícia", "Read article", "Leer noticia", "Lire l'actualité"),
  },
  novidades: {
    title: pack("Novidades", "Newsroom", "Novedades", "Actualités"),
    subtitle: pack(
      "Notícias, eventos e fotos da VH Team Fighters.",
      "News, events and photos from VH Team Fighters.",
      "Noticias, eventos y fotos de VH Team Fighters.",
      "Actualités, événements et photos de VH Team Fighters.",
    ),
    tabNews: pack("Notícias", "News", "Noticias", "Actualités"),
    tabEvents: pack("Eventos", "Events", "Eventos", "Événements"),
    tabGallery: pack("Galeria", "Gallery", "Galería", "Galerie"),
    upcoming: pack("Próximos", "Upcoming", "Próximos", "À venir"),
    past: pack("Anteriores", "Past", "Anteriores", "Passés"),
    upcomingEmpty: pack(
      "Ainda não há eventos marcados.",
      "No upcoming events yet.",
      "Todavía no hay eventos programados.",
      "Aucun événement à venir pour le moment.",
    ),
    followInstagram: pack(
      "Seguir no Instagram",
      "Follow on Instagram",
      "Seguir en Instagram",
      "Suivre sur Instagram",
    ),
    seeSchedule: pack("Ver horários", "See schedule", "Ver horarios", "Voir les horaires"),
    resultLabel: pack("Resultado: {result}", "Result: {result}", "Resultado: {result}", "Résultat : {result}"),
    photoCount: pack("{count} fotos", "{count} photos", "{count} fotos", "{count} photos"),
    photoCountOne: pack("{count} foto", "{count} photo", "{count} foto", "{count} photo"),
    albumsLabel: pack("Álbuns", "Albums", "Álbumes", "Albums"),
    allAlbums: pack("Todos", "All", "Todos", "Tous"),
    openAlbum: pack("Ver álbum", "Open album", "Ver álbum", "Voir l'album"),
  },
  gallery: {
    title: pack("Galeria", "Gallery", "Galería", "Galerie"),
    intro: pack(
      "Momentos de treino e competição.",
      "Moments from training and competition.",
      "Momentos de entrenamiento y competición.",
      "Des moments d'entraînement et de compétition.",
    ),
    metaDescription: pack(
      "Fotos de treinos e eventos da VH Team Fighters.",
      "Photos from VH Team Fighters training and events.",
      "Fotos de entrenamientos y eventos de VH Team Fighters.",
      "Photos des entraînements et événements de VH Team Fighters.",
    ),
    empty: pack(
      "Ainda sem fotos publicadas. Volta em breve.",
      "No photos published yet. Check back soon.",
      "Todavía no hay fotos publicadas. Vuelve pronto.",
      "Pas encore de photos publiées. Reviens bientôt.",
    ),
    photoAlt: pack(
      "Foto VH Team Fighters",
      "VH Team Fighters photo",
      "Foto de VH Team Fighters",
      "Photo VH Team Fighters",
    ),
    enlarged: pack("Foto ampliada", "Enlarged photo", "Foto ampliada", "Photo agrandie"),
    close: pack("Fechar", "Close", "Cerrar", "Fermer"),
    previous: pack("Anterior", "Previous", "Anterior", "Précédente"),
    next: pack("Seguinte", "Next", "Siguiente", "Suivante"),
    position: pack(
      "{current} / {total}",
      "{current} / {total}",
      "{current} / {total}",
      "{current} / {total}",
    ),
  },
  association: {
    fallbackTitle: pack(
      "Associação VH Team Fighters",
      "VH Team Fighters Association",
      "Asociación VH Team Fighters",
      "Association VH Team Fighters",
    ),
    metaTitle: pack("Associação", "Association", "Asociación", "Association"),
    metaDescription: pack(
      "Noites temáticas, ementas e atividades da Associação VH Team Fighters.",
      "Theme nights, menus and activities at the VH Team Fighters Association.",
      "Noches temáticas, menús y actividades de la Asociación VH Team Fighters.",
      "Soirées à thème, menus et activités de l'Association VH Team Fighters.",
    ),
    hours: pack("Horário", "Opening hours", "Horario", "Horaires"),
    hoursFallback: pack(
      "Consultar noites temáticas e ementas abaixo.",
      "See the theme nights and menus below.",
      "Consulta las noches temáticas y los menús abajo.",
      "Consulte les soirées à thème et les menus ci-dessous.",
    ),
    associationAddress: pack(
      "Morada da associação",
      "Association address",
      "Dirección de la asociación",
      "Adresse de l'association",
    ),
    social: pack("Redes", "Social", "Redes", "Réseaux"),
    nights: pack("Noites temáticas", "Theme nights", "Noches temáticas", "Soirées à thème"),
    menu: pack("Ementa", "Menu", "Menú", "Menu"),
    activities: pack("Atividades", "Activities", "Actividades", "Activités"),
    news: pack("Novidades", "News", "Novedades", "Actualités"),
    otherPosts: pack("Outras publicações", "Other posts", "Otras publicaciones", "Autres publications"),
    empty: pack(
      "Em breve: noites temáticas, ementas e atividades da associação.",
      "Coming soon: theme nights, menus and activities.",
      "Pronto: noches temáticas, menús y actividades de la asociación.",
      "Bientôt : soirées à thème, menus et activités de l'association.",
    ),
    upcomingEvents: pack("Próximos eventos", "Upcoming events", "Próximos eventos", "Prochains événements"),
    pastEvents: pack("Eventos anteriores", "Past events", "Eventos anteriores", "Événements passés"),
    upcomingEmpty: pack(
      "Ainda não há eventos marcados",
      "No events scheduled yet",
      "Todavía no hay eventos programados",
      "Aucun événement prévu pour le moment",
    ),
    followInstagram: pack(
      "Seguir no Instagram",
      "Follow on Instagram",
      "Seguir en Instagram",
      "Suivre sur Instagram",
    ),
    seeUpcomingEvents: pack(
      "Ver próximos eventos",
      "See upcoming events",
      "Ver próximos eventos",
      "Voir les prochains événements",
    ),
    becomeMember: pack("Ser sócio", "Become a member", "Hazte socio", "Devenir membre"),
    becomeMemberTitle: pack("Torna-te sócio", "Become a member", "Hazte socio", "Deviens membre"),
    becomeMemberBody: pack(
      "Apoia a equipa e faz parte da associação.",
      "Support the team and join the association.",
      "Apoya al equipo y forma parte de la asociación.",
      "Soutiens l'équipe et rejoins l'association.",
    ),
    wantMember: pack("Quero ser sócio", "I want to join", "Quiero ser socio", "Je veux adhérer"),
    whatWeDo: pack("O que fazemos", "What we do", "Lo que hacemos", "Ce que nous faisons"),
    addressLabel: pack("Morada", "Address", "Dirección", "Adresse"),
    whenOpen: pack("Quando abre", "When we open", "Cuándo abre", "Quand on ouvre"),
    whereWeAre: pack("Onde estamos", "Where we are", "Dónde estamos", "Où nous sommes"),
    whereWeAreSubtitle: pack(
      "A associação fica num local diferente do ginásio.",
      "The association is in a different place from the gym.",
      "La asociación está en un lugar distinto del gimnasio.",
      "L'association se trouve à un endroit différent du gymnase.",
    ),
    newsAndReservations: pack(
      "Novidades e reservas",
      "News and bookings",
      "Novedades y reservas",
      "Actualités et réservations",
    ),
    associationMapTitle: pack(
      "Associação {clubName}",
      "Association {clubName}",
      "Asociación {clubName}",
      "Association {clubName}",
    ),
    logoAlt: pack(
      "Logótipo da {name}",
      "Logo of {name}",
      "Logotipo de {name}",
      "Logo de {name}",
    ),
    lookingForGym: pack(
      "Procuras o ginásio? Fica em {address}",
      "Looking for the gym? It's at {address}",
      "¿Buscas el gimnasio? Está en {address}",
      "Tu cherches le gymnase ? Il est à {address}",
    ),
    seeGymMap: pack(
      "Ver mapa do ginásio →",
      "See gym map →",
      "Ver mapa del gimnasio →",
      "Voir la carte du gymnase →",
    ),
    reserve: pack(
      "Reservar / Confirmar no WhatsApp",
      "Book / Confirm on WhatsApp",
      "Reservar / Confirmar por WhatsApp",
      "Réserver / Confirmer sur WhatsApp",
    ),
    whatsappMessage: pack(
      "Olá! Gostaria de reservar / confirmar presença em:",
      "Hello! I would like to book / confirm my place at:",
      "¡Hola! Me gustaría reservar / confirmar asistencia a:",
      "Bonjour ! Je voudrais réserver / confirmer ma présence à :",
    ),
    reservePlace: pack("Reservar lugar", "Reserve a spot", "Reservar plaza", "Réserver une place"),
    reserveWhatsapp: pack(
      "Reservar por WhatsApp",
      "Reserve on WhatsApp",
      "Reservar por WhatsApp",
      "Réserver sur WhatsApp",
    ),
    reserveWhatsappPrefill: pack(
      "Olá! Queria reservar para {title} ({data})",
      "Hi! I'd like to reserve for {title} ({data})",
      "¡Hola! Quería reservar para {title} ({data})",
      "Bonjour ! Je voudrais réserver pour {title} ({data})",
    ),
    badgeToday: pack("Hoje", "Today", "Hoy", "Aujourd'hui"),
    badgeTomorrow: pack("Amanhã", "Tomorrow", "Mañana", "Demain"),
    badgeSoon: pack("Faltam {n} dias", "{n} days left", "Faltan {n} días", "Dans {n} jours"),
    dismissAnnouncement: pack(
      "Fechar anúncio",
      "Dismiss announcement",
      "Cerrar anuncio",
      "Fermer l'annonce",
    ),
    nextEventEyebrow: pack(
      "Próximo evento",
      "Next event",
      "Próximo evento",
      "Prochain événement",
    ),
    addToCalendar: pack(
      "Adicionar ao calendário",
      "Add to calendar",
      "Añadir al calendario",
      "Ajouter au calendrier",
    ),
    categories: {
      NOITE_TEMATICA: pack("Noite temática", "Theme night", "Noche temática", "Soirée à thème"),
      EMENTA: pack("Ementa", "Menu", "Menú", "Menu"),
      ATIVIDADE: pack("Atividade", "Activity", "Actividad", "Activité"),
      NOVIDADE: pack("Novidade", "News", "Novedad", "Actualité"),
    },
  },
  sponsors: {
    title: pack("Patrocinadores", "Sponsors", "Patrocinadores", "Sponsors"),
    metaDescription: pack(
      "Parceiros que apoiam a VH Team Fighters.",
      "Partners who support VH Team Fighters.",
      "Socios que apoyan a VH Team Fighters.",
      "Les partenaires qui soutiennent VH Team Fighters.",
    ),
    empty: pack(
      "Em breve: parceiros e patrocinadores da VH Team Fighters.",
      "Coming soon: VH Team Fighters partners and sponsors.",
      "Pronto: socios y patrocinadores de VH Team Fighters.",
      "Bientôt : les partenaires et sponsors de VH Team Fighters.",
    ),
    tiers: {
      OURO: pack("Ouro", "Gold", "Oro", "Or"),
      PRATA: pack("Prata", "Silver", "Plata", "Argent"),
      BRONZE: pack("Bronze", "Bronze", "Bronce", "Bronze"),
    },
  },
  privacy: {
    portugueseOnly: pack(
      "A versão de referência desta política está em português.",
      "This policy is published in Portuguese, which is the reference version.",
      "Esta política se publica en portugués, que es la versión de referencia.",
      "Cette politique est publiée en portugais, qui fait foi.",
    ),
  },
  assistant: {
    title: pack(
      "Assistente VH Team Fighters",
      "VH Team Fighters assistant",
      "Asistente de VH Team Fighters",
      "Assistant VH Team Fighters",
    ),
  },
  dateField: {
    placeholder: pack("dd/mm/aaaa", "dd/mm/yyyy", "dd/mm/aaaa", "jj/mm/aaaa"),
    invalid: pack("Data inválida", "Invalid date", "Fecha no válida", "Date non valide"),
    required: pack("Indique a data", "Enter the date", "Indica la fecha", "Indique la date"),
    notFuture: pack(
      "A data não pode ser futura",
      "The date cannot be in the future",
      "La fecha no puede ser futura",
      "La date ne peut pas être dans le futur",
    ),
    openCalendar: pack("Abrir calendário", "Open calendar", "Abrir calendario", "Ouvrir le calendrier"),
    clear: pack("Limpar data", "Clear date", "Borrar fecha", "Effacer la date"),
    calendar: pack("Calendário", "Calendar", "Calendario", "Calendrier"),
  },
  timeField: {
    placeholder: pack("HH:mm", "HH:mm", "HH:mm", "HH:mm"),
    invalid: pack("Hora inválida", "Invalid time", "Hora no válida", "Heure non valide"),
    required: pack("Indique a hora", "Enter the time", "Indica la hora", "Indique l'heure"),
    openList: pack("Abrir lista de horas", "Open time list", "Abrir lista de horas", "Ouvrir la liste des heures"),
    listLabel: pack("Horas", "Times", "Horas", "Heures"),
  },
  fileUpload: {
    optional: pack("opcional", "optional", "opcional", "facultatif"),
    dropHere: pack("Larga o ficheiro aqui", "Drop the file here", "Suelta el archivo aquí", "Dépose le fichier ici"),
    dragOr: pack("Arrasta uma imagem ou", "Drag an image or", "Arrastra una imagen o", "Glisse une image ou"),
    choose: pack("Escolher ficheiro", "Choose file", "Elegir archivo", "Choisir un fichier"),
    formats: pack("JPG · PNG · WEBP · AVIF", "JPG · PNG · WEBP · AVIF", "JPG · PNG · WEBP · AVIF", "JPG · PNG · WEBP · AVIF"),
    replace: pack("Trocar", "Replace", "Cambiar", "Remplacer"),
    remove: pack("Remover imagem", "Remove image", "Quitar imagen", "Supprimer l'image"),
    uploading: pack("A carregar…", "Uploading…", "Subiendo…", "Envoi…"),
    preview: pack("Pré-visualização", "Preview", "Vista previa", "Aperçu"),
    cropTitle: pack("Recortar imagem", "Crop image", "Recortar imagen", "Recadrer l'image"),
    zoom: pack("Zoom", "Zoom", "Zoom", "Zoom"),
    cancel: pack("Cancelar", "Cancel", "Cancelar", "Annuler"),
    apply: pack("Aplicar", "Apply", "Aplicar", "Appliquer"),
    useOriginal: pack(
      "Usar original (sem cortar)",
      "Use original (no crop)",
      "Usar original (sin recortar)",
      "Utiliser l'original (sans recadrer)",
    ),
    aspectPresets: pack("Proporção", "Aspect ratio", "Proporción", "Proportion"),
    aspectOriginal: pack("Original", "Original", "Original", "Original"),
    aspectSquare: pack("1:1", "1:1", "1:1", "1:1"),
    aspectPortrait: pack("4:5", "4:5", "4:5", "4:5"),
    aspectWide: pack("16:9", "16:9", "16:9", "16:9"),
    unsupported: pack(
      "Formato não suportado. Usa JPEG, PNG, WebP ou AVIF.",
      "Unsupported format. Use JPEG, PNG, WebP or AVIF.",
      "Formato no compatible. Usa JPEG, PNG, WebP o AVIF.",
      "Format non pris en charge. Utilise JPEG, PNG, WebP ou AVIF.",
    ),
    empty: pack("O ficheiro está vazio.", "The file is empty.", "El archivo está vacío.", "Le fichier est vide."),
    tooLarge: pack(
      "A imagem excede o limite de 10 MB.",
      "The image exceeds the 10 MB limit.",
      "La imagen supera el límite de 10 MB.",
      "L'image dépasse la limite de 10 Mo.",
    ),
    uploadFailed: pack(
      "Não foi possível carregar a imagem.",
      "Could not upload the image.",
      "No se pudo subir la imagen.",
      "Impossible d'envoyer l'image.",
    ),
    readFailed: pack(
      "Não foi possível ler a imagem.",
      "Could not read the image.",
      "No se pudo leer la imagen.",
      "Impossible de lire l'image.",
    ),
    cropFailed: pack(
      "Não foi possível recortar a imagem.",
      "Could not crop the image.",
      "No se pudo recortar la imagen.",
      "Impossible de recadrer l'image.",
    ),
    exportFailed: pack(
      "Não foi possível exportar a imagem.",
      "Could not export the image.",
      "No se pudo exportar la imagen.",
      "Impossible d'exporter l'image.",
    ),
  },
  /** Backoffice: site limits and notices (Definições, Horários, Página inicial, Patrocinadores). */
  siteLimits: {
    rangeError: pack(
      "Indica um número inteiro entre {min} e {max}.",
      "Enter a whole number between {min} and {max}.",
      "Indica un número entero entre {min} y {max}.",
      "Indique un nombre entier entre {min} et {max}.",
    ),
    save: pack("Guardar", "Save", "Guardar", "Enregistrer"),
    saving: pack("A guardar…", "Saving…", "Guardando…", "Enregistrement…"),
    loading: pack("A carregar...", "Loading...", "Cargando...", "Chargement..."),
    appShortName: pack("Nome curto da app", "Short app name", "Nombre corto de la app", "Nom court de l'app"),
    appShortNameHelp: pack(
      "Nome que aparece por baixo do ícone quando a gestão é instalada no telemóvel. Até 12 caracteres. Em branco, fica «VHTF».",
      "Name shown under the icon when the back office is installed on a phone. Up to 12 characters. Blank keeps «VHTF».",
      "Nombre que aparece bajo el icono cuando la gestión se instala en el móvil. Hasta 12 caracteres. En blanco, queda «VHTF».",
      "Nom affiché sous l'icône quand la gestion est installée sur le téléphone. 12 caractères maximum. Vide, reste «VHTF».",
    ),
    appShortNameTooLong: pack(
      "O nome curto da app tem no máximo 12 caracteres.",
      "The short app name has at most 12 characters.",
      "El nombre corto de la app tiene como máximo 12 caracteres.",
      "Le nom court de l'app compte au maximum 12 caractères.",
    ),
    associationBarDays: pack(
      "Dias de aviso do próximo evento",
      "Days of notice for the next event",
      "Días de aviso del próximo evento",
      "Jours d'annonce du prochain événement",
    ),
    associationBarDaysHelp: pack(
      "Quantos dias antes de um evento da associação aparece a barra no topo do site. De 0 a 60; 0 desliga a barra.",
      "How many days before an association event the bar shows at the top of the site. From 0 to 60; 0 turns the bar off.",
      "Cuántos días antes de un evento de la asociación aparece la barra en la parte superior del sitio. De 0 a 60; 0 desactiva la barra.",
      "Combien de jours avant un événement de l'association la barre apparaît en haut du site. De 0 à 60 ; 0 désactive la barre.",
    ),
    notificationsTitle: pack("Notificações", "Notifications", "Notificaciones", "Notifications"),
    notificationsIntro: pack(
      "Para onde vão os avisos de novos pedidos de inscrição feitos no site.",
      "Where notices of new sign-up requests made on the site are sent.",
      "A dónde van los avisos de nuevas solicitudes de inscripción hechas en el sitio.",
      "Où sont envoyés les avis des nouvelles demandes d'inscription faites sur le site.",
    ),
    enrollmentEmail: pack(
      "Email que recebe os pedidos de inscrição",
      "Email that receives sign-up requests",
      "Email que recibe las solicitudes de inscripción",
      "E-mail qui reçoit les demandes d'inscription",
    ),
    enrollmentEmailHelp: pack(
      "Em branco, usamos o email definido no servidor ou, se não existir, o email da página Contactos.",
      "If blank, we use the email set on the server or, if there is none, the email on the Contacts page.",
      "En blanco, usamos el email definido en el servidor o, si no existe, el email de la página Contactos.",
      "Vide, nous utilisons l'e-mail défini sur le serveur ou, à défaut, l'e-mail de la page Contacts.",
    ),
    enrollmentEmailInvalid: pack(
      "Indica um email válido, por exemplo inscricoes@clube.pt.",
      "Enter a valid email, for example signups@club.com.",
      "Indica un email válido, por ejemplo inscripciones@club.es.",
      "Indique un e-mail valide, par exemple inscriptions@club.fr.",
    ),
    enrollmentEmailMissing: pack(
      "Nenhum email recebe os pedidos de inscrição.",
      "No email receives the sign-up requests.",
      "Ningún email recibe las solicitudes de inscripción.",
      "Aucun e-mail ne reçoit les demandes d'inscription.",
    ),
    enrollmentEmailMissingHelp: pack(
      "Indica um email acima ou preenche o email na página Contactos.",
      "Enter an email above or fill in the email on the Contacts page.",
      "Indica un email arriba o rellena el email en la página Contactos.",
      "Indique un e-mail ci-dessus ou renseigne l'e-mail sur la page Contacts.",
    ),
    scheduleTitle: pack(
      "Avisos de alterações ao horário",
      "Schedule change notices",
      "Avisos de cambios de horario",
      "Annonces de changements d'horaire",
    ),
    scheduleNoticeDays: pack(
      "Dias de antecedência dos avisos",
      "Days of advance notice",
      "Días de antelación de los avisos",
      "Jours d'anticipation des annonces",
    ),
    scheduleNoticeDaysHelp: pack(
      "Quantos dias depois desta semana o site já avisa de feriados e horários especiais. De 1 a 60.",
      "How many days after this week the site already announces holidays and special hours. From 1 to 60.",
      "Cuántos días después de esta semana el sitio ya avisa de festivos y horarios especiales. De 1 a 60.",
      "Combien de jours après cette semaine le site annonce déjà les jours fériés et horaires spéciaux. De 1 à 60.",
    ),
    homeTitle: pack(
      "Quantidades na página inicial",
      "Amounts on the home page",
      "Cantidades en la página de inicio",
      "Quantités sur la page d'accueil",
    ),
    homeNewsCount: pack("Número de notícias", "Number of news items", "Número de noticias", "Nombre d'actualités"),
    homeNewsCountHelp: pack(
      "Notícias mais recentes mostradas no bloco «Notícias». De 1 a 12.",
      "Latest news shown in the «News» block. From 1 to 12.",
      "Noticias más recientes mostradas en el bloque «Noticias». De 1 a 12.",
      "Dernières actualités affichées dans le bloc «Actualités». De 1 à 12.",
    ),
    homeEventsCount: pack(
      "Número de próximos eventos",
      "Number of upcoming events",
      "Número de próximos eventos",
      "Nombre d'événements à venir",
    ),
    homeEventsCountHelp: pack(
      "Só aparecem eventos de hoje em diante, do mais próximo para o mais distante. De 1 a 12.",
      "Only events from today onwards are shown, soonest first. From 1 to 12.",
      "Solo aparecen eventos de hoy en adelante, del más próximo al más lejano. De 1 a 12.",
      "Seuls les événements à partir d'aujourd'hui apparaissent, du plus proche au plus lointain. De 1 à 12.",
    ),
    homeFeaturedMax: pack(
      "Máximo em destaque por bloco",
      "Most featured per block",
      "Máximo destacado por bloque",
      "Maximum mis en avant par bloc",
    ),
    homeFeaturedMaxHelp: pack(
      "Quantas modalidades, treinadores e lutadores podem ser destacados na página inicial (cada grupo conta à parte). De 1 a 12.",
      "How many disciplines, coaches and fighters can be featured on the home page (each group counts separately). From 1 to 12.",
      "Cuántas modalidades, entrenadores y luchadores pueden destacarse en la página de inicio (cada grupo cuenta aparte). De 1 a 12.",
      "Combien de disciplines, entraîneurs et combattants peuvent être mis en avant sur la page d'accueil (chaque groupe compte à part). De 1 à 12.",
    ),
    sponsorsTitle: pack(
      "Patrocinadores no rodapé do site",
      "Sponsors at the bottom of the site",
      "Patrocinadores al pie del sitio",
      "Sponsors en bas du site",
    ),
    footerSponsorsMax: pack(
      "Máximo de patrocinadores no rodapé",
      "Most sponsors at the bottom of the site",
      "Máximo de patrocinadores al pie del sitio",
      "Maximum de sponsors en bas du site",
    ),
    footerSponsorsMaxHelp: pack(
      "Pela ordem da lista. De 0 a 24; 0 esconde a faixa de patrocinadores no rodapé.",
      "In list order. From 0 to 24; 0 hides the sponsors strip at the bottom of the site.",
      "En el orden de la lista. De 0 a 24; 0 oculta la franja de patrocinadores al pie del sitio.",
      "Dans l'ordre de la liste. De 0 à 24 ; 0 masque la bande des sponsors en bas du site.",
    ),
  },
} as const;

/** The dictionary with every pt/en/es/fr pack replaced by one string. */
type Localized<T> = T extends Pack
  ? string
  : T extends readonly (infer U)[]
    ? Localized<U>[]
    : { [K in keyof T]: Localized<T[K]> };

export type Messages = Omit<Localized<typeof UI_COPY>, "nav" | "weekdays" | "weekdaysShort"> & {
  /** Looked up by any href / weekday code; unknown keys are undefined. */
  nav: Record<string, string>;
  weekdays: Record<string, string>;
  weekdaysShort: Record<string, string>;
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

export function weekdayShortLabel(day: string, locale: PublicLocale): string {
  return t(locale).weekdaysShort[day] ?? day;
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
