import { describe, expect, it } from "vitest";
import { EDITOR_MODE_KEY, readEditorMode, writeEditorMode } from "./editorMode";

function memoryStore() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

describe("editor mode", () => {
  it("starts simple and remembers the choice per device", () => {
    const store = memoryStore();
    expect(readEditorMode(store)).toBe("simple");
    writeEditorMode("expert", store);
    expect(store.getItem(EDITOR_MODE_KEY)).toBe("expert");
    expect(readEditorMode(store)).toBe("expert");
    writeEditorMode("simple", store);
    expect(readEditorMode(store)).toBe("simple");
  });

  it("falls back to simple without storage or with unknown values", () => {
    expect(readEditorMode(null)).toBe("simple");
    const store = memoryStore();
    store.setItem(EDITOR_MODE_KEY, "profi");
    expect(readEditorMode(store)).toBe("simple");
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readEditorMode(broken)).toBe("simple");
    expect(() => writeEditorMode("expert", broken)).not.toThrow();
  });
});
