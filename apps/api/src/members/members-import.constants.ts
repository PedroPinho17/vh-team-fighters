export const IMPORT_MAX_BYTES = 2 * 1024 * 1024;
export const IMPORT_MAX_ROWS = 500;
export const IMPORT_RATE_LIMIT = 10;
export const IMPORT_RATE_WINDOW_MS = 10 * 60 * 1000;
export const IMPORT_PREVIEW_RATE_LIMIT = 30;
export const IMPORT_PREVIEW_RATE_WINDOW_MS = 10 * 60 * 1000;
export const IMPORT_RATE_LIMITED =
  "Demasiados pedidos de importação. Espera alguns minutos e tenta novamente.";
export const IMPORT_ROW_CREATE_FAILED = "Não foi possível criar o atleta nesta linha.";

export const IMPORT_XLSX_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
export const IMPORT_TEMPLATE_FILENAME = "modelo-atletas-vh.xlsx";

export const IMPORT_FILE_TOO_LARGE = "O ficheiro é demasiado grande (máximo 2 MB).";
export const IMPORT_TOO_MANY_ROWS = "O ficheiro tem demasiadas linhas (máximo 500 atletas).";
export const IMPORT_EMPTY_FILE = "O ficheiro não tem linhas de dados para importar.";
export const IMPORT_INVALID_FORMAT =
  "Formato inválido. Usa um ficheiro Excel (.xlsx) ou CSV (.csv) em UTF-8.";
export const IMPORT_OPTIONS_INVALID = "Opções de importação inválidas.";

export const CANONICAL_IMPORT_FIELDS = [
  "fullName",
  "email",
  "phone",
  "nif",
  "birthDate",
  "joinedAt",
  "modalities",
  "status",
  "monthlyFeeEur",
  "registrationMode",
  "exemptReason",
  "isMember",
  "memberNumber",
  "membershipPlan",
  "guardianName",
  "guardianPhone",
  "guardianEmail",
  "address",
  "notes",
] as const;

export type CanonicalImportField = (typeof CANONICAL_IMPORT_FIELDS)[number];

export const IMPORT_FIELD_LABELS_PT: Record<CanonicalImportField, string> = {
  fullName: "Nome completo",
  email: "Email",
  phone: "Telefone",
  nif: "NIF",
  birthDate: "Data de nascimento",
  joinedAt: "Data de entrada",
  modalities: "Modalidades",
  status: "Estado",
  monthlyFeeEur: "Mensalidade (€)",
  registrationMode: "Taxa de inscrição",
  exemptReason: "Motivo da isenção",
  isMember: "Sócio",
  memberNumber: "N.º Sócio",
  membershipPlan: "Plano de quota",
  guardianName: "Encarregado nome",
  guardianPhone: "Encarregado telefone",
  guardianEmail: "Encarregado email",
  address: "Morada",
  notes: "Notas",
};

/** Normalized header aliases → canonical field. */
export const HEADER_ALIASES: Record<string, CanonicalImportField> = {
  "nome completo": "fullName",
  nome: "fullName",
  name: "fullName",
  "full name": "fullName",
  fullname: "fullName",
  email: "email",
  "e-mail": "email",
  correio: "email",
  telefone: "phone",
  telemovel: "phone",
  phone: "phone",
  mobile: "phone",
  nif: "nif",
  contribuinte: "nif",
  "data de nascimento": "birthDate",
  nascimento: "birthDate",
  "birth date": "birthDate",
  birthday: "birthDate",
  "data de entrada": "joinedAt",
  entrada: "joinedAt",
  joined: "joinedAt",
  "join date": "joinedAt",
  modalidades: "modalities",
  modality: "modalities",
  modalidade: "modalities",
  estado: "status",
  status: "status",
  "mensalidade (€)": "monthlyFeeEur",
  mensalidade: "monthlyFeeEur",
  "mensalidade (e)": "monthlyFeeEur",
  fee: "monthlyFeeEur",
  monthly: "monthlyFeeEur",
  "taxa de inscricao": "registrationMode",
  inscricao: "registrationMode",
  registration: "registrationMode",
  "motivo da isencao": "exemptReason",
  motivo: "exemptReason",
  reason: "exemptReason",
  socio: "isMember",
  member: "isMember",
  "n.o socio": "memberNumber",
  "n socio": "memberNumber",
  "numero de socio": "memberNumber",
  "member number": "memberNumber",
  "plano de quota": "membershipPlan",
  plano: "membershipPlan",
  "membership plan": "membershipPlan",
  "encarregado nome": "guardianName",
  "guardian name": "guardianName",
  "encarregado telefone": "guardianPhone",
  "guardian phone": "guardianPhone",
  "encarregado email": "guardianEmail",
  "guardian email": "guardianEmail",
  morada: "address",
  address: "address",
  notas: "notes",
  notes: "notes",
};

export const TEMPLATE_HEADERS = [
  IMPORT_FIELD_LABELS_PT.fullName,
  IMPORT_FIELD_LABELS_PT.email,
  IMPORT_FIELD_LABELS_PT.phone,
  IMPORT_FIELD_LABELS_PT.nif,
  IMPORT_FIELD_LABELS_PT.birthDate,
  IMPORT_FIELD_LABELS_PT.joinedAt,
  IMPORT_FIELD_LABELS_PT.modalities,
  IMPORT_FIELD_LABELS_PT.status,
  IMPORT_FIELD_LABELS_PT.monthlyFeeEur,
  IMPORT_FIELD_LABELS_PT.registrationMode,
  IMPORT_FIELD_LABELS_PT.isMember,
  IMPORT_FIELD_LABELS_PT.memberNumber,
  IMPORT_FIELD_LABELS_PT.membershipPlan,
  IMPORT_FIELD_LABELS_PT.guardianName,
  IMPORT_FIELD_LABELS_PT.guardianPhone,
  IMPORT_FIELD_LABELS_PT.guardianEmail,
  IMPORT_FIELD_LABELS_PT.address,
  IMPORT_FIELD_LABELS_PT.notes,
] as const;
