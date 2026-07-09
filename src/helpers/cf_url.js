/**
 * Extracts the Codeforces problem code from a CF URL path.
 * @param {string} url  pathname, e.g. "/contest/998/problem/D"
 * @returns {Promise<string>}  e.g. "998D"
 */
export async function extractProblemCode(url) {
  const m = url.match(
    /\/problemset\/problem\/(\d+)\/(.+)|\/contest\/(\d+)\/problem\/(.+)/i,
  );
  if (!m) throw new Error(`unrecognised CF URL: ${url}`);
  if (m[1]) return m[1] + m[2];
  if (m[3]) return m[3] + m[4];
  throw new Error(`unrecognised CF URL: ${url}`);
}
