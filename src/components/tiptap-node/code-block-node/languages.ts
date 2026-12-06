// The languages the code block offers: the id lowlight knows (registered in
// code-block-node.ts), the name people see, and other words that find it.

export interface CodeLanguage {
  id: string;
  label: string;
  aliases?: string[];
}

const LANGUAGES: CodeLanguage[] = [
  { id: "plaintext", label: "Plain text", aliases: ["text", "txt", "none"] },
  { id: "bash", label: "Bash", aliases: ["shell", "sh", "zsh", "terminal"] },
  { id: "c", label: "C", aliases: ["h"] },
  { id: "cpp", label: "C++", aliases: ["c++", "cc", "hpp"] },
  { id: "csharp", label: "C#", aliases: ["cs", "c#", "dotnet"] },
  { id: "clojure", label: "Clojure", aliases: ["clj"] },
  { id: "css", label: "CSS" },
  { id: "dart", label: "Dart", aliases: ["flutter"] },
  { id: "diff", label: "Diff", aliases: ["patch"] },
  { id: "dockerfile", label: "Dockerfile", aliases: ["docker"] },
  { id: "elixir", label: "Elixir", aliases: ["ex", "exs"] },
  { id: "elm", label: "Elm" },
  { id: "erlang", label: "Erlang", aliases: ["erl"] },
  { id: "fortran", label: "Fortran", aliases: ["f90"] },
  { id: "fsharp", label: "F#", aliases: ["fs", "f#"] },
  { id: "gherkin", label: "Gherkin", aliases: ["cucumber", "feature"] },
  { id: "glsl", label: "GLSL", aliases: ["shader", "opengl"] },
  { id: "go", label: "Go", aliases: ["golang"] },
  { id: "graphql", label: "GraphQL", aliases: ["gql"] },
  { id: "groovy", label: "Groovy", aliases: ["gradle"] },
  { id: "haskell", label: "Haskell", aliases: ["hs"] },
  { id: "html", label: "HTML", aliases: ["htm"] },
  { id: "ini", label: "INI", aliases: ["toml", "conf", "cfg"] },
  { id: "java", label: "Java" },
  { id: "javascript", label: "JavaScript", aliases: ["js", "node"] },
  { id: "json", label: "JSON" },
  { id: "jsx", label: "JSX", aliases: ["react"] },
  { id: "kotlin", label: "Kotlin", aliases: ["kt"] },
  { id: "latex", label: "LaTeX", aliases: ["tex"] },
  { id: "less", label: "Less" },
  { id: "lisp", label: "Lisp" },
  { id: "lua", label: "Lua" },
  { id: "makefile", label: "Makefile", aliases: ["make"] },
  { id: "markdown", label: "Markdown", aliases: ["md"] },
  { id: "matlab", label: "MATLAB", aliases: ["octave"] },
  { id: "nginx", label: "Nginx" },
  { id: "objectivec", label: "Objective-C", aliases: ["objc", "obj-c"] },
  { id: "ocaml", label: "OCaml", aliases: ["ml"] },
  { id: "perl", label: "Perl", aliases: ["pl"] },
  { id: "php", label: "PHP" },
  { id: "powershell", label: "PowerShell", aliases: ["ps1", "pwsh"] },
  { id: "protobuf", label: "Protocol Buffers", aliases: ["proto", "protobuf"] },
  { id: "python", label: "Python", aliases: ["py"] },
  { id: "r", label: "R" },
  { id: "ruby", label: "Ruby", aliases: ["rb"] },
  { id: "rust", label: "Rust", aliases: ["rs"] },
  { id: "scala", label: "Scala" },
  { id: "scss", label: "SCSS", aliases: ["sass"] },
  { id: "sql", label: "SQL", aliases: ["postgres", "mysql", "sqlite"] },
  { id: "swift", label: "Swift" },
  { id: "tsx", label: "TSX" },
  { id: "typescript", label: "TypeScript", aliases: ["ts"] },
  { id: "vbnet", label: "VB.NET", aliases: ["vb", "visual basic"] },
  { id: "verilog", label: "Verilog" },
  { id: "vhdl", label: "VHDL" },
  { id: "wasm", label: "WebAssembly", aliases: ["wat"] },
  { id: "xml", label: "XML", aliases: ["svg"] },
  { id: "yaml", label: "YAML", aliases: ["yml"] },
];

/** A to Z, as the picker lists them. */
export const CODE_LANGUAGES: CodeLanguage[] = [...LANGUAGES].sort((a, b) =>
  a.label.localeCompare(b.label, "en", { sensitivity: "base" }),
);

export function languageLabel(id: string | null | undefined): string {
  return CODE_LANGUAGES.find((l) => l.id === id)?.label ?? id ?? "Plain text";
}

/** Languages matching a search, best matches (name starts with it) first. */
export function searchLanguages(query: string): CodeLanguage[] {
  const q = query.trim().toLowerCase();
  if (!q) return CODE_LANGUAGES;
  const words = (l: CodeLanguage) => [
    l.label.toLowerCase(),
    l.id,
    ...(l.aliases ?? []),
  ];
  const starts = CODE_LANGUAGES.filter((l) =>
    words(l).some((w) => w.startsWith(q)),
  );
  const contains = CODE_LANGUAGES.filter(
    (l) => !starts.includes(l) && words(l).some((w) => w.includes(q)),
  );
  return [...starts, ...contains];
}
