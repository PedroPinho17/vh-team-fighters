/** Stop browser / password-manager identity autofill on forms for someone else's data. */
export const ANTI_AUTOFILL_INPUT = {
  autoComplete: "off" as const,
  "data-1p-ignore": true,
  "data-lpignore": "true",
  "data-bwignore": true,
  "data-form-type": "other",
} as const;

export const ANTI_AUTOFILL_FORM = {
  autoComplete: "off" as const,
} as const;
