import {
  Decoration,
  EditorView,
  ViewPlugin,
  hoverTooltip,
  type DecorationSet,
  type Tooltip,
  type ViewUpdate,
} from "@codemirror/view";
import i18n from "src/i18n/config";
import { getTypeMeta } from "src/types/property-type-meta";
import type { DatabaseProperty } from "src/types";
import { diagnoseFormula, type FormulaDiagnostic } from "./formula-diagnostics";
import { signatureOf, parametersOf, isMethod } from "./formula-completions";
import { FORMULA_HELP } from "./formula-help";
import { analyze, stringValue, tokenize } from "./formula-tokens";

/** The diagnostic, worded in the app's language. */
export function describeDiagnostic(d: FormulaDiagnostic): string {
  const t = i18n.t.bind(i18n);
  const p = d.params ?? {};
  let message: string;
  switch (d.code) {
    case "unclosedString":
      message = t("database.formulaDiag.unclosedString");
      break;
    case "unclosedBracket":
      message = t("database.formulaDiag.unclosedBracket", {
        bracket: p.bracket,
      });
      break;
    case "unexpectedClose":
      message = t("database.formulaDiag.unexpectedClose", {
        bracket: p.bracket,
      });
      break;
    case "unknownFunction":
      message = t("database.formulaDiag.unknownFunction", { name: p.name });
      break;
    case "unknownProperty":
      message = t("database.formulaDiag.unknownProperty", { name: p.name });
      break;
    case "propNeedsName":
      message = t("database.formulaDiag.propNeedsName");
      break;
    case "nothingAfter":
      message = t("database.formulaDiag.nothingAfter", { op: p.op });
      break;
  }
  if (p.suggestion) {
    message +=
      " " +
      t("database.formulaDiag.didYouMean", {
        suggestion: p.suggestion,
      });
  }
  return message;
}

const HELP_BY_NAME = new Map(FORMULA_HELP.map((f) => [f.name, f]));

function box(...children: (HTMLElement | null)[]): HTMLElement {
  const dom = document.createElement("div");
  dom.className = "formula-tip";
  for (const c of children) if (c) dom.appendChild(c);
  return dom;
}

function line(className: string, text: string): HTMLElement {
  const el = document.createElement("div");
  el.className = className;
  el.textContent = text;
  return el;
}

/** What a function call looks like when written on a value. */
function methodSignature(name: string): string {
  const rest = parametersOf(signatureOf(name)).slice(1);
  return `.${name}(${rest.join(", ")})`;
}

function functionTip(name: string, method: boolean): HTMLElement | null {
  const help = HELP_BY_NAME.get(name);
  const key = `database.formulaHelp.fn.${name}`;
  if (!help && !i18n.exists(key)) return null;
  const signature =
    method && isMethod(name) ? methodSignature(name) : signatureOf(name);
  const example = help?.result
    ? `${help.example}  →  ${help.result}`
    : help?.example;
  return box(
    line("formula-tip__signature", signature),
    i18n.exists(key) ? line("formula-tip__text", i18n.t(key)) : null,
    example ? line("formula-tip__example", example) : null,
    method && isMethod(name)
      ? line(
          "formula-tip__hint",
          i18n.t("database.formulaHover.method", { call: signatureOf(name) }),
        )
      : null,
  );
}

function diagnosticsOf(
  doc: string,
  properties: DatabaseProperty[],
): FormulaDiagnostic[] {
  return diagnoseFormula(doc, properties);
}

/** Underlines what diagnoseFormula found. */
export function formulaDiagnostics(getProperties: () => DatabaseProperty[]) {
  const build = (view: EditorView): DecorationSet => {
    const found = diagnosticsOf(view.state.doc.toString(), getProperties());
    return Decoration.set(
      found
        .filter((d) => d.to > d.from)
        .map((d) =>
          Decoration.mark({ class: "formula-diagnostic" }).range(d.from, d.to),
        ),
      true,
    );
  };
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = build(view);
      }
      update(u: ViewUpdate) {
        // Properties can change without the text changing, so rebuild always.
        this.decorations = build(u.view);
      }
    },
    { decorations: (v) => v.decorations },
  );
}

/** Hover: the problem under the pointer if there is one, else the docs of the
 *  function or the property under it. */
export function formulaHover(getProperties: () => DatabaseProperty[]) {
  return hoverTooltip(
    (view, pos): Tooltip | null => {
      const doc = view.state.doc.toString();
      const properties = getProperties();

      const problem = diagnosticsOf(doc, properties).find(
        (d) => pos >= d.from && pos <= d.to,
      );
      if (problem) {
        return {
          pos: problem.from,
          end: problem.to,
          above: true,
          create: () => ({
            dom: box(line("formula-tip__problem", describeDiagnostic(problem))),
          }),
        };
      }

      const tokens = tokenize(doc);
      const { calls } = analyze(tokens);
      const call = calls.find(
        (c) => pos >= c.nameToken.from && pos <= c.nameToken.to,
      );
      if (call) {
        const tip = functionTip(call.name, call.isMethod);
        if (!tip) return null;
        return {
          pos: call.nameToken.from,
          end: call.nameToken.to,
          above: true,
          create: () => ({ dom: tip }),
        };
      }

      // prop("Name"): the property it points at.
      const str = tokens.find(
        (t) => t.kind === "string" && pos >= t.from && pos <= t.to,
      );
      if (!str) return null;
      const idx = tokens.indexOf(str);
      if (
        tokens[idx - 1]?.kind !== "open" ||
        tokens[idx - 2]?.text !== "prop"
      ) {
        return null;
      }
      const prop = properties.find((p) => p.name === stringValue(str));
      if (!prop) return null;
      return {
        pos: str.from,
        end: str.to,
        above: true,
        create: () => ({
          dom: box(
            line("formula-tip__signature", prop.name),
            line(
              "formula-tip__text",
              i18n.t("database.formulaHover.property", {
                type: getTypeMeta(prop.config.type).label,
              }),
            ),
          ),
        }),
      };
    },
    { hideOnChange: true },
  );
}
