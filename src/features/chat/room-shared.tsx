import { useTranslation } from "react-i18next";
import type { ChatAttachment } from "src/api/chat-attachments";
import type { BlockRef } from "src/api/chat-blocks";
import { FileText } from "src/components/icons";
import { PageItemIcon } from "src/features/pages/page-item/page-item-icon";
import type { Page } from "src/types";
import "./room-shared.scss";

const SHOWN = 6;

/** What the room has passed around: its latest files and discussed pages. */
export function RoomShared({
  attachments,
  signedUrls,
  blockRefs,
  pagesById,
  onOpenPage,
}: {
  attachments: ChatAttachment[];
  signedUrls: Record<string, string>;
  blockRefs: Map<string, BlockRef>;
  pagesById: Map<string, Page>;
  onOpenPage: (id: string) => void;
}) {
  const { t } = useTranslation();
  // Newest first. Only pages you can read are in pagesById.
  const files = [...attachments].reverse().slice(0, SHOWN);
  const pages = [
    ...new Set([...blockRefs.values()].map((ref) => ref.pageId).reverse()),
  ]
    .map((id) => (id ? pagesById.get(id) : undefined))
    .filter((p): p is Page => !!p)
    .slice(0, SHOWN);

  if (files.length === 0 && pages.length === 0) return null;

  return (
    <section className="room-shared">
      <h3>{t("roomShared.title")}</h3>
      {pages.map((page) => (
        <button
          key={page.id}
          type="button"
          className="room-shared__item"
          onClick={() => onOpenPage(page.id)}
        >
          <PageItemIcon cover={page.cover} variant="sidebar" />
          <span className="room-shared__name">
            {page.title || t("page.newPage")}
          </span>
        </button>
      ))}
      {files.map((file) => {
        const url = signedUrls[file.path];
        return (
          <a
            key={file.id}
            className="room-shared__item"
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            title={file.name}
          >
            {url && file.mime.startsWith("image/") ? (
              <img src={url} alt="" loading="lazy" />
            ) : (
              <FileText size={16} />
            )}
            <span className="room-shared__name">{file.name}</span>
          </a>
        );
      })}
    </section>
  );
}
