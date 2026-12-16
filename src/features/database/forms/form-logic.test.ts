import { describe, expect, it } from "vitest";
import type { DatabaseProperty, FormQuestion } from "src/types";
import {
  choiceHint,
  choiceLimit,
  isEmptyAnswer,
  isFormOpen,
  isQuestionShown,
  missingAnswers,
  overLimitAnswers,
  prefillFromQuery,
  safeRedirect,
  shownAnswers,
  FORM_SUBMIT_COLORS,
  submitColorValue,
  isAnswerableProperty,
} from "./form-logic";

const online: DatabaseProperty = {
  id: "online",
  name: "En ligne ?",
  config: {
    type: "select",
    options: [
      { id: "yes", label: "Oui", color: "green" },
      { id: "no", label: "Non", color: "red" },
    ],
  },
} as DatabaseProperty;
const link: DatabaseProperty = {
  id: "link",
  name: "Lien",
  config: { type: "url" },
} as DatabaseProperty;
const agree: DatabaseProperty = {
  id: "agree",
  name: "J'accepte",
  config: { type: "checkbox" },
} as DatabaseProperty;

const questions: FormQuestion[] = [
  { propertyId: "online" },
  {
    propertyId: "link",
    required: true,
    showIf: { propertyId: "online", values: ["yes"] },
  },
  { propertyId: "agree", required: true },
];
const properties = [online, link, agree];

describe("form logic", () => {
  it("shows a question only when its trigger has a matching answer", () => {
    expect(isQuestionShown(questions[1], questions, {})).toBe(false);
    expect(
      isQuestionShown(questions[1], questions, {
        online: { id: "yes", label: "Oui", color: "green" },
      }),
    ).toBe(true);
    expect(
      isQuestionShown(questions[1], questions, {
        online: { id: "no", label: "Non", color: "red" },
      }),
    ).toBe(false);
  });

  it("never follows a trigger placed after the question", () => {
    const flipped = [questions[1], questions[0]];
    expect(
      isQuestionShown(flipped[0], flipped, {
        online: { id: "yes", label: "Oui", color: "green" },
      }),
    ).toBe(false);
  });

  it("requires only the questions that show; a required box must be ticked", () => {
    expect(missingAnswers(questions, properties, {})).toEqual(["agree"]);
    expect(
      missingAnswers(questions, properties, {
        online: { id: "yes", label: "Oui", color: "green" },
        agree: true,
      }),
    ).toEqual(["link"]);
    expect(isEmptyAnswer(false, "checkbox")).toBe(true);
    expect(isEmptyAnswer(0, "number")).toBe(false);
  });

  it("sends only the answers that show", () => {
    expect(
      shownAnswers(questions, {
        online: { id: "no", label: "Non", color: "red" },
        link: "https://old",
        agree: true,
      }),
    ).toEqual({ online: { id: "no", label: "Non", color: "red" }, agree: true });
  });

  it("is closed by hand or past its time", () => {
    expect(isFormOpen({})).toBe(true);
    expect(isFormOpen({ closed: true })).toBe(false);
    expect(isFormOpen({ closesAt: Date.now() - 1000 })).toBe(false);
    expect(isFormOpen({ closesAt: Date.now() + 60_000 })).toBe(true);
  });
});

describe("choice limits", () => {
  const topics = {
    id: "topics",
    name: "Topics",
    config: {
      type: "multi_select",
      options: [
        { id: "a", label: "Git", color: "red" },
        { id: "b", label: "SQL", color: "blue" },
        { id: "c", label: "CSS", color: "green" },
      ],
    },
  } as DatabaseProperty;

  it("reads a positive whole number, only on a multi-select", () => {
    expect(choiceLimit({ propertyId: "topics", maxChoices: 2 }, topics)).toBe(2);
    expect(choiceLimit({ propertyId: "topics", maxChoices: 0 }, topics)).toBeNull();
    expect(choiceLimit({ propertyId: "topics", maxChoices: 1.5 }, topics)).toBeNull();
    expect(choiceLimit({ propertyId: "topics" }, topics)).toBeNull();
    expect(choiceLimit({ propertyId: "online", maxChoices: 2 }, online)).toBeNull();
  });

  it("finds an answer that picks too many", () => {
    const qs: FormQuestion[] = [{ propertyId: "topics", maxChoices: 2 }];
    const three = [
      { id: "a", label: "Git", color: "red" },
      { id: "b", label: "SQL", color: "blue" },
      { id: "c", label: "CSS", color: "green" },
    ];
    expect(overLimitAnswers(qs, [topics], { topics: three })).toEqual(["topics"]);
    expect(overLimitAnswers(qs, [topics], { topics: three.slice(0, 2) })).toEqual([]);
  });
});

describe("safeRedirect", () => {
  it("keeps http and https addresses only", () => {
    expect(safeRedirect("https://folio.app/thanks")).toBe("https://folio.app/thanks");
    expect(safeRedirect(" http://example.com ")).toBe("http://example.com/");
    expect(safeRedirect("javascript:alert(1)")).toBeNull();
    expect(safeRedirect("data:text/html,hi")).toBeNull();
    expect(safeRedirect("not a url")).toBeNull();
    expect(safeRedirect("")).toBeNull();
    expect(safeRedirect(undefined)).toBeNull();
  });
});

describe("prefillFromQuery", () => {
  const name = {
    id: "name",
    name: "Name",
    config: { type: "title" },
  } as DatabaseProperty;
  const level = {
    id: "level",
    name: "Level",
    config: {
      type: "select",
      options: [
        { id: "b", label: "Beginner", color: "green" },
        { id: "p", label: "Pro", color: "red" },
      ],
    },
  } as DatabaseProperty;
  const topics = {
    id: "topics",
    name: "Topics",
    config: {
      type: "multi_select",
      options: [
        { id: "a", label: "Git", color: "red" },
        { id: "b", label: "SQL", color: "blue" },
        { id: "c", label: "CSS", color: "green" },
      ],
    },
  } as DatabaseProperty;
  const age = { id: "age", name: "Age", config: { type: "number" } } as DatabaseProperty;
  const qs: FormQuestion[] = [
    { propertyId: "name", label: "Your name" },
    { propertyId: "level" },
    { propertyId: "topics", maxChoices: 2 },
    { propertyId: "age" },
  ];
  const props = [name, level, topics, age];

  it("matches questions by what they ask, by property name, or by id", () => {
    const got = prefillFromQuery(
      "?your%20name=Maya&LEVEL=pro&age=31",
      qs,
      props,
    );
    expect(got.name).toBe("Maya");
    expect(got.level).toMatchObject({ id: "p" });
    expect(got.age).toBe(31);
    expect(prefillFromQuery("?name=Awa", qs, props).name).toBe("Awa");
  });

  it("splits several choices and honours the limit", () => {
    const got = prefillFromQuery("?topics=Git,SQL,CSS", qs, props);
    expect((got.topics as { id: string }[]).map((o) => o.id)).toEqual(["a", "b"]);
  });

  it("skips what doesn't fit", () => {
    expect(prefillFromQuery("?age=abc&level=Expert&topics=Rust", qs, props)).toEqual(
      {},
    );
    expect(prefillFromQuery("", qs, props)).toEqual({});
  });
});

describe("choiceHint", () => {
  const multi = {
    id: "topics",
    name: "Topics",
    config: { type: "multi_select", options: [] },
  } as unknown as DatabaseProperty;

  it("says how many a question lets you pick", () => {
    expect(choiceHint({ propertyId: "online" }, online)).toEqual({ key: "hintOne" });
    expect(choiceHint({ propertyId: "topics", maxChoices: 3 }, multi)).toEqual({
      key: "hintUpTo",
      count: 3,
    });
    expect(choiceHint({ propertyId: "topics" }, multi)).toBeNull();
    expect(choiceHint({ propertyId: "link" }, link)).toBeNull();
  });
});

describe("submit button colour", () => {
  it("maps a saved colour to its value", () => {
    expect(submitColorValue("blue")).toBe(
      FORM_SUBMIT_COLORS.find((c) => c.id === "blue")?.value,
    );
  });

  it("treats none or an unknown name as the theme's colour", () => {
    expect(submitColorValue(undefined)).toBeNull();
    expect(submitColorValue(null)).toBeNull();
    expect(submitColorValue("chartreuse")).toBeNull();
  });
});

describe("relation questions", () => {
  const relation = (
    config: Partial<Extract<DatabaseProperty["config"], { type: "relation" }>>,
  ): DatabaseProperty => ({
    id: "r",
    name: "Product",
    width: 160,
    config: {
      type: "relation",
      showOnTarget: false,
      targetSourceId: "ds-target",
      mirrorPropertyId: null,
      ...config,
    },
  });

  it("can ask the side of a relation that stores its links", () => {
    expect(isAnswerableProperty(relation({}))).toBe(true);
    expect(
      isAnswerableProperty(
        relation({ mirrorPropertyId: "m", showOnTarget: true }),
      ),
    ).toBe(true);
  });

  it("can't ask the derived side, sub-items, dependencies or no database", () => {
    expect(
      isAnswerableProperty(
        relation({ mirrorPropertyId: "m", showOnTarget: false }),
      ),
    ).toBe(false);
    expect(isAnswerableProperty(relation({ subItems: true }))).toBe(false);
    expect(isAnswerableProperty(relation({ dependency: true }))).toBe(false);
    expect(isAnswerableProperty(relation({ targetSourceId: "" }))).toBe(false);
  });

  it("doesn't ask a required relation that has no database yet", () => {
    const unset = relation({ targetSourceId: "" });
    expect(
      missingAnswers([{ propertyId: "r", required: true }], [unset], {}),
    ).toEqual([]);
  });

  it("limits how many pages one answer picks, like a multi-select", () => {
    expect(choiceLimit({ propertyId: "r", maxChoices: 2 }, relation({}))).toBe(2);
  });
});
