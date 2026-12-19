import { describe, expect, it } from "vitest";
import { matches, readJsonField, readJsonValue } from "@/utils/json.js";

describe("readJsonField", () => {
  it.each([
    ["a flat key", { a: 1 }, "a", 1],
    ["a nested field", { response: { data: "x" } }, "response.data", "x"],
    ["a list position", [{ q: "quote", a: "author" }], "0.a", "author"],
    ["a numeric path", ["x"], 0, "x"],
    ["the length of a list", { l: [1, 2] }, "l.length", 2],
    ["a numeric object key", { 2024: { total: 7 } }, "2024.total", 7],
    [
      "keys with unicode and spaces",
      { température: { "salle 1": "21 °C" } },
      "température.salle 1",
      "21 °C",
    ],
    [
      "a list of lists",
      {
        matrix: [
          [1, 2],
          [3, { v: "x" }],
        ],
      },
      "matrix.1.1.v",
      "x",
    ],
    [
      "a list inside an object inside a list",
      [{ a: [{ b: [{ c: "deep" }] }] }],
      "0.a.0.b.0.c",
      "deep",
    ],
  ])("reads %s", (_, data, field, expected) => {
    expect(readJsonField(data, field)).toBe(expected);
  });

  it("prefers an exact key containing a dot over a nested path", () => {
    const data = { "data.text": "literal", data: { text: "nested" } };
    expect(readJsonField(data, "data.text")).toBe("literal");
  });

  it("returns falsy values and objects as they are", () => {
    const inner = {};
    expect(readJsonField({ a: 0 }, "a")).toBe(0);
    expect(readJsonField({ a: null }, "a")).toBe(null);
    expect(readJsonField({ a: { ok: false } }, "a.ok")).toBe(false);
    expect(readJsonField({ a: { b: inner } }, "a.b")).toBe(inner);
  });

  it.each([
    ["a missing key", { a: 1 }, "b"],
    ["a missing nested field", { a: 1 }, "a.b.c"],
    ["an inherited constructor", {}, "constructor"],
    ["an inherited method", { a: {} }, "a.toString"],
    ["an inherited __proto__", {}, "__proto__"],
    ["a character of a string", { s: "abc" }, "s.0"],
    ["the length of a string", { s: "abc" }, "s.length"],
    ["an empty path", { "": 1 }, ""],
    ["a null path", { a: 1 }, null],
    ["an undefined path", { a: 1 }, undefined],
    ["data that is a string", "abc", "0"],
    ["null data", null, "a"],
    ["null in the middle of a path", { a: null }, "a.b"],
    ["a number in the middle of a path", { a: 5 }, "a.b"],
    ["an index past the end", { l: [1] }, "l.5"],
    ["a negative index", { l: [1, 2] }, "l.-1"],
    ["an index with a leading zero", { l: [1, 2] }, "l.01"],
    ["an empty segment", { a: { b: 1 } }, "a..b"],
    ["a leading dot", { a: 1 }, ".a"],
    ["a trailing dot", { a: { b: 1 } }, "a."],
  ])("returns undefined for %s", (_, data, field) => {
    expect(readJsonField(data, field)).toBeUndefined();
  });

  it("reads 10 levels deep", () => {
    let data = { value: "bottom" };
    for (let i = 9; i >= 0; i--) {
      data = { [`level${i}`]: data };
    }
    const field = [...Array(10).keys()].map((i) => `level${i}`).join(".");

    expect(readJsonField(data, `${field}.value`)).toBe("bottom");
  });

  it("walks 5000 levels deep", () => {
    let data = "end";
    for (let i = 0; i < 5000; i++) {
      data = { k: data };
    }

    expect(readJsonField(data, Array(5000).fill("k").join("."))).toBe("end");
  });

  it("reads an own __proto__ key from JSON without polluting anything", () => {
    const data = JSON.parse('{"__proto__": {"polluted": true}}');

    expect(readJsonField(data, "__proto__.polluted")).toBe(true);
    expect(Object.prototype).not.toHaveProperty("polluted");
  });

  it("never throws, whatever the data and field", () => {
    const fields = [
      undefined,
      null,
      "",
      0,
      1.5,
      true,
      {},
      [],
      "constructor.name",
      "__proto__.__proto__",
    ];
    const values = [undefined, null, 0, "s", true, [], {}, { a: 1 }];

    for (const field of fields) {
      for (const data of values) {
        expect(() => readJsonField(data, field)).not.toThrow();
      }
    }
  });
});

const data = {
  name: "Homer",
  stars: 11792.456,
  tags: ["vue", "yaml"],
  runs: [
    { conclusion: "success" },
    { conclusion: "failure" },
    { conclusion: null },
  ],
};

describe("readJsonValue", () => {
  it("reads a field, or fills the placeholders of a text", () => {
    expect(readJsonValue(data, "name")).toBe("Homer");
    expect(readJsonValue(data, "{name}: {stars} stars")).toBe(
      "Homer: 11792.46 stars",
    );
  });

  it("rounds numbers and counts lists", () => {
    expect(readJsonValue(data, "stars")).toBe(11792.46);
    expect(readJsonValue(data, "tags")).toBe(2);
  });

  it("returns null when there is nothing to show", () => {
    expect(readJsonValue(data, "missing")).toBe(null);
    expect(readJsonValue(data, "{missing} and {other}")).toBe(null);
    expect(readJsonValue(data, "runs.0")).toBe(null);
    expect(readJsonValue(data, "constructor")).toBe(null);
    expect(readJsonValue(data, 42)).toBe(null);
  });

  it("counts the list items matching where", () => {
    expect(readJsonValue(data, "runs", { conclusion: "failure" })).toBe(1);
    expect(readJsonValue(data, "runs", { conclusion: null })).toBe(1);
    expect(
      readJsonValue(data, "{runs} done", {
        conclusion: ["success", "failure"],
      }),
    ).toBe("2 done");
  });

  it("counts a list sent on its own, with or without where", () => {
    const list = [{ draft: false }, { draft: true }, { draft: false }];
    expect(readJsonValue(list, "length")).toBe(3);
    expect(readJsonValue(list, "length", { draft: false })).toBe(2);
    expect(readJsonValue(list, "{length} ready", { draft: false })).toBe(
      "2 ready",
    );
    expect(readJsonValue({ length: 5 }, "length")).toBe(5);
  });

  it("formats each value with a function of format.js", () => {
    const sizes = { used: 1536, total: 1073741824 };

    expect(readJsonValue(sizes, "used", null, "displaySize")).toBe("1.50 KiB");
    expect(readJsonValue(sizes, "{used} of {total}", null, "displaySize")).toBe(
      "1.50 KiB of 1.00 GiB",
    );
    expect(
      readJsonValue({ t: 71.6 }, "t", null, ["displayTemperature", "°F", 0]),
    ).toBe("72 °F");
    expect(readJsonValue(sizes, "used", null, "unknown")).toBe(1536);
    expect(readJsonValue(sizes, "used", null, "constructor")).toBe(1536);
    expect(readJsonValue(sizes, "missing", null, "displaySize")).toBe(null);
  });

  it("keeps API text literal", () => {
    expect(readJsonValue({ text: "$& $1 {name}" }, "[{text}]")).toBe(
      "[$& $1 {name}]",
    );
  });
});

describe("matches", () => {
  it("compares as text, with one value or a list", () => {
    expect(matches(0, 0)).toBe(true);
    expect(matches(true, "true")).toBe(true);
    expect(matches(["up", "ok"], "ok")).toBe(true);
    expect(matches("up", "down")).toBe(false);
  });
});
