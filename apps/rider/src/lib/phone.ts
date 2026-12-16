/**
 * Namibian mobile numbers. Riders type them the local way ("81 234 5678" or
 * "081 234 5678"); the app sends them in E.164 ("+264812345678").
 */
const COUNTRY_CODE = "264";
const NATIONAL_LENGTH = 9;

/** The 9-digit national number, or as many digits as were typed. */
function nationalDigits(input: string): string {
  let digits = input.replace(/\D/g, "");
  if (digits.startsWith(COUNTRY_CODE) && digits.length > NATIONAL_LENGTH) {
    digits = digits.slice(COUNTRY_CODE.length);
  }
  if (digits.startsWith("0")) digits = digits.slice(1);
  return digits;
}

/** What's wrong with the number, in words for the rider, or null when it's fine. */
export function phoneProblem(input: string): string | null {
  const digits = nationalDigits(input);
  if (digits.length === 0) return "Enter your phone number";
  if (digits.length > NATIONAL_LENGTH)
    return "That's too many digits for a Namibian number";
  if (!digits.startsWith("8")) return "Enter a mobile number, like 81 234 5678";
  if (digits.length < NATIONAL_LENGTH)
    return "Enter all 9 digits, like 81 234 5678";
  return null;
}

export function toE164(input: string): string {
  return `+${COUNTRY_CODE}${nationalDigits(input)}`;
}

/** "81 234 5678", built up as the rider types. */
export function formatLocal(input: string): string {
  const digits = nationalDigits(input).slice(0, NATIONAL_LENGTH);
  return [digits.slice(0, 2), digits.slice(2, 5), digits.slice(5)]
    .filter(Boolean)
    .join(" ");
}

/** "+264 81 234 5678" for showing a saved number. */
export function formatInternational(e164: string): string {
  return `+${COUNTRY_CODE} ${formatLocal(e164)}`;
}
