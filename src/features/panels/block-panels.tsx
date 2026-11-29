import { useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import type { Editor } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { useCurrentEditor, useEditorState } from "@tiptap/react";
import { MaterialIcon } from "src/components/icons";
import { useOptionalActivePage } from "src/features/pages/context/active-page-context";
import { MirrorBody } from "src/features/editor/pins/pin-mirrors";
import { PIN_ICONS as ICONS } from "src/features/editor/pins/pin-icons";
import { scrollToBlock } from "src/features/editor/pins/pin-targets";
import { Panel } from "./panel";
import {
  allPins,
  panelIdOf,
  splitBlockPin,
  subscribePins,
  unpin,
  type Pin,
} from "./pins";

// A block, kept beside the page as a panel.
//
// The block itself stays where it is: ProseMirror owns its content in the
// page, and a block cannot be in two places at once. What the panel holds
// is the mirror the pins pane already draws — the block redrawn from the
// editor's state as it changes, with the small things that write back
// (ticking a to-do ticks it in the page) still writing back.
//
// So this is live in one direction and a few actions in the other, which
// is what the pane has always been. Editing a pinned block in the panel
// as you would in the page needs a second editor bound to the same shared
// document; that is its own piece of work, and this is the shape it will
// land in when it comes.
//
// A pin names the page it came from, so a block pinned on one page is
// still there on the next — and when its page is not the one open, there
// is no editor to mirror from and the panel says where it is instead.

interface Found {
  pos: number;
  node: PMNode;
}

/** The pinned blocks that are on the page in front of us. */
function blocksOnPage(editor: Editor, ids: Set<string>): Record<string, Found> {
  const found: Record<string, Found> = {};
  if (ids.size === 0) return found;
  editor.state.doc.descendants((node, pos) => {
    const id = node.attrs.id as string | undefined;
    if (id && ids.has(id)) found[id] = { pos, node };
    return true;
  });
  return found;
}

const sameBlocks = (
  a: Record<string, Found> | null,
  b: Record<string, Found> | null,
) => {
  if (a === b) return true;
  if (!a || !b) return false;
  const ids = Object.keys(a);
  if (ids.length !== Object.keys(b).length) return false;
  // Unchanged nodes keep their identity between transactions, so typing
  // elsewhere in the page redraws nothing here.
  return ids.every((id) => b[id] && a[id].node === b[id].node);
};

export function BlockPanels() {
  const { editor } = useCurrentEditor();
  const pins = useSyncExternalStore(subscribePins, allPins, () => EMPTY);
  const blockPins = pins.filter((p) => p.kind === "block");
  const wanted = new Set(blockPins.map((p) => blockIdOf(p)));

  const onPage = useEditorState({
    editor: editor ?? null,
    selector: ({ editor: e }) => (e ? blocksOnPage(e, wanted) : null),
    equalityFn: sameBlocks,
  });

  if (blockPins.length === 0) return null;
  return (
    <>
      {blockPins.map((pin) => (
        <BlockPanel
          key={panelIdOf(pin)}
          pin={pin}
          editor={editor ?? null}
          found={onPage?.[blockIdOf(pin)] ?? null}
        />
      ))}
    </>
  );
}

const blockIdOf = (pin: Pin) => splitBlockPin(pin.id).blockId;
const pageIdOf = (pin: Pin) => splitBlockPin(pin.id).pageId;

function BlockPanel({
  pin,
  editor,
  found,
}: {
  pin: Pin;
  editor: Editor | null;
  found: Found | null;
}) {
  const { t } = useTranslation();
  const { activePageId } = useOptionalActivePage();
  const here = pageIdOf(pin) === activePageId;
  const type = found?.node.type.name;
  const title =
    (type ? t(`pins.labels.${type}`) : undefined) ||
    pin.title ||
    t("pins.block", "Block");

  return (
    <Panel
      id={panelIdOf(pin)}
      title={title}
      note={here ? undefined : pin.from}
      icon={
        <MaterialIcon
          name={(type && ICONS[type]) || "keep"}
          size={15}
          className="tiptap-button-icon"
        />
      }
      onClose={() => unpin("block", pin.id)}
    >
      {editor && found && here ? (
        <MirrorBody editor={editor} node={found.node} pos={found.pos} />
      ) : (
        <p className="folio-panel__empty">
          {here
            ? t("pins.blockGone", "This block is no longer on the page.")
            : t("pins.blockElsewhere", "On {{page}} — open it to read it.", {
                page: pin.from ?? t("pins.anotherPage", "another page"),
              })}
        </p>
      )}
      {editor && found && here && (
        <button
          type="button"
          className="folio-panel__goto"
          onClick={() => scrollToBlock(editor, found.pos)}
        >
          {t("pins.goTo", "Show it in the page")}
        </button>
      )}
    </Panel>
  );
}

const EMPTY: Pin[] = [];
