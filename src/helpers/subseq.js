/**
 * Returns true when `text` contains `pattern` as a subsequence
 * (characters of pattern appear in text in order, not necessarily contiguous).
 * Both arguments are expected to be already lowercased.
 * @param {string} text
 * @param {string} pattern
 * @returns {boolean}
 */
export function includesSubseq(text, pattern) {
  let p = pattern.length - 1;
  for (let i = text.length - 1; i >= 0 && p >= 0; i--) {
    if (text[i] === pattern[p]) p--;
  }
  return p < 0;
}
