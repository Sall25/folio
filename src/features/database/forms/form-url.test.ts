import { beforeAll, describe, expect, it, vi } from "vitest";
import { parseFormUrl } from "./form-url";

const here = "https://app.test";

beforeAll(() => {
  vi.stubGlobal("window", { location: { origin: here, host: "app.test" } });
});

describe("parseFormUrl", () => {
  it("reads the source and view of a form link", () => {
    expect(parseFormUrl(`${here}/form/ds1/v1`)).toEqual({
      sourceId: "ds1",
      viewId: "v1",
    });
    expect(parseFormUrl(`${here}/form/ds1/v1/`)).toEqual({
      sourceId: "ds1",
      viewId: "v1",
    });
  });

  it("ignores links that aren't a form of this app", () => {
    expect(parseFormUrl("https://example.com/form/ds1/v1")).toBeNull();
    expect(parseFormUrl(`${here}/page/abc`)).toBeNull();
    expect(parseFormUrl(`${here}/form/ds1`)).toBeNull();
    expect(parseFormUrl("not a link")).toBeNull();
  });
});
