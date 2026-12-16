import { useTranslation } from "react-i18next";
import { ROOM_WALLPAPERS, type RoomWallpaper } from "src/lib/room-wallpaper";
import "./room-wallpaper.scss";

// A row of swatches for choosing this room's background. It changes the room
// behind it straight away.
export function RoomWallpaperPicker({
  value,
  onChange,
}: {
  value: RoomWallpaper;
  onChange: (next: RoomWallpaper) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="wp-picker">
      <span className="wp-picker__label">
        {t("chat.wallpaper.title", "Background")}
      </span>
      <div
        className="wp-picker__grid"
        role="radiogroup"
        aria-label={t("chat.wallpaper.title", "Background")}
      >
        {ROOM_WALLPAPERS.map((id) => {
          const name = t(`chat.wallpaper.names.${id}`, id);
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={value === id}
              aria-label={name}
              title={name}
              className={`wp-swatch${value === id ? " is-selected" : ""}`}
              data-wallpaper={id}
              onClick={() => onChange(id)}
            />
          );
        })}
      </div>
    </div>
  );
}
