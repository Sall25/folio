import i18n from "src/i18n/config";
import type { SlashCommand } from "./slash-commands";

// Search for the slash menu: an item matches its title in English, French
// and Brazilian Portuguese (whatever the interface language), plus a few
// extra words people type for it in any of those languages. Accents and
// case are ignored.

/** Extra search words per item id, English, French and Portuguese mixed. */
const KEYWORDS: Record<string, string> = {
  p: "text paragraph plain texte paragraphe brut texto paragrafo simples",
  h1: "heading title h1 big titre grand entete titulo cabecalho grande",
  h2: "heading title h2 subtitle titre sous-titre titulo subtitulo",
  h3: "heading title h3 small titre petit titulo pequeno",
  h4: "heading title h4 titre titulo",
  h5: "heading title h5 titre titulo",
  h6: "heading title h6 titre titulo",
  bulletList:
    "bullet list unordered ul dash liste puces tiret lista marcadores topicos",
  orderedList:
    "numbered ordered list ol 1. liste numerotee ordonnee lista numerada ordenada",
  taskList:
    "todo to-do task checklist checkbox tache taches cocher case tarefa tarefas checklist caixa selecao",
  separator:
    "divider separator line hr rule separateur ligne trait separador divisor linha regua",
  breadcrumb:
    "breadcrumb path location fil ariane chemin emplacement trilha caminho localizacao",
  quote: "quote blockquote citation guillemets citacao",
  codeBlock:
    "code snippet pre program bloc extrait programme codigo trecho programa",
  table:
    "table grid rows columns spreadsheet tableau grille lignes colonnes tabela grade linhas colunas planilha",
  toc: "table of contents toc outline summary sommaire table des matieres plan sumario indice conteudo",
  column2:
    "columns layout side by side colonnes mise en page cote a cote colunas layout lado",
  column3:
    "columns layout three colonnes trois mise en page colunas layout tres",
  column4:
    "columns layout four colonnes quatre mise en page colunas layout quatro",
  tabs: "tabs tabbed panels onglets panneaux abas paineis",
  codeGroup:
    "code group tabs languages groupe code onglets langages grupo codigo abas linguagens",
  mention:
    "mention person people user @ personne utilisateur mencao pessoa pessoas usuario",
  link: "link page mention reference lien page lier mentionner link pagina mencao referencia",
  emoji: "emoji smiley icon emoticone smiley icone emoji icone",
  mathBlock:
    "math equation latex formula katex block maths equation formule bloc matematica equacao formula bloco",
  diagram:
    "diagram mermaid flowchart sequence chart graph schema diagramme organigramme graphique diagrama fluxograma grafico organograma",
  mathInline:
    "math equation latex formula katex inline maths formule en ligne matematica equacao formula linha",
  image:
    "image picture photo upload img illustration importer imagem foto enviar ilustracao",
  file: "file attachment upload pdf document fichier piece jointe importer arquivo anexo enviar documento",
  video:
    "video youtube vimeo loom mp4 movie film embed integrer video filme incorporar",
  bookmark:
    "bookmark link url web preview card marque-page lien apercu carte favorito link pagina previa cartao",
  form: "form survey questionnaire quiz answers responses formulaire sondage questionnaire reponses formulario pesquisa questionario respostas",
  liveActivity:
    "live stream youtube twitch teams screen share chat webinar session lesson direct diffusion partage ecran discussion cours transmissao ao vivo reuniao aula compartilhar tela conversa",
  liveZoom:
    "zoom meeting video call webinar reunion appel visio direct reuniao videochamada",
  liveMeet:
    "google meet meeting video call hangouts reunion appel visio direct reuniao videochamada",
  liveTiktok:
    "tiktok live stream video direct diffusion transmissao ao vivo video",
  "page-1":
    "page subpage new nested sous-page nouvelle pagina subpagina nova aninhada",
  audio: "audio sound music podcast mp3 son musique audio som musica",
  pdf: "pdf document file embed viewer reader fichier lecteur integrer documento arquivo leitor",
  callout:
    "callout note tip warning info box encadre astuce avertissement boite destaque nota dica aviso caixa",
  appendix:
    "toggle collapse fold details accordion annexe repliable plier deplier alternar recolher detalhes acordeao anexo",
  "toggle-heading-1":
    "toggle heading collapse fold titre repliable plier titulo alternar recolher",
  "toggle-heading-2":
    "toggle heading collapse fold titre repliable plier titulo alternar recolher",
  "toggle-heading-3":
    "toggle heading collapse fold titre repliable plier titulo alternar recolher",
  button: "button cta link call to action bouton lien botao link acao",
  container:
    "container box frame section wrapper conteneur boite cadre conteiner caixa quadro secao",
  "database-view":
    "database table board kanban list view base de donnees vue tableau liste banco dados tabela quadro lista visualizacao",
};

const COLOR_WORDS =
  "color colour highlight background couleur surligner fond cor destacar fundo";

/** Lowercase, no accents, single spaces. */
export function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

// Titles in every language, keyed by i18n key — the commands only carry the
// title already translated, so the other languages are looked up here.
const tEn = () => i18n.getFixedT("en");
const tFr = () => i18n.getFixedT("fr");
const tPtBR = () => i18n.getFixedT("pt-BR");

function titleKeyOf(cmd: SlashCommand): string | null {
  if (cmd.id === "p") return "slash.items.text.title";
  if (cmd.id === "page-1") return "slash.items.page.title";
  if (cmd.id === "appendix") return "slash.appendix";
  if (cmd.id === "database-view") return "slash.items.database.title";
  const tg = /^toggle-heading-(\d)$/.exec(cmd.id);
  if (tg) return `slash.items.toggleHeading${tg[1]}.title`;
  const color = /^color-(?:text-)?(\w+)$/.exec(cmd.id);
  if (color) return `slash.colors.${color[1]}`;
  return `slash.items.${cmd.id}.title`;
}

const haystackCache = new Map<string, { titles: string[]; words: string }>();

function haystack(cmd: SlashCommand) {
  const cacheKey = `${cmd.id}|${cmd.title}`;
  const hit = haystackCache.get(cacheKey);
  if (hit) return hit;
  const key = titleKeyOf(cmd);
  const titles = [cmd.title];
  if (key) {
    for (const t of [tEn(), tFr(), tPtBR()]) {
      const v: string = t(key);
      if (v && v !== key) titles.push(v);
    }
  }
  const isColor = cmd.id.startsWith("color-");
  const words = normalize(
    [KEYWORDS[cmd.id] ?? "", isColor ? COLOR_WORDS : ""].join(" "),
  );
  const value = { titles: [...new Set(titles.map(normalize))], words };
  haystackCache.set(cacheKey, value);
  return value;
}

/**
 * How well a command matches the query: 0 = no match, higher is better.
 * Title prefix > word prefix in a title > anywhere in a title > keyword.
 */
export function scoreSlashItem(cmd: SlashCommand, query: string): number {
  const q = normalize(query);
  if (!q) return 1;
  const { titles, words } = haystack(cmd);
  let best = 0;
  for (const title of titles) {
    if (title.startsWith(q)) best = Math.max(best, 4);
    else if (title.split(" ").some((w) => w.startsWith(q)))
      best = Math.max(best, 3);
    else if (title.includes(q)) best = Math.max(best, 2);
  }
  if (best) return best;
  // Every typed word must start a keyword ("table cont" → table of contents).
  const kw = words.split(" ");
  const parts = q.split(" ");
  if (parts.every((part) => kw.some((w) => w.startsWith(part)))) return 1;
  return 0;
}

// ── Recently used ──────────────────────────────────────────────────────────
// Kept per browser; best effort (storage may be blocked).

const RECENT_KEY = "folio.slash.recent";
const RECENT_MAX = 5;
export const RECENT_PREFIX = "recent:";

export function getRecentSlashIds(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function recordSlashUse(id: string) {
  const base = baseSlashId(id);
  // Colors are a one-off choice, not worth a slot.
  if (base.startsWith("color-")) return;
  try {
    const next = [base, ...getRecentSlashIds().filter((x) => x !== base)];
    localStorage.setItem(RECENT_KEY, JSON.stringify(next.slice(0, RECENT_MAX)));
  } catch {
    // ignore
  }
}

/** "recent:h1" → "h1". */
export function baseSlashId(id: string): string {
  return id.startsWith(RECENT_PREFIX) ? id.slice(RECENT_PREFIX.length) : id;
}
