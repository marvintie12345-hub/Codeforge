/**
 * Lightweight fuzzy matcher in the spirit of VS Code's command palette:
 * subsequence matching with bonuses for consecutive characters and word starts.
 * Returns null when the query does not match.
 */
export function fuzzyScore(query: string, text: string): number | null {
  if (!query) return 0;
  const q = query.toLowerCase();
  const t = text.toLowerCase();
  const direct = t.indexOf(q);
  if (direct !== -1) {
    let bonus = 100 - direct * 0.5;
    if (direct === 0 || /[\s/\-_.]/.test(t[direct - 1])) bonus += 40;
    return bonus + q.length;
  }
  let score = 0;
  let ti = 0;
  let consecutive = 0;
  for (let qi = 0; qi < q.length; qi++) {
    const ch = q[qi];
    if (ch === " ") continue;
    let found = -1;
    for (; ti < t.length; ti++) {
      if (t[ti] === ch) {
        found = ti;
        break;
      }
    }
    if (found === -1) return null;
    const atWordStart = found === 0 || /[\s/\-_.:]/.test(t[found - 1]);
    if (consecutive > 0) {
      consecutive++;
      score += 4 + consecutive;
    } else {
      consecutive = 1;
      score += 1;
    }
    if (atWordStart) score += 8;
    ti = found + 1;
  }
  return score;
}

export interface ScoredItem<T> {
  item: T;
  score: number;
}

export function fuzzyFilter<T>(query: string, items: T[], textOf: (item: T) => string): T[] {
  const scored: ScoredItem<T>[] = [];
  for (const item of items) {
    const score = fuzzyScore(query, textOf(item));
    if (score !== null) scored.push({ item, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.map(s => s.item);
}
