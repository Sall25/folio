import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Calendar, MessageSquare, Radio } from "src/components/icons";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { Card } from "src/components/tiptap-ui-primitive/card";
import { Input } from "src/components/tiptap-ui-primitive/input";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from "src/components/tiptap-ui-primitive/popover";
import { Toggle } from "src/components/tiptap-ui-primitive/toggle";
import "src/components/tiptap-node/image-upload-node/image-upload-card.scss";
import "src/components/tiptap-node/image-upload-node/image-add.scss";
import { parseLiveUrl } from "./live-embed";
import type { LiveProvider, SetupOptions } from "./live-types";

// The empty block: a bar ("Start a live activity") and the popover it opens,
// where the host picks what to share and goes live, or schedules it.

const startDefault: Record<LiveProvider, string> = {
  zoom: "Start a Zoom session",
  meet: "Start a Google Meet session",
  tiktok: "Start a TikTok Live session",
};
const linkDefault: Record<LiveProvider, string> = {
  zoom: "Paste your Zoom meeting link",
  meet: "Paste your Google Meet link",
  tiktok: "Paste your TikTok Live link",
};

export function LiveSetup({
  initialTitle,
  initialStreamUrl,
  provider,
  autoOpen,
  onGoLive,
  onSchedule,
}: {
  initialTitle: string;
  initialStreamUrl: string;
  provider: LiveProvider | null;
  autoOpen: boolean;
  onGoLive: (options: SetupOptions) => void;
  onSchedule: (options: SetupOptions, at: Date) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(autoOpen);
  const [options, setOptions] = useState<SetupOptions>({
    title: initialTitle,
    streamUrl: initialStreamUrl,
    chat: true,
  });
  const [scheduling, setScheduling] = useState(false);
  const [when, setWhen] = useState("");

  const set = <K extends keyof SetupOptions>(key: K, value: SetupOptions[K]) =>
    setOptions((prev) => ({ ...prev, [key]: value }));

  const date = when ? new Date(when) : null;
  const validDate =
    !!date && !Number.isNaN(date.getTime()) && date > new Date();

  const link = options.streamUrl.trim();
  const linkOk = !!parseLiveUrl(link);
  const linkBad = link.length > 0 && !linkOk;

  return (
    <div className="image-add" data-open={open || undefined}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverAnchor asChild>
          <button
            type="button"
            className="image-add__row"
            onClick={() => setOpen(true)}
          >
            <Radio size={20} className="image-add__row-icon" />
            <span className="image-add__row-text">
              {provider
                ? t(`liveActivity.start_${provider}`, startDefault[provider])
                : t("liveActivity.start", "Start a live activity")}
            </span>
          </button>
        </PopoverAnchor>

        <PopoverContent
          align="center"
          sideOffset={6}
          className="image-add__pop"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <Card
            className="image-upload-card image-add__card live-setup"
            onKeyDown={(e) => e.stopPropagation()}
          >
            <div className="image-upload-card__body">
              <Input
                type="text"
                value={options.title}
                maxLength={80}
                placeholder={t(
                  "liveActivity.titlePlaceholder",
                  "Session title (optional)",
                )}
                autoComplete="off"
                onChange={(e) => set("title", e.target.value)}
              />

              <Input
                type="url"
                value={options.streamUrl}
                placeholder={
                  provider
                    ? t(`liveActivity.link_${provider}`, linkDefault[provider])
                    : t(
                        "liveActivity.streamPlaceholder",
                        "Paste your stream or meeting link (YouTube, Twitch, Zoom, Meet…)",
                      )
                }
                aria-invalid={linkBad || undefined}
                autoComplete="off"
                onChange={(e) => set("streamUrl", e.target.value)}
              />
              {linkBad && (
                <p className="live-setup__error">
                  {t(
                    "liveActivity.streamInvalid",
                    "That link can't be played here. Use a YouTube, Twitch, Vimeo or Loom link.",
                  )}
                </p>
              )}

              <div className="live-setup__rows">
                <div className="live-setup__row">
                  <MessageSquare size={18} aria-hidden />
                  <span className="live-setup__label">
                    {t("liveActivity.liveChat", "Live chat")}
                    <small>
                      {t(
                        "liveActivity.liveChatHint",
                        "Anyone watching can write; saved to this page",
                      )}
                    </small>
                  </span>
                  <Toggle
                    checked={options.chat}
                    onChangeAsync={async (v) => set("chat", v)}
                  />
                </div>
              </div>

              {scheduling && (
                <Input
                  type="datetime-local"
                  value={when}
                  onChange={(e) => setWhen(e.target.value)}
                  aria-label={t("liveActivity.when", "Date and time")}
                />
              )}

              <div className="live-setup__actions">
                {scheduling ? (
                  <Button
                    type="button"
                    variant="primary"
                    className="live-setup__go"
                    disabled={!validDate || linkBad}
                    onClick={() => {
                      if (!date) return;
                      onSchedule(options, date);
                      setOpen(false);
                      setScheduling(false);
                    }}
                  >
                    <Calendar className="tiptap-button-icon" />
                    <span className="tiptap-button-text">
                      {t("liveActivity.schedule", "Schedule")}
                    </span>
                  </Button>
                ) : (
                  <>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setScheduling(true)}
                    >
                      <Calendar className="tiptap-button-icon" />
                      <span className="tiptap-button-text">
                        {t("liveActivity.scheduleLater", "Schedule for later")}
                      </span>
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      className="live-setup__go"
                      disabled={!linkOk}
                      onClick={() => {
                        onGoLive({ ...options, streamUrl: link });
                        setOpen(false);
                      }}
                    >
                      <Radio className="tiptap-button-icon" />
                      <span className="tiptap-button-text">
                        {t("liveActivity.goLive", "Go live")}
                      </span>
                    </Button>
                  </>
                )}
              </div>
              <p className="image-upload-card__hint live-setup__hint">
                {t(
                  "liveActivity.pickHint",
                  "Start your stream in YouTube, Twitch or another tool first, then paste its link here.",
                )}
              </p>
            </div>
          </Card>
        </PopoverContent>
      </Popover>
    </div>
  );
}
