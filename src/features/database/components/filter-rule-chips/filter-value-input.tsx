import { type DatabaseProperty, type FilterRule } from "src/types";
import { useTranslation } from "react-i18next";
import { useWorkspacePeople } from "../../hooks/use-workspace-people";
import { ME_FILTER_VALUE } from "../../utils/apply-filters";
import { OptionDropdown } from "./option-dropdown";

// Person, Created by and Edited by: "Me" (whoever is looking) or one of the
// workspace's people, picked from a list like the other value types.
function PersonValueDropdown({
  current,
  onChange,
}: {
  current: string;
  onChange: (patch: Partial<FilterRule>) => void;
}) {
  const { t } = useTranslation();
  const people = useWorkspacePeople();
  const options = [
    { id: ME_FILTER_VALUE, label: t("database.person.me") },
    ...people.map((p) => ({ id: p.id, label: p.name })),
  ];
  return (
    <OptionDropdown
      current={current}
      options={options}
      includeAny={false}
      onSelect={(id, label) =>
        onChange({
          value: [id],
          labels: [label ?? options.find((o) => o.id === id)?.label ?? id],
        } as Partial<FilterRule>)
      }
    />
  );
}

export function FilterValueInput({
  rule,
  property,
  onChange,
}: {
  rule: FilterRule;
  property: DatabaseProperty;
  onChange: (patch: Partial<FilterRule>) => void;
}) {
  const config = property.config;
  const type = rule.propertyType;
  const current = (rule.value as string) ?? "";

  if (type === "person" || type === "created_by" || type === "edited_by") {
    return (
      <PersonValueDropdown
        current={
          [Array.isArray(current) ? current[0] : current].find(
            (v) => typeof v === "string",
          ) ?? ""
        }
        onChange={onChange}
      />
    );
  }

  if (type === "select" || type === "multi_select") {
    const options = "options" in config ? config.options : [];
    return (
      <OptionDropdown
        current={Array.isArray(current) ? current[0] : current} // read first from array
        options={options.map((o) => ({ id: o.id, label: o.label }))}
        onSelect={(id, label) =>
          onChange({ value: [id], labels: [label] } as Partial<FilterRule>)
        }
      />
    );
  }

  if (type === "status") {
    const groups = "groups" in config ? config.groups : [];
    const options = groups
      .flatMap((g) => g.items)
      .map((i) => ({ id: String(i.id), label: i.name }));
    return (
      <OptionDropdown
        current={Array.isArray(current) ? current[0] : current}
        options={options}
        onSelect={(id, label) =>
          onChange({ value: [id], labels: [label] } as Partial<FilterRule>)
        }
      />
    );
  }

  if (type === "date" || type === "created_time" || type === "edited_time") {
    if (rule.operator === "is_within") {
      const opts = [
        { id: "past_week", label: "Past week" },
        { id: "past_month", label: "Past month" },
        { id: "the_past_7_days", label: "Past 7 days" },
        { id: "the_past_30_days", label: "Past 30 days" },
        { id: "next_week", label: "Next week" },
        { id: "next_month", label: "Next month" },
      ];
      return (
        <OptionDropdown
          current={current}
          options={opts}
          includeAny={false}
          onSelect={(id) => onChange({ value: id } as Partial<FilterRule>)}
        />
      );
    }
    return (
      <input
        className="db-chip__input"
        type="date"
        value={(rule.value as string) ?? ""}
        onChange={(e) =>
          onChange({ value: e.target.value } as Partial<FilterRule>)
        }
      />
    );
  }

  if (type === "number") {
    return (
      <input
        className="db-chip__input"
        type="number"
        value={(rule.value as number) ?? ""}
        onChange={(e) =>
          onChange({ value: Number(e.target.value) } as Partial<FilterRule>)
        }
        placeholder="Value"
      />
    );
  }

  return (
    <input
      className="db-chip__input"
      type="text"
      value={(rule.value as string) ?? ""}
      onChange={(e) =>
        onChange({ value: e.target.value } as Partial<FilterRule>)
      }
      placeholder="Value"
    />
  );
}
