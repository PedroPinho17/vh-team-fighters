/** «Documentos do assistente»: limits and pt-PT messages (shared by API and tests). */

/** Largest PDF accepted (bytes). Same as the CV PDFs. */
export const ASSISTANT_DOC_MAX_BYTES = 10 * 1024 * 1024;
/** Pages read from one PDF. */
export const ASSISTANT_DOC_MAX_PAGES = 300;
/** Documents kept at once. */
export const ASSISTANT_DOC_MAX_COUNT = 100;
/** Characters kept per page (search and model). */
export const ASSISTANT_DOC_PAGE_CHARS = 20_000;
export const ASSISTANT_DOC_NAME_MAX = 120;
/** Pages returned by one search. */
export const ASSISTANT_DOC_SEARCH_LIMIT = 5;
/** Characters of one page sent to the model. */
export const ASSISTANT_DOC_EXCERPT_CHARS = 1800;
/** Searches one question may run. */
export const ASSISTANT_DOC_SEARCHES_PER_QUESTION = 3;
export const ASSISTANT_DOC_QUERY_MAX = 300;

export const DOC_MISSING_FILE = "Escolhe um ficheiro PDF.";
export const DOC_TOO_LARGE = "O PDF tem de ter no máximo 10 MB.";
export const DOC_NOT_PDF = "O ficheiro não é um PDF válido.";
export const DOC_ENCRYPTED = "O PDF está protegido com palavra-passe. Guarda uma cópia sem proteção e tenta outra vez.";
export const DOC_TOO_MANY_PAGES = `O PDF tem mais de ${ASSISTANT_DOC_MAX_PAGES} páginas. Divide-o em partes mais pequenas.`;
export const DOC_UNREADABLE = "Não foi possível ler o PDF. Confirma que abre no computador e tenta outra vez.";
export const DOC_TOO_MANY = `Já há ${ASSISTANT_DOC_MAX_COUNT} documentos. Apaga algum antes de juntar outro.`;
export const DOC_NOT_FOUND = "Documento não encontrado.";
export const DOC_FILE_UNAVAILABLE = "O ficheiro deste documento não está disponível agora.";
export const DOC_NAME_REQUIRED = "Indica um nome para o documento.";
export const DOC_VISIBILITY_INVALID = "Escolhe se o documento é Público ou Interno.";
