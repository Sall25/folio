// Search over titles that forgives mistakes. Pure, synchronous, no React.
//
// A query is split into words; every word must be found. A word is found, best
// first, as: a prefix of a word of the text ("rea" in "Reading List"), a
// piece of the text, letters in order ("rdl" in "Reading List"), or a word
// with a typo or two ("raeding", "mocking bird"). The score says how good the
// find was, so the list can be sorted by it, and `tier` says which kind it
// was, so the typo finds can be shown apart as "similar".
//
// Accents and case are ignored: "ecole" finds "École".

export type MatchTier = "prefix" | "substring" | "letters" | "typo";

export interface FuzzyHit {
  score: number;
  /** The weakest kind of find among the query's words. */
  tier: MatchTier;
  /** Characters of the text to highlight. */
  indices: number[];
}

const TIER_ORDER: MatchTier[] = ["prefix", "substring", "letters", "typo"];

/** Lower case, accents off, one character for one character (so indices still
 *  point into the original text). */
export function normalize(text: string): string {
  let out = "";
  for (const ch of text) {
    const base = ch.normalize("NFD").charAt(0).toLowerCase();
    // A character that expands (ß, ﬁ…) keeps its slot as it was.
    out += ch.length === base.length ? base : ch.toLowerCase().charAt(0);
  }
  return out;
}

interface Word {
  text: string;
  start: number;
}

function wordsOf(t: string): Word[] {
  const out: Word[] = [];
  for (const m of t.matchAll(/[\p{L}\p{N}]+/gu)) {
    out.push({ text: m[0], start: m.index ?? 0 });
  }
  return out;
}

/** How many mistakes a word of this length is allowed. */
export function allowedEdits(length: number): number {
  if (length >= 8) return 2;
  if (length >= 4) return 1;
  return 0;
}

/** Edit distance (insert, delete, replace, swap two neighbours), giving up
 *  once it is past `max`. */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const n = a.length;
  const m = b.length;
  let prev2: number[] = [];
  let prev: number[] = Array.from({ length: m + 1 }, (_, j) => j);
  for (let i = 1; i <= n; i++) {
    const cur: number[] = [i];
    let rowMin = i;
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (
        i > 1 &&
        j > 1 &&
        a[i - 1] === b[j - 2] &&
        a[i - 2] === b[j - 1]
      ) {
        v = Math.min(v, prev2[j - 2] + 1);
      }
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[m];
}

/** The letters of `word` that line up with `token` (longest common run of
 *  letters in order), as positions in `word`. */
function alignedLetters(token: string, word: string): number[] {
  const n = token.length;
  const m = word.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () =>
    new Array<number>(m + 1).fill(0),
  );
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++)
      dp[i][j] =
        token[i - 1] === word[j - 1]
          ? dp[i - 1][j - 1] + 1
          : Math.max(dp[i - 1][j], dp[i][j - 1]);
  const out: number[] = [];
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    if (token[i - 1] === word[j - 1]) {
      out.push(j - 1);
      i--;
      j--;
    } else if (dp[i - 1][j] >= dp[i][j - 1]) i--;
    else j--;
  }
  return out.reverse();
}

interface TokenHit {
  score: number;
  tier: MatchTier;
  indices: number[];
}

function range(start: number, length: number): number[] {
  return Array.from({ length }, (_, i) => start + i);
}

function matchToken(
  token: string,
  t: string,
  words: Word[],
  allowTypos: boolean,
): TokenHit | null {
  // 1. Start of a word. The earlier the word, and the more of it typed, the
  //    better.
  for (let w = 0; w < words.length; w++) {
    const word = words[w];
    if (word.text.startsWith(token)) {
      const whole = word.text.length === token.length ? 60 : 0;
      return {
        score: 700 + whole - Math.min(w, 8) * 10,
        tier: "prefix",
        indices: range(word.start, token.length),
      };
    }
  }

  // 2. Anywhere in the text.
  const at = t.indexOf(token);
  if (at >= 0) {
    return {
      score: 500 - Math.min(at, 100),
      tier: "substring",
      indices: range(at, token.length),
    };
  }

  // 3. The letters in order ("rdl"), starting each as close to the last as
  //    can be. Short words would match everything, so two letters or more.
  if (token.length >= 2) {
    const idx: number[] = [];
    let from = 0;
    for (const ch of token) {
      const p = t.indexOf(ch, from);
      if (p < 0) {
        idx.length = 0;
        break;
      }
      idx.push(p);
      from = p + 1;
    }
    if (idx.length === token.length) {
      const span = idx[idx.length - 1] - idx[0] + 1;
      // Tight runs and word starts are what someone means by "rdl".
      const starts = idx.filter(
        (p) => p === 0 || !/[\p{L}\p{N}]/u.test(t[p - 1]),
      ).length;
      // Scattered letters across a long title are noise, unless they are
      // the starts of words ("rdl" for "Reading List").
      const extra = span - token.length;
      if (extra <= token.length + 2 || starts >= 2) {
        return {
          score: 300 - extra * 3 + starts * 12,
          tier: "letters",
          indices: idx,
        };
      }
    }
  }

  // 4. A typo: a word that is a mistake or two away, or whose start is (the
  //    word being typed still).
  if (allowTypos) {
    const max = allowedEdits(token.length);
    if (max > 0) {
      let best: { d: number; word: Word; len: number } | null = null;
      for (const word of words) {
        for (const len of [token.length, token.length + 1, token.length - 1]) {
          if (len < 1 || len > word.text.length) continue;
          const d = editDistance(token, word.text.slice(0, len), max);
          // The same first letter is nearly always right: people rarely
          // miss that one, and it keeps the list short.
          if (d <= max && word.text[0] === token[0]) {
            if (!best || d < best.d) best = { d, word, len };
          }
        }
        // Whole word, for words longer than what was typed.
        if (word.text.length > token.length + 1) continue;
      }
      if (best) {
        const part = best.word.text.slice(0, best.len);
        const letters = alignedLetters(token, part).map(
          (p) => best!.word.start + p,
        );
        return {
          score: 200 - best.d * 45,
          tier: "typo",
          indices: letters,
        };
      }
    }
  }
  return null;
}

/** Search one text. Null when some word of the query is not found. */
export function fuzzyScore(
  query: string,
  text: string,
  options: { typos?: boolean } = {},
): FuzzyHit | null {
  const tokens = normalize(query).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return null;
  const t = normalize(text);
  const words = wordsOf(t);
  const allowTypos = options.typos !== false;

  let total = 0;
  let worst = 0;
  const indices = new Set<number>();
  for (const token of tokens) {
    const hit = matchToken(token, t, words, allowTypos);
    if (!hit) return null;
    total += hit.score;
    worst = Math.max(worst, TIER_ORDER.indexOf(hit.tier));
    hit.indices.forEach((i) => indices.add(i));
  }
  let score = total / tokens.length;
  // The whole title typed, in order, from its start.
  const joined = tokens.join(" ");
  if (t === joined) score += 400;
  else if (t.startsWith(joined)) score += 150;
  return {
    score,
    tier: TIER_ORDER[worst],
    indices: [...indices].sort((a, b) => a - b),
  };
}
