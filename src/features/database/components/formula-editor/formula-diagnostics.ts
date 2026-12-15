import type { DatabaseProperty } from "src/types";
import { getFormulaEngine } from "./formula-engine";
import { FORMULA_FUNCTIONS } from "./formula-language";
import {
  analyze,
  closestWord,
  stringValue,
  tokenize,
  type Token,
} from "./formula-tokens";

export type FormulaDiagnosticCode =
  | "unclosedString"
  | "unclosedBracket"
  | "unexpectedClose"
  | "unknownFunction"
  | "unknownProperty"
  | "propNeedsName"
  | "nothingAfter";

/** A problem in the formula, and where it is. The editor words it
 *  (describeDiagnostic) so the message follows the app's language. */
export interface FormulaDiagnostic {
  code: FormulaDiagnosticCode;
  from: number;
  to: number;
  params?: {
    name?: string;
    suggestion?: string;
    bracket?: string;
    op?: string;
  };
}

const FUNCTION_SET = new Set<string>([...FORMULA_FUNCTIONS, "prop"]);

/** A function the engine has, or one of ours. True while the engine is
 *  still loading, so a name is never called unknown only for being early. */
export function isKnownFunction(name: string): boolean {
  if (FUNCTION_SET.has(name)) return true;
  const math = getFormulaEngine();
  if (!math) return true;
  return (
    typeof (math as unknown as Record<string, unknown>)[name] === "function"
  );
}

const BINARY_WORDS = new Set(["and", "or", "not"]);

function isOperator(t: Token | undefined) {
  return (
    !!t &&
    ((t.kind === "op" && t.text !== "!") ||
      (t.kind === "ident" && BINARY_WORDS.has(t.text)))
  );
}

export function diagnoseFormula(
  expression: string,
  properties: DatabaseProperty[],
  isFunction: (name: string) => boolean = isKnownFunction,
): FormulaDiagnostic[] {
  const out: FormulaDiagnostic[] = [];
  if (!expression.trim()) return out;
  const tokens = tokenize(expression);
  const { calls, unclosed, stray } = analyze(tokens);

  for (const t of tokens) {
    if (t.kind === "string" && !t.closed) {
      out.push({ code: "unclosedString", from: t.from, to: t.to });
    }
  }
  for (const t of stray) {
    out.push({
      code: "unexpectedClose",
      from: t.from,
      to: t.to,
      params: { bracket: t.text },
    });
  }
  // A quote that never closes swallows the rest; the brackets after it are
  // inside the string, so only report them when every string is closed.
  if (!out.some((d) => d.code === "unclosedString")) {
    for (const t of unclosed) {
      out.push({
        code: "unclosedBracket",
        from: t.from,
        to: t.to,
        params: { bracket: t.text },
      });
    }
  }

  const names = properties.map((p) => p.name);
  for (const call of calls) {
    const { nameToken } = call;
    if (call.name === "prop") {
      const first = call.args[0]?.[0];
      if (!first) {
        out.push({
          code: "propNeedsName",
          from: nameToken.from,
          to: nameToken.to,
        });
      } else if (first.kind !== "string") {
        out.push({ code: "propNeedsName", from: first.from, to: first.to });
      } else if (first.closed) {
        const name = stringValue(first);
        if (!names.includes(name)) {
          out.push({
            code: "unknownProperty",
            from: first.from,
            to: first.to,
            params: {
              name,
              suggestion: closestWord(name, names) ?? undefined,
            },
          });
        }
      }
    } else if (!isFunction(call.name)) {
      out.push({
        code: "unknownFunction",
        from: nameToken.from,
        to: nameToken.to,
        params: {
          name: call.name,
          suggestion: closestWord(call.name, FORMULA_FUNCTIONS) ?? undefined,
        },
      });
    }
  }

  tokens.forEach((t, i) => {
    if (!isOperator(t) || t.text === "not") return;
    const next = tokens[i + 1];
    if (!next || next.kind === "close" || next.kind === "comma") {
      out.push({
        code: "nothingAfter",
        from: t.from,
        to: t.to,
        params: { op: t.text },
      });
    }
  });

  return out.sort((a, b) => a.from - b.from);
}
