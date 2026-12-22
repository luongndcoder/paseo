import type { CheckoutCommitFile } from "@getpaseo/protocol/messages";

const TABLE_DATE_CACHE_LIMIT = 500;
const tableDateCache = new Map<string, string>();

/**
 * Formats commit timestamp in NDL-Git's compact tabular style: `8/10/26, 18:27`
 */
export function formatNdlTableDate(isoDate: string): string {
  const cached = tableDateCache.get(isoDate);
  if (cached !== undefined) return cached;
  try {
    const d = new Date(isoDate);
    if (Number.isNaN(d.getTime())) return isoDate;
    const day = d.getDate();
    const month = d.getMonth() + 1;
    const yearShort = String(d.getFullYear()).slice(-2);
    const hours = String(d.getHours()).padStart(2, "0");
    const mins = String(d.getMinutes()).padStart(2, "0");
    const formatted = `${day}/${month}/${yearShort}, ${hours}:${mins}`;
    if (tableDateCache.size >= TABLE_DATE_CACHE_LIMIT) tableDateCache.clear();
    tableDateCache.set(isoDate, formatted);
    return formatted;
  } catch {
    return isoDate;
  }
}

export function formatNdlFullDate(isoDate: string): string {
  try {
    const d = new Date(isoDate);
    if (Number.isNaN(d.getTime())) return isoDate;
    const day = d.getDate();
    const month = d.getMonth() + 1;
    const year = d.getFullYear();
    const hours = String(d.getHours()).padStart(2, "0");
    const mins = String(d.getMinutes()).padStart(2, "0");
    return `on ${day}/${month}/${year} at ${hours}:${mins}`;
  } catch {
    return isoDate;
  }
}

export interface BranchFolderGroup<T> {
  folderName: string | null;
  items: { shortLabel: string; node: T }[];
}

/**
 * Groups branches by their first `/` folder segment (e.g. `feature/deal-sla` -> folder `feature`, leaf `deal-sla`).
 * For remote branches like `origin/feature/deal-sla`, strips `origin/` or groups under `origin/feature`.
 */
export function groupBranchesByFolder<T extends { name: string }>(
  items: T[],
  starredSet: Set<string>,
  stripRemotePrefix = false,
): {
  rootItems: { shortLabel: string; node: T }[];
  folders: BranchFolderGroup<T>[];
} {
  const rootItems: { shortLabel: string; node: T }[] = [];
  const folderMap = new Map<string, { shortLabel: string; node: T }[]>();

  const sorted = [...items].sort((a, b) => {
    const aStar = starredSet.has(a.name) ? 0 : 1;
    const bStar = starredSet.has(b.name) ? 0 : 1;
    if (aStar !== bStar) return aStar - bStar;
    return a.name.localeCompare(b.name);
  });

  for (const item of sorted) {
    let displayPath = item.name;
    let remoteName = "";
    if (stripRemotePrefix) {
      const firstSlash = item.name.indexOf("/");
      if (firstSlash > 0) {
        remoteName = item.name.slice(0, firstSlash);
        displayPath = item.name.slice(firstSlash + 1);
      }
    }

    const slashIdx = displayPath.indexOf("/");
    if (slashIdx === -1) {
      rootItems.push({
        shortLabel: stripRemotePrefix && remoteName ? `${remoteName}/${displayPath}` : displayPath,
        node: item,
      });
    } else {
      const folderPrefix = displayPath.slice(0, slashIdx);
      const folderKey =
        stripRemotePrefix && remoteName ? `${remoteName}/${folderPrefix}` : folderPrefix;
      const leafLabel = displayPath.slice(slashIdx + 1);
      const list = folderMap.get(folderKey) ?? [];
      list.push({ shortLabel: leafLabel, node: item });
      folderMap.set(folderKey, list);
    }
  }

  const folders: BranchFolderGroup<T>[] = Array.from(folderMap.entries()).map(
    ([folderName, groupItems]) => ({
      folderName,
      items: groupItems,
    }),
  );

  return { rootItems, folders };
}

export interface ChangedFileDirectoryGroup {
  dirPath: string;
  files: CheckoutCommitFile[];
}

export function groupChangedFilesByDirectory(
  files: CheckoutCommitFile[],
): ChangedFileDirectoryGroup[] {
  const map = new Map<string, CheckoutCommitFile[]>();
  for (const file of files) {
    const lastSlash = file.path.lastIndexOf("/");
    const dir = lastSlash === -1 ? "." : file.path.slice(0, lastSlash);
    const list = map.get(dir) ?? [];
    list.push(file);
    map.set(dir, list);
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dirPath, groupFiles]) => ({
      dirPath,
      files: groupFiles,
    }));
}
