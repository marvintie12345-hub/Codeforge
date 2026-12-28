import { describe, expect, it } from "vitest";
import {
  collectFiles,
  findNode,
  findParent,
  getNodePath,
  hasSiblingNamed,
  insertNode,
  isValidFileName,
  moveNode,
  removeNode,
  setAllExpanded,
  sortChildren,
  uniqueChildName,
  updateNode,
  visibleRows,
} from "./tree";
import { createFile, createFolder } from "./types";

function sample() {
  const a = createFile("a.js", "a");
  const b = createFile("b.css", "b");
  const inner = createFile("inner.md", "# hi");
  const src = createFolder("src", [inner]);
  const root = createFolder("root", [a, b, src]);
  return { root, a, b, src, inner };
}

describe("tree", () => {
  it("finds nodes, parents and paths", () => {
    const { root, a, inner, src } = sample();
    expect(findNode(root, a.id)?.name).toBe("a.js");
    expect(findParent(root, inner.id)?.name).toBe("src");
    expect(findParent(root, a.id)?.id).toBe(root.id);
    expect(getNodePath(root, a.id)).toBe("a.js");
    expect(getNodePath(root, inner.id)).toBe("src/inner.md");
    expect(getNodePath(root, src.id)).toBe("src");
    expect(getNodePath(root, root.id)).toBe("");
    expect(findNode(root, "missing")).toBeNull();
  });

  it("does not mutate the original tree", () => {
    const { root, a } = sample();
    const next = updateNode(root, a.id, n => ({ ...n, name: "renamed.js" }));
    expect(findNode(root, a.id)?.name).toBe("a.js");
    expect(findNode(next, a.id)?.name).toBe("renamed.js");
  });

  it("inserts nodes into nested folders", () => {
    const { root, src } = sample();
    const file = createFile("new.js");
    const next = insertNode(root, src.id, file);
    expect(findParent(next, file.id)?.id).toBe(src.id);
    expect(collectFiles(next).map(f => f.path)).toContain("src/new.js");
  });

  it("removes folders with all descendants", () => {
    const { root, src, inner } = sample();
    const { root: next, removed } = removeNode(root, src.id);
    expect(removed?.id).toBe(src.id);
    expect(findNode(next, inner.id)).toBeNull();
    expect(findNode(next, src.id)).toBeNull();
  });

  it("moves nodes but refuses to move a folder into itself", () => {
    const { root, a, src } = sample();
    const moved = moveNode(root, a.id, src.id);
    expect(findParent(moved, a.id)?.id).toBe(src.id);

    const selfMove = moveNode(root, src.id, src.id);
    expect(selfMove).toBe(root);

    const child = createFolder("child", []);
    const withChild = insertNode(root, src.id, child);
    const intoChild = moveNode(withChild, src.id, child.id);
    expect(intoChild).toBe(withChild);
  });

  it("builds unique names and checks siblings", () => {
    const { root, a } = sample();
    expect(hasSiblingNamed(root, root.id, "a.js")).toBe(true);
    expect(hasSiblingNamed(root, root.id, "A.JS")).toBe(true);
    expect(hasSiblingNamed(root, root.id, "a.js", a.id)).toBe(false);
    expect(uniqueChildName(root, root.id, "a.js")).toBe("a-1.js");
    expect(uniqueChildName(root, root.id, "z.txt")).toBe("z.txt");
    expect(uniqueChildName(root, root.id, "a.js")).not.toBe("a.js");
  });

  it("validates file names", () => {
    expect(isValidFileName("index.html")).toBe(true);
    expect(isValidFileName("  ")).toBe(false);
    expect(isValidFileName("a/b.js")).toBe(false);
    expect(isValidFileName("a\\b.js")).toBe(false);
    expect(isValidFileName("a:b.js")).toBe(false);
  });

  it("lists visible rows respecting collapsed folders", () => {
    const { root, src } = sample();
    expect(visibleRows(root).map(r => r.node.name)).toEqual(["a.js", "b.css", "src", "inner.md"]);
    const collapsed = updateNode(root, src.id, n => ({ ...n, expanded: false }));
    expect(visibleRows(collapsed).map(r => r.node.name)).toEqual(["a.js", "b.css", "src"]);
    expect(visibleRows(setAllExpanded(collapsed, true)).map(r => r.node.name)).toEqual([
      "a.js",
      "b.css",
      "src",
      "inner.md",
    ]);
  });

  it("sorts folders before files alphabetically", () => {
    const z = createFile("z.js");
    const y = createFile("y.js");
    const folder = createFolder("m");
    const root = sortChildren(createFolder("root", [z, y, folder]));
    expect(root.children.map(c => c.name)).toEqual(["m", "y.js", "z.js"]);
  });
});
