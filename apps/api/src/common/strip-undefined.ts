/**
 * Drop keys whose value is `undefined`.
 *
 * Validated DTO instances carry every declared field as an own property (ES2022
 * class fields), so `Object.assign(entity, dto)` would copy `undefined` over
 * loaded values. TypeORM skips them in the UPDATE, but the returned entity
 * would lose those keys in the JSON response. `null` is kept (explicit clear).
 */
export function stripUndefined<T extends object>(input: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(input).filter(([, value]) => value !== undefined),
  ) as Partial<T>;
}
