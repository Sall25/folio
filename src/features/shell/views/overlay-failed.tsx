import { useTranslation } from "react-i18next";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { Card, CardBody } from "src/components/tiptap-ui-primitive/card";

export function Failed({
  error,
  onClose,
}: {
  error: Error;
  onClose?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Card
      style={{
        position: "fixed",
        top: 0,
        bottom: 0,
        right: 0,
        width: 380,
        zIndex: 50,
        borderRadius: 0,
      }}
    >
      <CardBody style={{ padding: 16, display: "grid", gap: 12 }}>
        <strong>
          {t("page.overlayFailed", "This page couldn't be shown")}
        </strong>
        <code style={{ fontSize: 12, whiteSpace: "pre-wrap", opacity: 0.8 }}>
          {error.message}
        </code>
        {onClose && (
          <Button type="button" onClick={onClose}>
            <span className="tiptap-button-text">
              {t("common.close", "Close")}
            </span>
          </Button>
        )}
      </CardBody>
    </Card>
  );
}
