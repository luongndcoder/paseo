import { describeWorkspaceFilePath } from "@/command-center/workspace-file-search-model";
import { isHiddenExplorerPath } from "@/file-explorer/visibility";

export interface FileFilterResponse {
  /** The query these entries answer. */
  query: string;
  entries: readonly { path: string; kind: "file" | "directory" }[];
}

export interface FileFilterMatch {
  kind: "file" | "directory";
  path: string;
  name: string;
  /** The folder holding the match; empty at the workspace root. */
  directory: string;
}

export interface FileFilterLocalEntry {
  path: string;
  kind: "file" | "directory";
}

/** Immediate matches from directories already loaded in the tree (the host answer can follow). */
export function resolveLocalFileFilterMatches({
  query,
  entries,
  showHiddenFiles,
}: {
  query: string;
  entries: readonly FileFilterLocalEntry[];
  showHiddenFiles: boolean;
}): FileFilterMatch[] {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const lowerQuery = trimmed.toLowerCase();
  const isPathSearch = lowerQuery.includes("/") || lowerQuery.includes("\\");
  const tokens = lowerQuery.split(/\s+/).filter(Boolean);
  const matchesByFileName = (name: string) =>
    tokens.every((token) => name.toLowerCase().includes(token));
  const matchesByPath = (path: string) =>
    tokens.every((token) => path.toLowerCase().includes(token));

  const candidates = entries
    .filter((entry) => showHiddenFiles || !isHiddenExplorerPath(entry.path))
    .map((entry) => ({ entry, described: describeWorkspaceFilePath(entry.path) }))
    .filter(({ described }) => matchesByFileName(described.name) || matchesByPath(described.path));
  const byName = isPathSearch
    ? candidates
    : candidates.filter(({ described }) => matchesByFileName(described.name));
  const filtered = byName.length > 0 ? byName : candidates;
  const score = (name: string) => {
    const lower = name.toLowerCase();
    if (lower === lowerQuery) return 0;
    if (lower.startsWith(lowerQuery)) return 1;
    if (lower.includes(lowerQuery)) return 2;
    if (matchesByFileName(name)) return 3;
    return 4;
  };
  return filtered
    .sort((a, b) => {
      const diff = score(a.described.name) - score(b.described.name);
      if (diff !== 0) return diff;
      if (a.entry.kind !== b.entry.kind) return a.entry.kind === "file" ? -1 : 1;
      const nameDiff = a.described.name.localeCompare(b.described.name);
      if (nameDiff !== 0) return nameDiff;
      return a.described.path.localeCompare(b.described.path);
    })
    .map(({ entry, described }) => ({
      path: described.path,
      name: described.name,
      directory: described.directory,
      kind: entry.kind,
    }));
}

export type FileFilterView =
  | { status: "loading" }
  | { status: "empty" }
  | { status: "error"; message: string }
  | { status: "results"; matches: FileFilterMatch[] };

/** What the filtered list shows. Earlier matches stay up until the search answers or fails. */
export function resolveFileFilterView({
  query,
  response,
  error,
  isFetching,
  showHiddenFiles,
  localMatches = [],
}: {
  query: string;
  response: FileFilterResponse | undefined;
  error: string | null;
  isFetching: boolean;
  showHiddenFiles: boolean;
  /** Matches from the loaded tree shown before the host answers this query. */
  localMatches?: readonly FileFilterMatch[];
}): FileFilterView {
  if (error !== null && !isFetching) return { status: "error", message: error };
  const remoteMatches = (response?.entries ?? [])
    .filter((entry) => showHiddenFiles || !isHiddenExplorerPath(entry.path))
    .map((entry) => Object.assign(describeWorkspaceFilePath(entry.path), { kind: entry.kind }));
  const visibleLocal = localMatches.filter(
    (match) => showHiddenFiles || !isHiddenExplorerPath(match.path),
  );
  const seen = new Set(visibleLocal.map((match) => `${match.kind}:${match.path}`));
  const matches = [
    ...visibleLocal,
    ...remoteMatches.filter((match) => !seen.has(`${match.kind}:${match.path}`)),
  ];
  if (matches.length > 0) return { status: "results", matches };
  if (response?.query === query) return { status: "empty" };
  return { status: "loading" };
}
