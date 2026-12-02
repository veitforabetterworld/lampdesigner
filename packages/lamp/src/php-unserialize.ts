/**
 * Kleiner Leser für PHP-serialize()-Daten (wie unserialize()), ohne PHP. Kann, was der alte Lampdesigner geschrieben
 * hat: N, b, i, d, s, a, O. String-Längen zählen Bytes, darum arbeitet der Leser auf Bytes und dekodiert jeden String
 * einzeln (UTF-8, sonst Latin-1).
 */

export type PhpValue = null | boolean | number | string | PhpArray | PhpObject;
/** Ein PHP-Array mit Schlüsseln in Einfügereihenfolge (Zahlen-Schlüssel als String). */
export type PhpArray = { kind: "array"; entries: Array<[string, PhpValue]> };
export type PhpObject = { kind: "object"; className: string; entries: Array<[string, PhpValue]> };

const utf8 = new TextDecoder("utf-8", { fatal: true });
const latin1 = new TextDecoder("latin1");

function decode(bytes: Uint8Array): string {
  try {
    return utf8.decode(bytes);
  } catch {
    return latin1.decode(bytes);
  }
}

export class PhpUnserializeError extends Error {}

export function phpUnserialize(input: Uint8Array | string): PhpValue {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let pos = 0;

  const fail = (message: string): never => {
    throw new PhpUnserializeError(`${message} at byte ${pos}`);
  };
  const expect = (char: string) => {
    if (bytes[pos] !== char.charCodeAt(0)) fail(`expected '${char}'`);
    pos++;
  };
  const readUntil = (char: string): string => {
    const code = char.charCodeAt(0);
    const start = pos;
    while (pos < bytes.length && bytes[pos] !== code) pos++;
    if (pos >= bytes.length) fail(`missing '${char}'`);
    const text = latin1.decode(bytes.subarray(start, pos));
    pos++;
    return text;
  };
  const readString = (): string => {
    const length = Number(readUntil(":"));
    if (!Number.isInteger(length) || length < 0) fail("bad string length");
    expect('"');
    const text = decode(bytes.subarray(pos, pos + length));
    pos += length;
    expect('"');
    return text;
  };
  const readEntries = (count: number): Array<[string, PhpValue]> => {
    expect("{");
    const entries: Array<[string, PhpValue]> = [];
    for (let i = 0; i < count; i++) {
      const key = value();
      if (typeof key !== "string" && typeof key !== "number") fail("bad array key");
      entries.push([String(key), value()]);
    }
    expect("}");
    return entries;
  };

  function value(): PhpValue {
    const type = String.fromCharCode(bytes[pos]);
    pos++;
    if (type === "N") {
      expect(";");
      return null;
    }
    expect(":");
    switch (type) {
      case "b":
        return readUntil(";") === "1";
      case "i":
        return Number(readUntil(";"));
      case "d": {
        const raw = readUntil(";");
        if (raw === "INF") return Infinity;
        if (raw === "-INF") return -Infinity;
        if (raw === "NAN") return NaN;
        return Number(raw);
      }
      case "s": {
        const text = readString();
        expect(";");
        return text;
      }
      case "a": {
        const count = Number(readUntil(":"));
        return { kind: "array", entries: readEntries(count) };
      }
      case "O": {
        const className = readString();
        expect(":");
        const count = Number(readUntil(":"));
        return { kind: "object", className, entries: readEntries(count) };
      }
      default:
        return fail(`unsupported type '${type}'`);
    }
  }

  const result = value();
  return result;
}

/** Wert eines Schlüssels in einem PHP-Array oder -Objekt; undefined, wenn er fehlt (wie !isset()). */
export function phpGet(container: PhpValue | undefined, key: string): PhpValue | undefined {
  if (!container || typeof container !== "object") return undefined;
  const entry = container.entries.find(([k]) => k === key);
  return entry ? entry[1] : undefined;
}

export function isPhpContainer(value: PhpValue | undefined): value is PhpArray | PhpObject {
  return value !== null && typeof value === "object";
}

/** Zahl wie PHP sie in Rechnungen bildet: numerischer Anfang eines Strings, sonst 0; true = 1. */
export function phpNumber(value: PhpValue | undefined): number {
  if (value === undefined || value === null || value === false) return 0;
  if (value === true) return 1;
  if (typeof value === "number") return value;
  if (typeof value === "string") {
    const match = /^\s*[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(value);
    return match ? Number(match[0]) : 0;
  }
  return 0;
}

/** Wahrheitswert wie PHP: "", "0", 0, null, false und leere Arrays sind falsch. */
export function phpTruthy(value: PhpValue | undefined): boolean {
  if (value === undefined || value === null) return false;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0 && !Number.isNaN(value);
  if (typeof value === "string") return value !== "" && value !== "0";
  return value.entries.length > 0;
}

/** String wie PHP ihn bildet ("" für null/false, "1" für true). */
export function phpString(value: PhpValue | undefined): string {
  if (value === undefined || value === null || value === false) return "";
  if (value === true) return "1";
  if (typeof value === "number") return String(value);
  if (typeof value === "string") return value;
  return "Array";
}
