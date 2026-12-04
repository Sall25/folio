import { ArrowDownUp, Check} from "src/components/icons";
import { useState } from "react";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { Card, CardItemGroup } from "src/components/tiptap-ui-primitive/card";
import { Spacer } from "src/components/tiptap-ui-primitive/spacer";
import { NavigableMenuItem } from "src/features/database/components/navigable-menu-item";

export type SortType = "Manual" | "Alphabetical" | "Reverse alphabetical";

interface SortDropdownProps {
  onSelect: (sort: SortType) => void;
  hideWhenUnavailable?: boolean;
  sort?: SortType;
}

export function SortDropdown({
  onSelect,
  /*hideWhenUnavailable,*/
  sort: providedSort,
}: SortDropdownProps) {
  const [sort, setSort] = useState<SortType>(providedSort ?? "Manual");

  return (
    <NavigableMenuItem
      Icon={ArrowDownUp}
      label="Sort"
      sub={sort}
      side="right"
      align="start"
      sideOffset={8}
      collisionPadding={8}
      zIndex={99991}
    >
      <Card style={{ width: "100%", padding: 4 }}>
        <CardItemGroup
          style={{
            width: "100%",
            justifyContent: "flex-start",
            alignItems: "flex-start",
          }}
        >
          {(
            ["Manual", "Alphabetical", "Reverse alphabetical"] as SortType[]
          ).map((s) => (
            <Button
              key={s}
              variant="ghost"
              onClick={() => {
                setSort(s);
                onSelect?.(s);
              }}
              style={{ width: "100%" }}
            >
              <span className="tiptap-button-text">{s}</span>
              {s === sort && (
                <>
                  <Spacer orientation="horizontal" />
                  <Check className="tiptap-button-icon" data-size="large" />
                </>
              )}
            </Button>
          ))}
        </CardItemGroup>
      </Card>
    </NavigableMenuItem>
  );
}
