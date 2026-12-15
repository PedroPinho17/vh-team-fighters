import { pack } from "./pack";

/** Public enrollment form. */
export const ENROLLMENT_COPY = {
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
} as const;
