import * as formats from "@/utils/format.js";

const isObject = (value) => value !== null && typeof value === "object";

export function readJsonField(data, field) {
  if (!isObject(data) || field == null || field === "") {
    return undefined;
  }
  const key = String(field);
  if (Object.hasOwn(data, key)) {
    return data[key];
  }
  return key
    .split(".")
    .reduce(
      (value, name) =>
        isObject(value) && Object.hasOwn(value, name) ? value[name] : undefined,
      data,
    );
}

const shown = (value) => {
  if (Array.isArray(value)) {
    return value.length;
  }
  if (typeof value === "number") {
    return Math.round(value * 100) / 100;
  }
  return typeof value === "string" || typeof value === "boolean" ? value : null;
};

export const matches = (expected, value) =>
  [expected].flat().some((candidate) => String(candidate) === String(value));

const read = (data, field, where) => {
  const value =
    Array.isArray(data) && field === "length"
      ? data
      : readJsonField(data, field);
  if (!Array.isArray(value) || !isObject(where)) {
    return value;
  }
  return value.filter((entry) =>
    Object.entries(where).every(([key, expected]) =>
      matches(expected, shown(readJsonField(entry, key))),
    ),
  );
};

const formatted = (value, format) => {
  const [name, ...args] = [format].flat();
  return value !== null && typeof formats[name] === "function"
    ? formats[name](value, ...args)
    : value;
};

export function readJsonValue(data, spec, where, format) {
  if (typeof spec !== "string") {
    return null;
  }
  const show = (field) => formatted(shown(read(data, field, where)), format);
  if (!spec.includes("{")) {
    return show(spec);
  }
  let found = false;
  const text = spec.replace(/\{([^{}]+)\}/g, (_, field) => {
    const value = show(field.trim()) ?? "";
    found ||= value !== "";
    return value;
  });
  return found ? text.trim() : null;
}
