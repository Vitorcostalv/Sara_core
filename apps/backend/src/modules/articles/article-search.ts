const dimensions = 384;
const stop = new Set("para pelo pela porque com como das dos uma uns esse essa seus suas entre quais quando qual onde que sobre sao foi tem por mais pode nos nas nao the and for are what how which from that this".split(" "));

export function terms(text: string): string[] {
  const words = text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [];
  return words.filter(word => !stop.has(word)).map(word => word.length > 4 ? word.replace(/s$/, "") : word);
}

/** Version 1: local, deterministic lexical feature hashing, not a semantic model. */
export function lexicalVector(text: string): number[] {
  const v = Array<number>(dimensions).fill(0);
  for (const word of terms(text)) {
    let hash = 2166136261;
    for (const c of word) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
    const index = (hash >>> 0) % dimensions; v[index] = (v[index] ?? 0) + ((hash >>> 31) === 0 ? 1 : -1);
  }
  const norm = Math.hypot(...v);
  return norm ? v.map(x => x / norm) : v;
}

export function passages(pages: readonly { page: number; text: string }[]) {
  return pages.flatMap(({page, text}) => {
    const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
    const chunks: { page: number; body: string; vector: number[] }[] = [];
    for (let start = 0; start < words.length; start += 105) {
      const body = words.slice(start, start + 130).join(" ");
      if (terms(body).length >= 3) chunks.push({ page, body, vector: lexicalVector(body) });
      if (start + 130 >= words.length) break;
    }
    return chunks;
  });
}

export type Passage = { article_id: string; title: string; page: number; ordinal: number; body: string; lexical_vector: number[] };
export function searchPassages(question: string, records: Passage[]) {
  const q = new Set(terms(question));
  if (!q.size) return [];
  const v = lexicalVector(question);
  return records.flatMap(row => {
    const words = new Set(terms(row.body));
    const hits = [...q].filter(term => words.has(term)).length;
    const coverage = hits / q.size;
    if (!hits || (q.size > 1 && (coverage < 0.45 || hits < 2))) return [];
    const cosine = row.lexical_vector.reduce((acc, x, i) => acc + x * (v[i] ?? 0), 0);
    if (cosine <= 0.03) return [];
    return [{ row, score: coverage * 0.65 + cosine * 0.35 }];
  }).sort((a, b) => b.score - a.score || a.row.article_id.localeCompare(b.row.article_id) || a.row.ordinal - b.row.ordinal)
    .filter(({ row }, i, all) => all.findIndex(({row: previous}) => previous.article_id === row.article_id && previous.page === row.page) === i)
    .slice(0, 4).map(({row}, index) => ({
      id: index + 1, articleId: row.article_id, title: row.title, page: row.page, excerpt: row.body.slice(0, 1400)
    }));
}

export function citedOrNull(text: string, allowed: readonly number[]) {
  // Reject malformed output, missing references, and references to any unprovided source.
  if (!text.trim() || text.length > 4000) return null;
  const used = [...text.matchAll(/\[(\d+)\]/g)].map(match => Number(match[1]));
  return used.length && used.every(id => allowed.includes(id)) ? text.trim() : null;
}
