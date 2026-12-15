/**
 * Two letters for an avatar without a photo: first and last name («Admin VH» → «AV»),
 * the first two letters of a single name («Pedro» → «PE»), «?» without a name.
 */
export function userInitials(name: string | null | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "?";
  const letters =
    words.length === 1 ? Array.from(words[0]).slice(0, 2) : [Array.from(words[0])[0], Array.from(words[words.length - 1])[0]];
  return letters.join("").toLocaleUpperCase("pt-PT");
}
