import { BadRequestException, ValidationError } from "@nestjs/common";

const MESSAGE_MAP: Array<[RegExp, string]> = [
  [/uuid is expected/i, "Identificador inválido."],
  [/must be a UUID/i, "Identificador inválido."],
  [/must be an integer/i, "Indique um número inteiro."],
  [/must be a boolean/i, "Indique sim ou não."],
  [/must be a string/i, "Texto inválido."],
  [/should not be empty/i, "Campo obrigatório."],
  [/must not be greater than/i, "Valor demasiado alto."],
  [/must not be less than/i, "Valor demasiado baixo."],
];

export function mapValidationMessage(message: string): string {
  const trimmed = message.trim();
  for (const [pattern, pt] of MESSAGE_MAP) {
    if (pattern.test(trimmed)) return pt;
  }
  return trimmed;
}

function flattenErrors(errors: ValidationError[], prefix = ""): string[] {
  const out: string[] = [];
  for (const err of errors) {
    const path = prefix ? `${prefix}.${err.property}` : err.property;
    if (err.constraints) {
      for (const msg of Object.values(err.constraints)) {
        out.push(mapValidationMessage(msg));
      }
    }
    if (err.children?.length) out.push(...flattenErrors(err.children, path));
  }
  return out;
}

export function validationExceptionFactory(errors: ValidationError[]) {
  const messages = [...new Set(flattenErrors(errors))];
  return new BadRequestException(messages.length ? messages : ["Dados inválidos."]);
}