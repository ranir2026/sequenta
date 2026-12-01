// Supabase keeps passwords as bcrypt hashes, which read only the first 72 bytes, so it turns longer
// ones away. Bytes, not characters: an accented letter takes two and an emoji four.
export const MAX_PASSWORD_BYTES = 72;
export const passwordTooLong = (password) => new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES;
export const TOO_LONG_TEXT = `Use at most ${MAX_PASSWORD_BYTES} characters. Emoji and accented letters count as two to four.`;
