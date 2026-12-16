// A small tokenizer for formulas, for the editor: where things are, what
// scope the caret is in. It does not evaluate and it does not parse (the
// engine does that); it only has to be right about strings, brackets and
// names, so the editor can point at them.

export type TokenKind =
  | "string"
  | "number"
  | "ident"
  | "op"
  | "open"
  | "close"
  | "comma"
  | "dot"
  | "other";

export interface Token {
  kind: TokenKind;
  text: string;
  from: number;
  to: number;
  /** Strings only: false when the closing quote is missing. */
  closed?: boolean;
}

const OPERATORS = /^(==|!=|>=|<=|&&|\|\||[+\-*/^%<>!?:=&|])/;

export function tokenize(src: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      let j = i + 1;
      let closed = false;
      while (j < src.length) {
        if (src[j] === "\\") {
          j += 2;
          continue;
        }
        if (src[j] === ch) {
          closed = true;
          j++;
          break;
        }
        j++;
      }
      j = Math.min(j, src.length);
      tokens.push({
        kind: "string",
        text: src.slice(i, j),
        from: i,
        to: j,
        closed,
      });
      i = j;
      continue;
    }
    const rest = src.slice(i);
    let m: RegExpMatchArray | null;
    if ((m = rest.match(/^\d+(\.\d+)?/))) {
      tokens.push({ kind: "number", text: m[0], from: i, to: i + m[0].length });
      i += m[0].length;
    } else if ((m = rest.match(/^[A-Za-z_][A-Za-z0-9_]*/))) {
      tokens.push({ kind: "ident", text: m[0], from: i, to: i + m[0].length });
      i += m[0].length;
    } else if ((m = rest.match(OPERATORS))) {
      tokens.push({ kind: "op", text: m[0], from: i, to: i + m[0].length });
      i += m[0].length;
    } else {
      const kind: TokenKind =
        ch === "(" || ch === "["
          ? "open"
          : ch === ")" || ch === "]"
            ? "close"
            : ch === ","
              ? "comma"
              : ch === "."
                ? "dot"
                : "other";
      tokens.push({ kind, text: ch, from: i, to: i + 1 });
      i++;
    }
  }
  return tokens;
}

/** The text of a closed string token, without its quotes or escapes. */
export function stringValue(token: Token): string {
  const inner = token.text.slice(1, token.closed ? -1 : undefined);
  return inner.replace(/\\(.)/g, "$1");
}

// ─── calls ────────────────────────────────────────────────────────────────────

export interface Call {
  name: string;
  nameToken: Token;
  /** Written as `list.name(…)` rather than `name(list, …)`. */
  isMethod: boolean;
  /** The tokens of each argument, at the call's own level. */
  args: Token[][];
  /** The `)` that closes it; null while it is still open. */
  close: Token | null;
}

interface Frame {
  call: Call | null; // null for a plain ( ) or [ ] group
  open: Token;
}

/** Every call in the formula, outermost first by position of its name. */
export function analyze(tokens: Token[]): {
  calls: Call[];
  /** The open frames at the end: the calls and groups still unclosed. */
  unclosed: Token[];
  /** A closing bracket with nothing to close. */
  stray: Token[];
} {
  const calls: Call[] = [];
  const stack: Frame[] = [];
  const stray: Token[] = [];
  const argsOf = (f: Frame | undefined) =>
    f?.call ? f.call.args[f.call.args.length - 1] : undefined;

  tokens.forEach((tok, i) => {
    const top = stack[stack.length - 1];
    if (tok.kind === "open") {
      argsOf(top)?.push(tok);
      const prev = tokens[i - 1];
      const before = tokens[i - 2];
      if (tok.text === "(" && prev?.kind === "ident") {
        const call: Call = {
          name: prev.text,
          nameToken: prev,
          isMethod: before?.kind === "dot",
          args: [[]],
          close: null,
        };
        calls.push(call);
        stack.push({ call, open: tok });
      } else {
        stack.push({ call: null, open: tok });
      }
      return;
    }
    if (tok.kind === "close") {
      const match = tok.text === ")" ? "(" : "[";
      if (!top || top.open.text !== match) {
        stray.push(tok);
        argsOf(top)?.push(tok);
        return;
      }
      stack.pop();
      if (top.call) top.call.close = tok;
      argsOf(stack[stack.length - 1])?.push(tok);
      return;
    }
    if (tok.kind === "comma" && top?.call) {
      top.call.args.push([]);
      return;
    }
    argsOf(top)?.push(tok);
  });

  return { calls, unclosed: stack.map((f) => f.open), stray };
}

// ─── scope at the caret ───────────────────────────────────────────────────────

const LAMBDA_FUNCTIONS = new Set([
  "map",
  "filter",
  "find",
  "findIndex",
  "some",
  "every",
  "count",
]);

/** What a name can mean at `pos`: let/lets bindings in reach, and whether
 *  `current` and `index` mean something (inside a map, filter, …). */
export function scopeAt(
  src: string,
  pos: number,
): { names: string[]; lambda: boolean } {
  const tokens = tokenize(src.slice(0, pos));
  const names: string[] = [];
  let lambda = false;
  const stack: { name: string; isMethod: boolean; args: Token[][] }[] = [];

  tokens.forEach((tok, i) => {
    const top = stack[stack.length - 1];
    if (tok.kind === "open") {
      top?.args[top.args.length - 1].push(tok);
      const prev = tokens[i - 1];
      stack.push({
        name: tok.text === "(" && prev?.kind === "ident" ? prev.text : "",
        isMethod: tokens[i - 2]?.kind === "dot",
        args: [[]],
      });
    } else if (tok.kind === "close") {
      stack.pop();
      stack[stack.length - 1]?.args[
        stack[stack.length - 1].args.length - 1
      ].push(tok);
    } else if (tok.kind === "comma" && top) {
      top.args.push([]);
    } else {
      top?.args[top.args.length - 1].push(tok);
    }
  });

  for (const frame of stack) {
    const arg = frame.args.length - 1;
    if (LAMBDA_FUNCTIONS.has(frame.name) && arg >= (frame.isMethod ? 0 : 1)) {
      lambda = true;
    }
    if (frame.name === "let" || frame.name === "lets") {
      // let(name, value, expression) / lets(a, 1, b, 2, expression): a name
      // is in reach once its own value is behind the caret, not inside it.
      for (let k = 0; k + 1 < arg; k += 2) {
        const a = frame.args[k];
        if (a.length === 1 && a[0].kind === "ident") names.push(a[0].text);
        if (frame.name === "let") break;
      }
    }
  }
  return { names: [...new Set(names)], lambda };
}

/** Distance between two words, for "did you mean". */
export function editDistance(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] =
        a[i - 1] === b[j - 1] ? diag : 1 + Math.min(diag, prev[j], prev[j - 1]);
      diag = tmp;
    }
  }
  return prev[b.length];
}

/** The candidate nearest to `word`, if it is near enough to be a typo. */
export function closestWord(word: string, candidates: string[]): string | null {
  let best: string | null = null;
  let bestDistance = Infinity;
  const w = word.toLowerCase();
  for (const c of candidates) {
    const d = editDistance(w, c.toLowerCase());
    if (d < bestDistance) {
      bestDistance = d;
      best = c;
    }
  }
  const limit = Math.max(1, Math.min(2, Math.floor(word.length / 3)));
  return best !== null && bestDistance <= limit ? best : null;
}
