import "src/lib/safe-node-view-selection";
import type { Extensions } from "@tiptap/core";
import { StarterKit } from "@tiptap/starter-kit";
import {
  BulletList,
  ListItem,
  OrderedList,
  TaskItem,
  TaskList,
} from "@tiptap/extension-list";
import { TextAlign } from "@tiptap/extension-text-align";
import { Highlight } from "@tiptap/extension-highlight";
import { Subscript } from "@tiptap/extension-subscript";
import { Superscript } from "@tiptap/extension-superscript";
import { Color, TextStyle } from "@tiptap/extension-text-style";
import { TableKit } from "@tiptap/extension-table";

import { Image } from "src/components/tiptap-node/image-node/image";
import { ParagraphNode } from "src/components/tiptap-node/paragraph-node";
import { TitleNode } from "src/components/tiptap-node/title-node";
import { HorizontalRule } from "src/components/tiptap-node/horizontal-rule-node/horizontal-rule-node-extension";
import { CodeBlockNode } from "src/components/tiptap-node/code-block-node";
import { CalloutExtension } from "src/components/tiptap-node/callout-node";
import { PomodoroExtension } from "src/components/tiptap-node/pomodoro-node";
import { QuestionExtension } from "src/components/tiptap-node/question-node";
import { LiveCodeExtension } from "src/components/tiptap-node/live-code-node";
import { BlockRefExtension } from "src/components/tiptap-node/block-ref-node";
import { Column, ColumnBlock } from "src/components/tiptap-node/column-node";
import { TableContextExtension } from "src/components/tiptap-node/table-node";
import { TableWrapperNode } from "src/components/tiptap-node/table-node/extensions/table-context";
import { ImageUploadNode } from "src/components/tiptap-node/image-upload-node/image-upload-node-extension";
import { PageLinkNode } from "src/components/tiptap-node/page-link-node";
import { TocNode } from "src/components/tiptap-node/toc-node/toc-node-extension";
import { AudioExtension } from "src/components/tiptap-node/audio-node";
import { PdfExtension } from "src/components/tiptap-node/pdf-node";
import {
  VideoExtension,
  YoutubeExtension,
} from "src/components/tiptap-node/video-node";
import { BookmarkNode } from "src/components/tiptap-node/bookmark-node/bookmark-node-extension";
import { FormEmbedNode } from "src/features/database/nodes/form-embed-node/form-embed-node";
import { LiveActivityNode } from "src/components/tiptap-node/live-activity-node/live-activity-extension";
import { MathInlineNode } from "src/components/tiptap-node/math-inline-node";
import { MathBlockNode } from "src/components/tiptap-node/math-block-node";
import { DiagramNode } from "src/components/tiptap-node/diagram-node";
import { FileNode } from "src/components/tiptap-node/file-node";
import { BreadcrumbNode } from "src/components/tiptap-node/breadcrumb-node";
import { Tab, Tabs } from "src/components/tiptap-node/tabs-node";
import {
  CodeGroup,
  CodeGroupItem,
} from "src/components/tiptap-node/code-group-node";
import { ButtonNode } from "src/components/tiptap-node/button-node";
import { Container } from "src/components/tiptap-node/container-node";
import {
  Appendix,
  AppendixContent,
  AppendixSummary,
} from "src/components/tiptap-node/appendix-node";
import { MentionExtension } from "src/components/tiptap-ui/mention-menu";
import { EmojiExtension } from "src/components/tiptap-ui/emoji-menu";
import {
  NodeAlignment,
  NodeBackground,
  NodeColor,
  NodeFit,
  TopLevelClassExtension,
} from "src/components/tiptap-extension";
import {
  DatabaseCellNode,
  DatabaseNode,
  DatabaseRecordNode,
} from "src/features/database/nodes/database-node/database-node";
import { RecordPropertyPanelNode } from "src/features/database/record-property-panel/record-property-panel-node";
import { PageComment } from "src/features/comments/page-comment-node";
import { PinnableExtension } from "src/features/editor/pins";
import { handleImageUpload, MAX_FILE_SIZE } from "src/lib/tiptap-utils";

// "page-preview": every node and mark the page editor can save, read-only
// and without anything that needs the live page (no collaboration, menus,
// uploads, drag handle or comments plugin). Whatever a page can hold renders,
// a database included, so a page can be shown without opening it.
// Built once: the list never changes, and the editors made from it are
// read-only, so they can share the instances.
let previewCache: Extensions | null = null;

export function createPagePreviewExtensions(): Extensions {
  if (previewCache) return previewCache;
  const noop = () => {};
  previewCache = [
    StarterKit.configure({
      paragraph: false,
      horizontalRule: false,
      listItem: false,
      bulletList: false,
      orderedList: false,
      codeBlock: false,
      undoRedo: false,
      dropcursor: false,
      link: { openOnClick: false },
    }),
    CodeBlockNode,
    TextStyle,
    Color,
    Superscript,
    Subscript,
    TextAlign.configure({ types: ["heading", "paragraph"] }),
    Highlight.configure({ multicolor: true }),
    BulletList,
    OrderedList,
    ListItem,
    TaskList,
    TaskItem.configure({ nested: true }),
    ParagraphNode,
    TitleNode,
    HorizontalRule,
    Image,
    ImageUploadNode.configure({
      accept: "image/*",
      maxSize: MAX_FILE_SIZE,
      limit: 1,
      upload: handleImageUpload,
    }),
    Column,
    ColumnBlock,
    TableKit.configure({ table: false }),
    TableContextExtension.configure({ resizable: false, handleWidth: 1 }),
    TableWrapperNode,
    TocNode.configure({ topOffset: 0, maxShowCount: 20, showTitle: true }),
    NodeBackground.configure({ useStyle: false }),
    NodeAlignment.configure({ useStyle: false }),
    NodeColor.configure({ useStyle: false }),
    NodeFit.configure({ useStyle: false }),
    MentionExtension,
    EmojiExtension,
    PageComment,
    PageLinkNode.configure({ onNavigate: noop }),
    CalloutExtension,
    PomodoroExtension,
    QuestionExtension,
    LiveCodeExtension,
    PinnableExtension,
    BlockRefExtension,
    FileNode.configure({ upload: handleImageUpload, accept: "*/*" }),
    DatabaseCellNode,
    DatabaseRecordNode,
    DatabaseNode,
    AudioExtension,
    PdfExtension,
    YoutubeExtension,
    VideoExtension,
    BookmarkNode,
    FormEmbedNode,
    LiveActivityNode,
    RecordPropertyPanelNode,
    MathInlineNode,
    MathBlockNode,
    DiagramNode,
    BreadcrumbNode,
    Tabs,
    Tab,
    CodeGroup,
    CodeGroupItem,
    ButtonNode,
    Container.configure({ onNavigate: noop }),
    Appendix,
    AppendixSummary,
    AppendixContent,
    TopLevelClassExtension,
  ];
  return previewCache;
}
