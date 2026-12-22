import { describe, expect, it } from "vitest";
import {
  formatNdlFullDate,
  formatNdlTableDate,
  groupBranchesByFolder,
  groupChangedFilesByDirectory,
} from "./ndl-git-model";

describe("ndl-git-model", () => {
  it("groups local branches by their first folder and sorts starred branches first", () => {
    const branches = [
      { name: "zeta" },
      { name: "feature/deal-sla" },
      { name: "feature/trade" },
      { name: "main" },
      { name: "docs/readme" },
    ];

    const result = groupBranchesByFolder(branches, new Set(["main"]));

    expect(result.rootItems.map((item) => item.shortLabel)).toEqual(["main", "zeta"]);
    expect(result.folders.map((folder) => folder.folderName)).toEqual(["docs", "feature"]);
    const leafLabels = result.folders
      .flatMap((folder) => folder.items)
      .map((item) => item.shortLabel);
    expect(leafLabels).toEqual(["readme", "deal-sla", "trade"]);
  });

  it("keeps the remote prefix when grouping remote branches", () => {
    const result = groupBranchesByFolder(
      [{ name: "origin/feature/deal-sla" }, { name: "origin/main" }],
      new Set(),
      true,
    );

    expect(result.rootItems).toEqual([
      { shortLabel: "origin/main", node: { name: "origin/main" } },
    ]);
    expect(result.folders).toEqual([
      {
        folderName: "origin/feature",
        items: [{ shortLabel: "deal-sla", node: { name: "origin/feature/deal-sla" } }],
      },
    ]);
  });

  it("groups changed files by directory in deterministic order", () => {
    const files = [
      { path: "src/b.ts", additions: 1, deletions: 0 },
      { path: "README.md", additions: 2, deletions: 0 },
      { path: "src/a.ts", additions: 3, deletions: 1 },
    ];

    const groups = groupChangedFilesByDirectory(files);
    expect(groups.map((group) => ({ dirPath: group.dirPath, files: group.files }))).toEqual([
      {
        dirPath: ".",
        files: [{ path: "README.md", additions: 2, deletions: 0 }],
      },
      {
        dirPath: "src",
        files: [
          { path: "src/b.ts", additions: 1, deletions: 0 },
          { path: "src/a.ts", additions: 3, deletions: 1 },
        ],
      },
    ]);
  });

  it("formats timestamps consistently and caches repeated values", () => {
    const iso = new Date(2026, 7, 10, 18, 27).toISOString();
    expect(formatNdlTableDate(iso)).toBe("10/8/26, 18:27");
    expect(formatNdlTableDate(iso)).toBe("10/8/26, 18:27");
    expect(formatNdlFullDate(iso)).toBe("on 10/8/2026 at 18:27");
    expect(formatNdlTableDate("not-a-date")).toBe("not-a-date");
  });
});
