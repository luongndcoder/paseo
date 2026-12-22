import { Portal } from "@gorhom/portal";
import type {
  CheckoutCommit,
  CheckoutCommitFile,
  CheckoutGitBranchNode,
  CheckoutGitConflictState,
  CheckoutGitDiffDetail,
  CheckoutGitLogAction,
  CheckoutGitRemoteBranchNode,
  CheckoutGitStashNode,
  CheckoutGitTagNode,
} from "@getpaseo/protocol/messages";
import { useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import AlertTriangle from "lucide-react-native/icons/triangle-alert";
import Archive from "lucide-react-native/icons/archive";
import ArrowDown from "lucide-react-native/icons/arrow-down";
import ArrowLeft from "lucide-react-native/icons/arrow-left";
import ArrowRight from "lucide-react-native/icons/arrow-right";
import ArrowUp from "lucide-react-native/icons/arrow-up";
import Calendar from "lucide-react-native/icons/calendar";
import Check from "lucide-react-native/icons/check";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import Columns2 from "lucide-react-native/icons/columns-2";
import Copy from "lucide-react-native/icons/copy";
import Edit3 from "lucide-react-native/icons/pen-line";
import ExternalLink from "lucide-react-native/icons/external-link";
import FileCode2 from "lucide-react-native/icons/file-code-corner";
import Folder from "lucide-react-native/icons/folder";
import FolderGit2 from "lucide-react-native/icons/folder-git-2";
import FolderOpen from "lucide-react-native/icons/folder-open";
import GitBranch from "lucide-react-native/icons/git-branch";
import GitCommitHorizontal from "lucide-react-native/icons/git-commit-horizontal";
import GitCompare from "lucide-react-native/icons/git-compare";
import GitFork from "lucide-react-native/icons/git-fork";
import GitMerge from "lucide-react-native/icons/git-merge";
import GitPullRequest from "lucide-react-native/icons/git-pull-request";
import History from "lucide-react-native/icons/rotate-ccw-clock";
import Layers from "lucide-react-native/icons/layers";
import Play from "lucide-react-native/icons/play";
import Plus from "lucide-react-native/icons/plus";
import RefreshCw from "lucide-react-native/icons/refresh-cw";
import RotateCcw from "lucide-react-native/icons/rotate-ccw";
import Scissors from "lucide-react-native/icons/scissors";
import Search from "lucide-react-native/icons/search";
import Square from "lucide-react-native/icons/square";
import Star from "lucide-react-native/icons/star";
import Tag from "lucide-react-native/icons/tag";
import Trash2 from "lucide-react-native/icons/trash";
import Undo2 from "lucide-react-native/icons/undo-2";
import User from "lucide-react-native/icons/user";
import X from "lucide-react-native/icons/x";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { UnistylesRuntime } from "react-native-unistyles";

import { isWeb } from "@/constants/platform";
import { useToast } from "@/contexts/toast-context";
import { invalidateCheckoutGitQueriesForClient } from "@/git/query-keys";
import type { ParsedDiffFile } from "@/git/use-diff-query";
import { useHostRuntimeClient } from "@/runtime/host-runtime";
import { confirmDialog, type ConfirmDialogInput } from "@/utils/confirm-dialog";
import { useDebouncedSearchQuery } from "@/hooks/use-debounced-value";

import { type CommitGraphRowLayout, computeCommitGraphLayout } from "./commit-graph-layout";
import { CommitRowGraphSvg } from "./commit-graph-svg";
import { ndlGitStyles as styles } from "./ndl-git-modal.styles";
import {
  formatNdlFullDate,
  formatNdlTableDate,
  groupBranchesByFolder,
  groupChangedFilesByDirectory,
} from "./ndl-git-model";
import { MergeConflictResolverModal } from "./merge-conflict-resolver-modal";
import { SplitDiffViewer } from "./split-diff-viewer";

export interface NdlGitModalProps {
  visible?: boolean;
  open?: boolean;
  onClose: () => void;
  serverId: string;
  cwd: string;
  initialFilePath?: string | null;
  initialCommitSha?: string | null;
  onOpenCommitTab?: (sha: string) => void;
}

const NdlGitCommitRow = memo(function NdlGitCommitRow({
  row,
  isSelected,
  surfaceColor,
  onSelectCommit,
}: {
  row: CommitGraphRowLayout;
  isSelected: boolean;
  surfaceColor: string;
  onSelectCommit: (sha: string) => void;
}) {
  const { commit } = row;
  const refs = commit.refs ?? [];
  const handlePress = useCallback(() => onSelectCommit(commit.sha), [commit.sha, onSelectCommit]);

  return (
    <Pressable
      style={[styles.commitRow, isSelected && styles.commitRowSelected]}
      onPress={handlePress}
      testID={`ndl-git-commit-row-${commit.shortSha}`}
    >
      <CommitRowGraphSvg row={row} surfaceColor={surfaceColor} />

      <View style={styles.commitRowSubjectCol}>
        <Text
          style={[styles.commitSubjectText, isSelected && styles.commitSubjectTextSelected]}
          numberOfLines={1}
        >
          {commit.subject}
        </Text>

        {refs.length > 0 ? (
          <View style={styles.inlineRefBadgesGroup}>
            {refs.slice(0, 2).map((refLabel) => {
              const isHead = refLabel.includes("HEAD");
              const isTag = refLabel.startsWith("tag:");
              const cleanLabel = refLabel.replace(/^HEAD -> /, "").replace(/^tag: /, "");
              const badgeColor = isHead ? "#f59e0b" : isTag ? "#f43f5e" : "#10b981";
              return (
                <View
                  key={refLabel}
                  style={[
                    styles.ndlRefBadge,
                    isHead && styles.ndlRefBadgeHead,
                    isTag && styles.ndlRefBadgeTag,
                  ]}
                >
                  <Tag size={9} color={badgeColor} />
                  <Text style={styles.ndlRefBadgeText} numberOfLines={1}>
                    {cleanLabel}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : null}
      </View>

      <Text
        style={[styles.commitAuthorCol, isSelected && styles.commitMetaSelected]}
        numberOfLines={1}
      >
        {commit.authorName}
      </Text>

      <Text
        style={[styles.commitDateCol, isSelected && styles.commitMetaSelected]}
        numberOfLines={1}
      >
        {formatNdlTableDate(commit.authorDate)}
      </Text>
    </Pressable>
  );
});

export function NdlGitModal({
  visible: visibleProp,
  open,
  onClose,
  serverId,
  cwd,
  initialFilePath = null,
  initialCommitSha = null,
  onOpenCommitTab,
}: NdlGitModalProps) {
  const theme = UnistylesRuntime.getTheme();
  const visible = Boolean(visibleProp ?? open);
  const client = useHostRuntimeClient(serverId);
  const queryClient = useQueryClient();
  const toast = useToast();

  // Filter & query state
  const [allBranches, setAllBranches] = useState<boolean>(true);
  const [selectedRef, setSelectedRef] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [authorFilter, setAuthorFilter] = useState<string>("");
  const [authorFilterOpen, setAuthorFilterOpen] = useState<boolean>(false);
  const [dateFilterPreset, setDateFilterPreset] = useState<"all" | "24h" | "7d" | "30d">("all");
  const [filePathFilter, setFilePathFilter] = useState<string>(initialFilePath ?? "");
  const [refTreeFilter, setRefTreeFilter] = useState<string>("");

  // Starred favorite branches (default stars current branch & master/main)
  const [starredRefs, setStarredRefs] = useState<Set<string>>(
    () => new Set(["master", "main", "origin/master", "origin/main"]),
  );

  // Collapsible branch sub-folders
  const [collapsedBranchFolders, setCollapsedBranchFolders] = useState<Set<string>>(
    () => new Set(),
  );

  // Right pane directory grouping state (matches NDL-Git top-right file tree)
  const [groupFilesByDir, setGroupFilesByDir] = useState<boolean>(true);
  const [collapsedFileDirs, setCollapsedFileDirs] = useState<Set<string>>(() => new Set());

  // Full-screen NDL-Git "Repository Diff" Modal state (`ndl-git-ref-2.png`)
  const [repoDiffModalOpen, setRepoDiffModalOpen] = useState<boolean>(false);
  const [activeHunkIndex, setActiveHunkIndex] = useState<number>(0);
  const lastFileClickRef = useRef<{ path: string; time: number }>({ path: "", time: 0 });
  const lastBranchClickRef = useRef<{ name: string; time: number }>({ name: "", time: 0 });

  // Graph & Refs data
  const [loading, setLoading] = useState<boolean>(false);
  const [actionBusy, setActionBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<{
    kind: "info" | "success" | "error";
    text: string;
  } | null>(null);
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showModalFeedback = useCallback((kind: "info" | "success" | "error", text: string) => {
    if (statusTimerRef.current) {
      clearTimeout(statusTimerRef.current);
      statusTimerRef.current = null;
    }
    setStatusBanner({ kind, text });
    if (kind !== "info") {
      statusTimerRef.current = setTimeout(() => {
        setStatusBanner(null);
      }, 4500);
    }
  }, []);

  const [commits, setCommits] = useState<CheckoutCommit[]>([]);
  const [currentBranch, setCurrentBranch] = useState<string | null>(null);
  const [headSha, setHeadSha] = useState<string | null>(null);
  const [branches, setBranches] = useState<CheckoutGitBranchNode[]>([]);
  const [remoteBranches, setRemoteBranches] = useState<CheckoutGitRemoteBranchNode[]>([]);
  const [tags, setTags] = useState<CheckoutGitTagNode[]>([]);
  const [stashes, setStashes] = useState<CheckoutGitStashNode[]>([]);
  const [conflictState, setConflictState] = useState<CheckoutGitConflictState>({
    inProgress: null,
    conflictFiles: [],
  });

  // Tree section collapse states
  const [localBranchesOpen, setLocalBranchesOpen] = useState<boolean>(true);
  const [remoteBranchesOpen, setRemoteBranchesOpen] = useState<boolean>(true);
  const [tagsOpen, setTagsOpen] = useState<boolean>(false);
  const [stashesOpen, setStashesOpen] = useState<boolean>(true);

  // Selected commit / stash / compare & file diff
  const [selectedCommitSha, setSelectedCommitSha] = useState<string | null>(
    initialCommitSha ?? null,
  );
  const [selectedStashIndex, setSelectedStashIndex] = useState<number | null>(null);
  const [stashDetail, setStashDetail] = useState<CheckoutGitDiffDetail | null>(null);
  const [selectedCompareRef, setSelectedCompareRef] = useState<string | null>(null);
  const [compareDetail, setCompareDetail] = useState<CheckoutGitDiffDetail | null>(null);

  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null);
  const [selectedFileDiff, setSelectedFileDiff] = useState<ParsedDiffFile | null>(null);
  const [loadingFileDiff, setLoadingFileDiff] = useState<boolean>(false);
  const [diffViewMode, setDiffViewMode] = useState<"unified" | "split">("split");

  // 3-Way Merge Conflict Resolver modal state
  const [conflictModalOpen, setConflictModalOpen] = useState<boolean>(false);
  const [conflictInitialFile, setConflictInitialFile] = useState<string | null>(null);

  // Inline prompt state (rendered at top of Git window so it is always visible)
  const [promptMode, setPromptMode] = useState<
    | null
    | { kind: "new-branch"; targetSha: string; defaultLabel: string }
    | { kind: "new-tag"; targetSha: string }
    | { kind: "reset"; targetSha: string }
    | { kind: "reword"; targetSha: string; initialMessage: string }
    | { kind: "squash"; targetSha: string; initialMessage: string }
    | { kind: "new-stash" }
    | { kind: "stash-branch"; stashIndex: number; stashRef: string }
    | {
        kind: "confirm-action";
        title: string;
        message: string;
        confirmLabel: string;
        destructive?: boolean;
        action: CheckoutGitLogAction;
      }
  >(null);
  const [promptInputValue, setPromptInputValue] = useState<string>("");

  useEffect(() => {
    if (initialFilePath !== undefined && initialFilePath !== null) {
      setFilePathFilter(initialFilePath);
    }
  }, [initialFilePath]);

  useEffect(() => {
    if (initialCommitSha) {
      setSelectedCommitSha(initialCommitSha);
    }
  }, [initialCommitSha]);

  // Debounce the text filters so typing does not spawn a git log request per keystroke.
  const debouncedSearchQuery = useDebouncedSearchQuery(searchQuery.trim(), 250);
  const debouncedAuthorFilter = useDebouncedSearchQuery(authorFilter.trim(), 250);
  const debouncedFilePathFilter = useDebouncedSearchQuery(filePathFilter.trim(), 250);

  const fetchGraphData = useCallback(
    async (manualRefresh = false) => {
      if (!client || !cwd || !visible) return;
      setLoading(true);
      setErrorMsg(null);
      if (manualRefresh) {
        showModalFeedback("info", "Refreshing Git log...");
      }
      try {
        const response = await client.queryGitGraphLog(cwd, {
          allBranches: selectedRef ? false : allBranches,
          ref: selectedRef ?? undefined,
          search: debouncedSearchQuery || undefined,
          author: debouncedAuthorFilter || undefined,
          filePath: debouncedFilePathFilter || undefined,
          limit: 250,
        });
        setCommits(response.commits ?? []);
        setCurrentBranch(response.currentBranch ?? null);
        setHeadSha(response.headSha ?? null);
        setBranches(response.branches ?? []);
        setRemoteBranches(response.remoteBranches ?? []);
        setTags(response.tags ?? []);
        setStashes(response.stashes ?? []);
        setConflictState(
          response.conflictState ?? {
            inProgress: null,
            conflictFiles: [],
          },
        );

        if (response.commits.length > 0) {
          setSelectedCommitSha((prev) =>
            prev && response.commits.some((c) => c.sha === prev) ? prev : response.commits[0].sha,
          );
        } else {
          setSelectedCommitSha(null);
        }
        if (manualRefresh) {
          showModalFeedback(
            "success",
            `Refreshed Git log (${response.commits?.length ?? 0} commits)`,
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to load git graph";
        setErrorMsg(msg);
        if (manualRefresh) {
          showModalFeedback("error", msg);
        }
      } finally {
        setLoading(false);
      }
    },
    [
      allBranches,
      client,
      cwd,
      debouncedAuthorFilter,
      debouncedFilePathFilter,
      debouncedSearchQuery,
      selectedRef,
      showModalFeedback,
      visible,
    ],
  );

  useEffect(() => {
    if (visible) {
      void fetchGraphData();
    }
  }, [fetchGraphData, visible]);

  // Keyboard shortcuts on Web (Escape closes Repository Diff first, then Git Window; Cmd+D opens Repository Diff)
  useEffect(() => {
    if (!isWeb || !visible || conflictModalOpen || typeof window === "undefined") return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (repoDiffModalOpen) {
          setRepoDiffModalOpen(false);
        } else {
          onClose();
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d") {
        if (selectedFilePath) {
          e.preventDefault();
          setRepoDiffModalOpen((prev) => !prev);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [conflictModalOpen, onClose, repoDiffModalOpen, selectedFilePath, visible]);

  // Filter commits by Date preset if active
  const visibleCommits = useMemo(() => {
    if (dateFilterPreset === "all") return commits;
    const now = Date.now();
    const cutoffMs =
      dateFilterPreset === "24h"
        ? 24 * 3600 * 1000
        : dateFilterPreset === "7d"
          ? 7 * 24 * 3600 * 1000
          : 30 * 24 * 3600 * 1000;
    return commits.filter((c) => {
      const t = new Date(c.authorDate).getTime();
      return !Number.isNaN(t) && now - t <= cutoffMs;
    });
  }, [commits, dateFilterPreset]);

  const selectedCommit = useMemo(
    () =>
      visibleCommits.find((c) => c.sha === selectedCommitSha) ??
      commits.find((c) => c.sha === selectedCommitSha) ??
      null,
    [commits, selectedCommitSha, visibleCommits],
  );

  // Load stash detail when selectedStashIndex changes
  useEffect(() => {
    if (!client || !cwd || selectedStashIndex === null) {
      setStashDetail(null);
      return;
    }
    let cancelled = false;
    setLoadingFileDiff(true);
    client
      .getGitStashDetail(cwd, selectedStashIndex)
      .then((res) => {
        if (!cancelled) {
          setStashDetail(res.stashDetail);
          const firstPath = res.stashDetail?.files[0]?.path ?? null;
          setSelectedFilePath(firstPath);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStashDetail(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingFileDiff(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [client, cwd, selectedStashIndex]);

  // Load compare detail when selectedCompareRef changes
  useEffect(() => {
    if (!client || !cwd || !selectedCompareRef) {
      setCompareDetail(null);
      return;
    }
    let cancelled = false;
    setLoadingFileDiff(true);
    client
      .getGitCompareDetail(cwd, selectedCompareRef)
      .then((res) => {
        if (!cancelled) {
          setCompareDetail(res.compareDetail);
          const firstPath = res.compareDetail?.files[0]?.path ?? null;
          setSelectedFilePath(firstPath);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCompareDetail(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingFileDiff(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [client, cwd, selectedCompareRef]);

  // Load file diff when selectedFilePath changes
  useEffect(() => {
    setActiveHunkIndex(0);
    if (selectedStashIndex !== null) {
      const diff = stashDetail?.diffs.find((d) => d.path === selectedFilePath) ?? null;
      setSelectedFileDiff(diff as ParsedDiffFile | null);
      return;
    }
    if (selectedCompareRef !== null) {
      const diff = compareDetail?.diffs.find((d) => d.path === selectedFilePath) ?? null;
      setSelectedFileDiff(diff as ParsedDiffFile | null);
      return;
    }
    if (!client || !cwd || !selectedCommit || !selectedFilePath) {
      setSelectedFileDiff(null);
      return;
    }
    let cancelled = false;
    setLoadingFileDiff(true);
    client
      .getCommitFileDiff(cwd, selectedCommit.sha, selectedFilePath)
      .then((res) => {
        if (!cancelled) {
          setSelectedFileDiff(res.file);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSelectedFileDiff(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingFileDiff(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [
    client,
    compareDetail,
    cwd,
    selectedCommit,
    selectedCompareRef,
    selectedFilePath,
    selectedStashIndex,
    stashDetail,
  ]);

  // Auto-select first file of selected commit when not in stash/compare mode
  useEffect(() => {
    if (selectedStashIndex !== null || selectedCompareRef !== null) return;
    if (selectedCommit && selectedCommit.files.length > 0) {
      setSelectedFilePath(selectedCommit.files[0].path);
    } else {
      setSelectedFilePath(null);
    }
  }, [selectedCommit, selectedCompareRef, selectedStashIndex]);

  const graphLayout = useMemo(() => computeCommitGraphLayout(visibleCommits), [visibleCommits]);

  const executeGitAction = useCallback(
    async (action: CheckoutGitLogAction, skipConfirm = false) => {
      if (!client || !cwd || actionBusy) return;
      if (!skipConfirm) {
        const shortTarget = action.target.length === 40 ? action.target.slice(0, 7) : action.target;
        const headLabel = currentBranch ?? "HEAD";
        let confirmInput: ConfirmDialogInput | null = null;
        switch (action.kind) {
          case "merge-ref":
            confirmInput = {
              title: `Merge '${shortTarget}' into '${headLabel}'?`,
              message: `Merge changes from '${shortTarget}' into current branch '${headLabel}'. Any uncommitted local changes will be automatically stashed and restored.`,
              confirmLabel: "Merge Branch",
              branchFlow: { from: shortTarget, to: headLabel, actionLabel: "MERGE INTO" },
              badges: [
                { label: "Auto-Stash: ON", tone: "emerald" },
                { label: "3-Way Conflict Resolver", tone: "cyan" },
              ],
            };
            break;
          case "rebase-onto":
            confirmInput = {
              title: `Rebase '${headLabel}' onto '${shortTarget}'?`,
              message: `Reapply commits from '${headLabel}' on top of '${shortTarget}'. Any uncommitted local changes will be automatically stashed and restored.`,
              confirmLabel: "Rebase Branch",
              branchFlow: { from: headLabel, to: shortTarget, actionLabel: "REBASE ONTO" },
              badges: [
                { label: "Auto-Stash: ON", tone: "emerald" },
                { label: "3-Way Conflict Resolver", tone: "cyan" },
              ],
            };
            break;
          case "cherry-pick":
            confirmInput = {
              title: `Cherry-Pick Commit ${shortTarget}?`,
              message: `Apply commit ${shortTarget} onto current branch '${headLabel}'. Uncommitted local changes will be auto-stashed and restored.`,
              confirmLabel: "Cherry-Pick",
              branchFlow: { from: shortTarget, to: headLabel, actionLabel: "CHERRY-PICK" },
              badges: [{ label: "Auto-Stash: ON", tone: "emerald" }],
            };
            break;
          case "revert":
            confirmInput = {
              title: `Revert Commit ${shortTarget}?`,
              message: `Create a new commit on '${headLabel}' that reverses all changes introduced by commit ${shortTarget}.`,
              confirmLabel: "Revert Commit",
              branchFlow: { from: shortTarget, to: headLabel, actionLabel: "REVERT ON" },
              badges: [{ label: "Auto-Stash: ON", tone: "emerald" }],
            };
            break;
          case "drop-commit":
            confirmInput = {
              title: "Drop Commit",
              message: `Permanently drop commit ${shortTarget} from branch '${headLabel}' history?`,
              confirmLabel: "Drop Commit",
              destructive: true,
            };
            break;
          case "reset": {
            const resetMode = action.mode ?? "mixed";
            confirmInput = {
              title: `Reset Current Branch (--${resetMode})`,
              message:
                resetMode === "hard"
                  ? `Reset "${headLabel}" to ${shortTarget} (--hard)? Uncommitted working tree and staged changes will be permanently discarded!`
                  : `Move "${headLabel}" HEAD pointer to ${shortTarget} (--${resetMode})? Working tree files will be preserved.`,
              confirmLabel: `Reset --${resetMode.toUpperCase()}`,
              destructive: resetMode === "hard",
              branchFlow: {
                from: headLabel,
                to: shortTarget,
                actionLabel: `RESET --${resetMode.toUpperCase()}`,
              },
            };
            break;
          }
          case "delete-branch":
            confirmInput = {
              title: "Delete Branch",
              message: `Delete local branch "${action.target}"?`,
              confirmLabel: "Delete Branch",
              destructive: true,
            };
            break;
          case "delete-tag":
            confirmInput = {
              title: "Delete Tag",
              message: `Delete tag "${action.target}"?`,
              confirmLabel: "Delete Tag",
              destructive: true,
            };
            break;
          case "stash-drop":
            confirmInput = {
              title: "Drop Stash",
              message: `Permanently delete stash@{${action.target}}?`,
              confirmLabel: "Drop Stash",
              destructive: true,
            };
            break;
          case "apply-hunk-patch":
            if (action.patchMode !== "stage") {
              confirmInput = {
                title: "Rollback Diff Hunk",
                message: `Discard changes in this hunk from "${action.target}"?`,
                confirmLabel: "Rollback Hunk",
                destructive: true,
              };
            }
            break;
          case "abort-operation":
            confirmInput = {
              title: "Abort Git Operation",
              message: "Abort the current Merge / Rebase / Cherry-Pick and restore previous state?",
              confirmLabel: "Abort Operation",
              destructive: true,
            };
            break;
          default:
            break;
        }
        if (confirmInput) {
          const ok = await confirmDialog(confirmInput);
          if (!ok) {
            return;
          }
        }
      }

      setActionBusy(true);
      showModalFeedback(
        "info",
        action.kind === "checkout-ref"
          ? `Switching HEAD to ${action.target}...`
          : `Running ${action.kind} (${action.target})...`,
      );
      try {
        const res = await client.runGitLogAction(cwd, action);
        if (!res.success) {
          const errText = res.message ?? `Git ${action.kind} failed`;
          showModalFeedback("error", errText);
          toast.error(errText);
          await fetchGraphData();
          return;
        }
        const msg = res.message || `Executed ${action.kind}`;
        const hasConflict = msg.startsWith("CONFLICT:");
        showModalFeedback(hasConflict ? "error" : "success", msg);
        toast.show(msg);
        setPromptMode(null);
        setPromptInputValue("");
        if (action.kind === "stash-drop" || action.kind === "stash-pop") {
          setSelectedStashIndex(null);
        }
        if (action.kind === "delete-branch" && selectedRef === action.target) {
          setSelectedRef(null);
        }
        await invalidateCheckoutGitQueriesForClient(queryClient, { serverId, cwd });
        await fetchGraphData();
        if (hasConflict) {
          setConflictModalOpen(true);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : `Git ${action.kind} failed`;
        showModalFeedback("error", message);
        toast.error(message);
        await fetchGraphData();
      } finally {
        setActionBusy(false);
      }
    },
    [
      actionBusy,
      client,
      currentBranch,
      cwd,
      fetchGraphData,
      queryClient,
      selectedRef,
      serverId,
      showModalFeedback,
      toast,
    ],
  );

  const handlePull = useCallback(async () => {
    if (!client || !cwd || actionBusy) return;
    setActionBusy(true);
    showModalFeedback("info", `Pulling latest changes into ${currentBranch ?? "HEAD"}...`);
    try {
      await client.checkoutPull(cwd);
      showModalFeedback("success", `Pulled latest changes into ${currentBranch ?? "HEAD"}`);
      toast.show("Pulled latest changes");
      await invalidateCheckoutGitQueriesForClient(queryClient, { serverId, cwd });
      await fetchGraphData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Pull failed";
      showModalFeedback("error", `Pull failed: ${msg}`);
      toast.error(msg);
    } finally {
      setActionBusy(false);
    }
  }, [
    actionBusy,
    client,
    currentBranch,
    cwd,
    fetchGraphData,
    queryClient,
    serverId,
    showModalFeedback,
    toast,
  ]);

  const handlePush = useCallback(async () => {
    if (!client || !cwd || actionBusy) return;
    setActionBusy(true);
    showModalFeedback("info", `Pushing ${currentBranch ?? "HEAD"} to remote...`);
    try {
      await client.checkoutPush(cwd);
      showModalFeedback("success", `Pushed ${currentBranch ?? "HEAD"} to remote`);
      toast.show("Pushed current branch");
      await invalidateCheckoutGitQueriesForClient(queryClient, { serverId, cwd });
      await fetchGraphData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Push failed";
      showModalFeedback("error", `Push failed: ${msg}`);
      toast.error(msg);
    } finally {
      setActionBusy(false);
    }
  }, [
    actionBusy,
    client,
    currentBranch,
    cwd,
    fetchGraphData,
    queryClient,
    serverId,
    showModalFeedback,
    toast,
  ]);

  const handleCopySha = useCallback(
    async (sha: string) => {
      await Clipboard.setStringAsync(sha);
      showModalFeedback("success", `Copied SHA ${sha.slice(0, 8)}`);
      toast.show(`Copied SHA ${sha.slice(0, 8)}`);
    },
    [showModalFeedback, toast],
  );

  const toggleStarRef = useCallback((refName: string) => {
    setStarredRefs((prev) => {
      const next = new Set(prev);
      if (next.has(refName)) {
        next.delete(refName);
      } else {
        next.add(refName);
      }
      return next;
    });
  }, []);

  const toggleBranchFolder = useCallback((folderKey: string) => {
    setCollapsedBranchFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderKey)) {
        next.delete(folderKey);
      } else {
        next.add(folderKey);
      }
      return next;
    });
  }, []);

  const toggleFileDir = useCallback((dirPath: string) => {
    setCollapsedFileDirs((prev) => {
      const next = new Set(prev);
      if (next.has(dirPath)) {
        next.delete(dirPath);
      } else {
        next.add(dirPath);
      }
      return next;
    });
  }, []);

  const filteredLocalBranches = useMemo(() => {
    const q = refTreeFilter.trim().toLowerCase();
    if (!q) return branches;
    return branches.filter((b) => b.name.toLowerCase().includes(q));
  }, [branches, refTreeFilter]);

  const filteredRemoteBranches = useMemo(() => {
    const q = refTreeFilter.trim().toLowerCase();
    if (!q) return remoteBranches;
    return remoteBranches.filter((b) => b.name.toLowerCase().includes(q));
  }, [remoteBranches, refTreeFilter]);

  const filteredTags = useMemo(() => {
    const q = refTreeFilter.trim().toLowerCase();
    if (!q) return tags;
    return tags.filter((t) => t.name.toLowerCase().includes(q));
  }, [tags, refTreeFilter]);

  const filteredStashes = useMemo(() => {
    const q = refTreeFilter.trim().toLowerCase();
    if (!q) return stashes;
    return stashes.filter(
      (s) => s.ref.toLowerCase().includes(q) || s.message.toLowerCase().includes(q),
    );
  }, [stashes, refTreeFilter]);

  const groupedLocalBranches = useMemo(
    () => groupBranchesByFolder(filteredLocalBranches, starredRefs, false),
    [filteredLocalBranches, starredRefs],
  );

  const groupedRemoteBranches = useMemo(
    () => groupBranchesByFolder(filteredRemoteBranches, starredRefs, true),
    [filteredRemoteBranches, starredRefs],
  );

  const activeChangedFiles = useMemo(() => {
    if (selectedStashIndex !== null) {
      return stashDetail?.files ?? [];
    }
    if (selectedCompareRef !== null) {
      return compareDetail?.files ?? [];
    }
    return selectedCommit?.files ?? [];
  }, [compareDetail, selectedCommit, selectedCompareRef, selectedStashIndex, stashDetail]);

  const groupedChangedFiles = useMemo(
    () => groupChangedFilesByDirectory(activeChangedFiles),
    [activeChangedFiles],
  );

  const selectedFileIndex = useMemo(
    () => activeChangedFiles.findIndex((f) => f.path === selectedFilePath),
    [activeChangedFiles, selectedFilePath],
  );

  const handleSelectCommit = useCallback((sha: string) => {
    setSelectedStashIndex(null);
    setSelectedCompareRef(null);
    setSelectedCommitSha(sha);
  }, []);

  const handleFileRowPress = useCallback((path: string) => {
    const now = Date.now();
    if (lastFileClickRef.current.path === path && now - lastFileClickRef.current.time < 360) {
      setSelectedFilePath(path);
      setRepoDiffModalOpen(true);
    } else {
      setSelectedFilePath(path);
    }
    lastFileClickRef.current = { path, time: now };
  }, []);

  const selectedLocalBranchObj = useMemo(
    () => branches.find((b) => b.name === selectedRef) ?? null,
    [branches, selectedRef],
  );
  const selectedRemoteBranchObj = useMemo(
    () => remoteBranches.find((rb) => rb.name === selectedRef) ?? null,
    [remoteBranches, selectedRef],
  );
  const selectedTagObj = useMemo(
    () => tags.find((t) => t.name === selectedRef) ?? null,
    [tags, selectedRef],
  );

  if (!visible) return null;

  const logTabTitle = selectedRef
    ? `Log: ${selectedRef}`
    : !allBranches
      ? `Log: HEAD (${currentBranch ?? "detached"})`
      : "Log: All";

  const renderLocalBranchRow = (
    b: CheckoutGitBranchNode,
    shortLabel: string,
    indented: boolean,
  ) => {
    const isSelected = selectedRef === b.name;
    const isStarred = starredRefs.has(b.name) || b.isCurrent;
    return (
      <View key={`local-${b.name}`}>
        <Pressable
          style={[
            styles.refTreeItem,
            indented && styles.refTreeItemIndented,
            isSelected && styles.refTreeItemSelected,
          ]}
          onPress={() => {
            const now = Date.now();
            if (
              lastBranchClickRef.current.name === b.name &&
              now - lastBranchClickRef.current.time < 360 &&
              !b.isCurrent
            ) {
              lastBranchClickRef.current = { name: "", time: 0 };
              void executeGitAction({ kind: "checkout-ref", target: b.name });
              return;
            }
            lastBranchClickRef.current = { name: b.name, time: now };
            setSelectedStashIndex(null);
            setSelectedCompareRef(null);
            setSelectedRef(b.name);
            setAllBranches(false);
          }}
          testID={`ndl-git-branch-local-${b.name}`}
        >
          <Pressable
            onPress={(e) => {
              e.stopPropagation?.();
              toggleStarRef(b.name);
            }}
            hitSlop={4}
          >
            <Star
              size={11}
              color={isStarred ? "#f59e0b" : "#475569"}
              fill={isStarred ? "#f59e0b" : "transparent"}
            />
          </Pressable>
          <GitBranch size={12} color={b.isCurrent ? "#10b981" : "#94a3b8"} />
          <Text
            style={[
              styles.refTreeItemText,
              b.isCurrent && styles.refTreeItemCurrentText,
              isSelected && styles.refTreeItemSelectedText,
            ]}
            numberOfLines={1}
          >
            {shortLabel}
          </Text>
          {(b.ahead ?? 0) > 0 || (b.behind ?? 0) > 0 ? (
            <Text style={styles.aheadBehindBadge}>
              {(b.ahead ?? 0) > 0 ? `↑${b.ahead}` : ""}
              {(b.ahead ?? 0) > 0 && (b.behind ?? 0) > 0 ? " " : ""}
              {(b.behind ?? 0) > 0 ? `↓${b.behind}` : ""}
            </Text>
          ) : null}
        </Pressable>
        {isSelected && !b.isCurrent ? (
          <View style={styles.inlineBranchActionStrip} testID={`ndl-git-branch-popup-${b.name}`}>
            <Pressable
              style={styles.inlineBranchCheckoutBtn}
              disabled={actionBusy}
              onPress={() => void executeGitAction({ kind: "checkout-ref", target: b.name })}
              testID={`ndl-git-inline-checkout-${b.name}`}
            >
              <Text style={styles.inlineBranchCheckoutText}>Checkout</Text>
            </Pressable>
            <Pressable
              style={styles.inlineBranchMergeBtn}
              disabled={actionBusy}
              onPress={() => void executeGitAction({ kind: "merge-ref", target: b.name })}
              testID={`ndl-git-inline-merge-${b.name}`}
            >
              <Text style={styles.inlineBranchMergeText}>Merge into {currentBranch ?? "HEAD"}</Text>
            </Pressable>
            <Pressable
              style={styles.inlineBranchNeutralBtn}
              disabled={actionBusy}
              onPress={() => void executeGitAction({ kind: "rebase-onto", target: b.name })}
              testID={`ndl-git-inline-rebase-${b.name}`}
            >
              <Text style={styles.inlineBranchNeutralText}>Rebase</Text>
            </Pressable>
            <Pressable
              style={styles.inlineBranchNeutralBtn}
              disabled={actionBusy}
              onPress={() => {
                setSelectedStashIndex(null);
                setSelectedCompareRef((prev) => (prev === b.name ? null : b.name));
              }}
              testID={`ndl-git-inline-compare-${b.name}`}
            >
              <Text style={styles.inlineBranchNeutralText}>Compare</Text>
            </Pressable>
            <Pressable
              style={styles.inlineBranchDangerBtn}
              disabled={actionBusy}
              onPress={() => void executeGitAction({ kind: "delete-branch", target: b.name })}
              testID={`ndl-git-inline-delete-${b.name}`}
            >
              <Text style={styles.inlineBranchDangerText}>Delete</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    );
  };

  const renderRemoteBranchRow = (
    rb: CheckoutGitRemoteBranchNode,
    shortLabel: string,
    indented: boolean,
  ) => {
    const isSelected = selectedRef === rb.name;
    const isStarred = starredRefs.has(rb.name);
    return (
      <View key={`remote-${rb.name}`}>
        <Pressable
          style={[
            styles.refTreeItem,
            indented && styles.refTreeItemIndented,
            isSelected && styles.refTreeItemSelected,
          ]}
          onPress={() => {
            setSelectedStashIndex(null);
            setSelectedCompareRef(null);
            setSelectedRef(rb.name);
            setAllBranches(false);
          }}
          testID={`ndl-git-branch-remote-${rb.name}`}
        >
          <Pressable
            onPress={(e) => {
              e.stopPropagation?.();
              toggleStarRef(rb.name);
            }}
            hitSlop={4}
          >
            <Star
              size={11}
              color={isStarred ? "#f59e0b" : "#475569"}
              fill={isStarred ? "#f59e0b" : "transparent"}
            />
          </Pressable>
          <GitFork size={12} color="#06b6d4" />
          <Text
            style={[styles.refTreeItemText, isSelected && styles.refTreeItemSelectedText]}
            numberOfLines={1}
          >
            {shortLabel}
          </Text>
        </Pressable>
        {isSelected ? (
          <View style={styles.inlineBranchActionStrip} testID={`ndl-git-branch-popup-${rb.name}`}>
            <Pressable
              style={styles.inlineBranchCheckoutBtn}
              disabled={actionBusy}
              onPress={() => void executeGitAction({ kind: "checkout-ref", target: rb.name })}
              testID={`ndl-git-inline-checkout-${rb.name}`}
            >
              <Text style={styles.inlineBranchCheckoutText}>Checkout</Text>
            </Pressable>
            <Pressable
              style={styles.inlineBranchMergeBtn}
              disabled={actionBusy}
              onPress={() => void executeGitAction({ kind: "merge-ref", target: rb.name })}
              testID={`ndl-git-inline-merge-${rb.name}`}
            >
              <Text style={styles.inlineBranchMergeText}>Merge into {currentBranch ?? "HEAD"}</Text>
            </Pressable>
            <Pressable
              style={styles.inlineBranchNeutralBtn}
              disabled={actionBusy}
              onPress={() => void executeGitAction({ kind: "rebase-onto", target: rb.name })}
              testID={`ndl-git-inline-rebase-${rb.name}`}
            >
              <Text style={styles.inlineBranchNeutralText}>Rebase</Text>
            </Pressable>
            <Pressable
              style={styles.inlineBranchNeutralBtn}
              disabled={actionBusy}
              onPress={() => {
                setSelectedStashIndex(null);
                setSelectedCompareRef((prev) => (prev === rb.name ? null : rb.name));
              }}
              testID={`ndl-git-inline-compare-${rb.name}`}
            >
              <Text style={styles.inlineBranchNeutralText}>Compare</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    );
  };

  const renderChangedFileRow = (
    f: CheckoutCommitFile,
    showDirSuffix: boolean,
    indented: boolean,
  ) => {
    const isFileSelected = f.path === selectedFilePath;
    const lastSlash = f.path.lastIndexOf("/");
    const fileName = lastSlash === -1 ? f.path : f.path.slice(lastSlash + 1);
    const dirName = lastSlash === -1 ? "" : f.path.slice(0, lastSlash);
    const statusColor =
      f.status === "added"
        ? "#10b981"
        : f.status === "deleted"
          ? "#f43f5e"
          : f.status === "renamed"
            ? "#06b6d4"
            : theme.colorScheme === "dark"
              ? "#60a5fa"
              : "#2563eb";

    return (
      <Pressable
        key={f.path}
        style={[
          styles.fileTreeLeafRow,
          indented && styles.fileTreeLeafIndented,
          isFileSelected && styles.fileTreeLeafSelected,
        ]}
        onPress={() => handleFileRowPress(f.path)}
      >
        <FileCode2 size={13} color={statusColor} />
        <Text style={[styles.fileTreeLeafName, { color: statusColor }]} numberOfLines={1}>
          {fileName}
        </Text>
        {showDirSuffix && dirName ? (
          <Text style={styles.fileTreeLeafDirHint} numberOfLines={1}>
            {dirName}
          </Text>
        ) : null}
        <View style={styles.commitFileStats}>
          {f.additions > 0 ? <Text style={styles.statAdd}>+{f.additions}</Text> : null}
          {f.deletions > 0 ? <Text style={styles.statDel}>-{f.deletions}</Text> : null}
          <Pressable
            style={styles.fileRowQuickDiffBtn}
            onPress={(e) => {
              e.stopPropagation?.();
              setSelectedFilePath(f.path);
              setRepoDiffModalOpen(true);
            }}
            hitSlop={4}
            testID={`open-repo-diff-${fileName}`}
          >
            <Columns2 size={11} color={theme.colors.foregroundMuted} />
          </Pressable>
        </View>
      </Pressable>
    );
  };

  const hunkCount = selectedFileDiff?.hunks?.length ?? 0;
  const parentShortSha = selectedCommit?.parents?.[0]?.slice(0, 8) ?? "base";
  const commitShortSha =
    selectedStashIndex !== null
      ? `stash@{${selectedStashIndex}}`
      : selectedCompareRef !== null
        ? "HEAD"
        : (selectedCommit?.shortSha ?? "HEAD");
  const leftLabel =
    selectedCompareRef !== null
      ? `${selectedCompareRef} ${selectedFilePath ?? ""}`
      : `${parentShortSha} ${selectedFilePath ?? ""}`;
  const rightLabel = `${commitShortSha} ${selectedFilePath ?? ""}`;

  const modalContent = (
    <>
      <View style={styles.backdrop} testID="ndl-git-modal-backdrop">
        <View style={styles.modalWindow} testID="ndl-git-modal">
          {/* NDL-Git Tool Window Top Tab Bar */}
          <View style={styles.topHeader}>
            <View style={styles.topHeaderLeft}>
              <Text style={styles.toolWindowTitle}>NDL-Git</Text>

              {/* Active Log Tab Pill (`Log: master ×`) */}
              <View style={styles.toolWindowTabActive}>
                <GitBranch size={12} color="#10b981" />
                <Text style={styles.toolWindowTabText}>{logTabTitle}</Text>
                {selectedRef || !allBranches ? (
                  <Pressable
                    onPress={() => {
                      setSelectedRef(null);
                      setAllBranches(true);
                    }}
                    hitSlop={6}
                  >
                    <X size={11} color={theme.colors.foregroundMuted} />
                  </Pressable>
                ) : null}
              </View>

              {currentBranch ? (
                <View style={styles.currentBranchPill}>
                  <Text style={styles.currentBranchPillText}>HEAD → {currentBranch}</Text>
                </View>
              ) : null}

              {(selectedLocalBranchObj && !selectedLocalBranchObj.isCurrent) ||
              selectedRemoteBranchObj ? (
                <>
                  <Pressable
                    style={({ pressed }) => [
                      styles.headerSwitchBranchBtn,
                      pressed && styles.btnPressed,
                    ]}
                    disabled={actionBusy}
                    onPress={() =>
                      void executeGitAction({
                        kind: "checkout-ref",
                        target: (selectedLocalBranchObj ?? selectedRemoteBranchObj)!.name,
                      })
                    }
                    testID="ndl-git-header-checkout-selected-btn"
                  >
                    <GitBranch size={11} color="#10b981" />
                    <Text style={styles.headerSwitchBranchBtnText}>
                      Checkout {(selectedLocalBranchObj ?? selectedRemoteBranchObj)!.name}
                    </Text>
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [
                      styles.headerMergeBranchBtn,
                      pressed && styles.btnPressed,
                    ]}
                    disabled={actionBusy}
                    onPress={() =>
                      void executeGitAction({
                        kind: "merge-ref",
                        target: (selectedLocalBranchObj ?? selectedRemoteBranchObj)!.name,
                      })
                    }
                    testID="ndl-git-header-merge-selected-btn"
                  >
                    <GitMerge size={11} color="#06b6d4" />
                    <Text style={styles.headerMergeBranchBtnText}>
                      Merge into {currentBranch ?? "HEAD"}
                    </Text>
                  </Pressable>
                </>
              ) : null}
            </View>

            <View style={styles.topHeaderActions}>
              {conflictState.conflictFiles.length > 0 ? (
                <Pressable
                  style={({ pressed }) => [
                    styles.headerActionBtn,
                    styles.headerConflictBtn,
                    pressed && styles.btnPressed,
                  ]}
                  onPress={() => {
                    setConflictInitialFile(conflictState.conflictFiles[0] ?? null);
                    setConflictModalOpen(true);
                  }}
                  testID="ndl-git-open-conflicts-btn"
                >
                  <AlertTriangle size={13} color="#f59e0b" />
                  <Text style={styles.headerConflictBtnText}>
                    Resolve Conflicts ({conflictState.conflictFiles.length})
                  </Text>
                </Pressable>
              ) : null}
              <Pressable
                style={({ pressed }) => [styles.headerActionBtn, pressed && styles.btnPressed]}
                onPress={() => {
                  setPromptMode((prev) =>
                    prev?.kind === "new-stash" ? null : { kind: "new-stash" },
                  );
                  setPromptInputValue("");
                }}
                disabled={actionBusy}
                testID="ndl-git-stash-create-btn"
              >
                <Archive size={13} color="#f59e0b" />
                <Text style={styles.headerActionBtnText}>Stash</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.headerActionBtn, pressed && styles.btnPressed]}
                onPress={() => void fetchGraphData(true)}
                disabled={loading || actionBusy}
                testID="ndl-git-refresh-btn"
              >
                <RefreshCw size={13} color={theme.colors.foregroundMuted} />
                <Text style={styles.headerActionBtnText}>
                  {loading ? "Refreshing..." : "Refresh"}
                </Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.headerActionBtn, pressed && styles.btnPressed]}
                onPress={() => void handlePull()}
                disabled={actionBusy}
                testID="ndl-git-pull-btn"
              >
                <ArrowDown size={13} color="#06b6d4" />
                <Text style={styles.headerActionBtnText}>Pull</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.headerActionBtn, pressed && styles.btnPressed]}
                onPress={() => void handlePush()}
                disabled={actionBusy}
                testID="ndl-git-push-btn"
              >
                <ArrowUp size={13} color="#10b981" />
                <Text style={styles.headerActionBtnText}>Push</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.closeBtn, pressed && styles.btnPressed]}
                onPress={onClose}
                testID="ndl-git-close-btn"
              >
                <X size={16} color={theme.colors.foregroundMuted} />
              </Pressable>
            </View>
          </View>

          {/* In-Modal Live Action Status Feedback Bar (always visible inside portal) */}
          {statusBanner ? (
            <View
              style={[
                styles.statusFeedbackBar,
                statusBanner.kind === "error"
                  ? styles.statusFeedbackError
                  : statusBanner.kind === "success"
                    ? styles.statusFeedbackSuccess
                    : styles.statusFeedbackInfo,
              ]}
              testID="ndl-git-status-banner"
            >
              <Text
                style={[
                  styles.statusFeedbackText,
                  statusBanner.kind === "error"
                    ? { color: "#f43f5e" }
                    : statusBanner.kind === "success"
                      ? { color: "#10b981" }
                      : { color: "#06b6d4" },
                ]}
                numberOfLines={2}
              >
                {statusBanner.kind === "success"
                  ? `✓ ${statusBanner.text}`
                  : statusBanner.kind === "error"
                    ? `⚠ ${statusBanner.text}`
                    : `⟳ ${statusBanner.text}`}
              </Text>
              <Pressable onPress={() => setStatusBanner(null)} hitSlop={6}>
                <X size={13} color="#94a3b8" />
              </Pressable>
            </View>
          ) : null}

          {/* Top-Level Prompt / Confirmation Bar (Stash, New Branch, Tag, Reword, Squash, Reset, Confirm) */}
          {promptMode ? (
            <View style={styles.topPromptBar} testID="ndl-git-top-prompt-bar">
              {promptMode.kind === "confirm-action" ? (
                <View style={styles.topPromptRow}>
                  <AlertTriangle size={13} color={promptMode.destructive ? "#f43f5e" : "#f59e0b"} />
                  <Text style={styles.topPromptTitle}>{promptMode.title}:</Text>
                  <Text style={styles.topPromptMessage} numberOfLines={1}>
                    {promptMode.message}
                  </Text>
                  <Pressable
                    style={[
                      styles.promptConfirmBtn,
                      promptMode.destructive && styles.promptConfirmDangerBtn,
                    ]}
                    disabled={actionBusy}
                    onPress={() => void executeGitAction(promptMode.action, true)}
                  >
                    <Check size={12} color={promptMode.destructive ? "#ffffff" : "#0f172a"} />
                    <Text
                      style={[
                        styles.promptConfirmText,
                        promptMode.destructive && { color: "#ffffff" },
                      ]}
                    >
                      {promptMode.confirmLabel}
                    </Text>
                  </Pressable>
                  <Pressable style={styles.promptCancelBtn} onPress={() => setPromptMode(null)}>
                    <Text style={styles.promptCancelText}>Cancel</Text>
                  </Pressable>
                </View>
              ) : promptMode.kind === "reset" ? (
                <View style={styles.topPromptRow}>
                  <Text style={styles.topPromptTitle}>
                    Reset current branch ({currentBranch ?? "HEAD"}) to{" "}
                    {promptMode.targetSha.slice(0, 7)}:
                  </Text>
                  <View style={styles.resetButtonsRow}>
                    {(["soft", "mixed", "hard"] as const).map((mode) => (
                      <Pressable
                        key={mode}
                        style={[
                          styles.resetModeChoiceBtn,
                          mode === "hard" && styles.resetModeChoiceDanger,
                        ]}
                        onPress={() =>
                          void executeGitAction({
                            kind: "reset",
                            target: promptMode.targetSha,
                            mode,
                          })
                        }
                      >
                        <Text style={styles.resetModeChoiceText}>{mode.toUpperCase()}</Text>
                      </Pressable>
                    ))}
                    <Pressable style={styles.promptCancelBtn} onPress={() => setPromptMode(null)}>
                      <Text style={styles.promptCancelText}>Cancel</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <View style={styles.topPromptRow}>
                  <Text style={styles.topPromptTitle}>
                    {promptMode.kind === "new-branch"
                      ? `Create & Checkout Branch from ${promptMode.defaultLabel}:`
                      : promptMode.kind === "new-tag"
                        ? `Create Tag at ${promptMode.targetSha.slice(0, 7)}:`
                        : promptMode.kind === "reword"
                          ? `Reword Commit ${promptMode.targetSha.slice(0, 7)}:`
                          : promptMode.kind === "squash"
                            ? `Squash ${promptMode.targetSha.slice(0, 7)} into Parent:`
                            : promptMode.kind === "new-stash"
                              ? "Stash Local Changes (includes untracked):"
                              : `Create Branch from ${promptMode.stashRef}:`}
                  </Text>
                  <TextInput
                    value={promptInputValue}
                    onChangeText={setPromptInputValue}
                    autoFocus
                    placeholder={
                      promptMode.kind === "new-branch" || promptMode.kind === "stash-branch"
                        ? "feature/my-branch"
                        : promptMode.kind === "new-tag"
                          ? "v1.0.0"
                          : promptMode.kind === "new-stash"
                            ? "WIP: stash description (optional)..."
                            : "New commit message..."
                    }
                    placeholderTextColor="#64748b"
                    style={styles.promptInput}
                  />
                  <Pressable
                    style={styles.promptConfirmBtn}
                    disabled={
                      actionBusy ||
                      (promptMode.kind !== "squash" &&
                        promptMode.kind !== "new-stash" &&
                        !promptInputValue.trim())
                    }
                    onPress={() => {
                      const val = promptInputValue.trim();
                      if (promptMode.kind === "new-branch") {
                        if (!val) return;
                        void executeGitAction({
                          kind: "create-branch",
                          target: val,
                          secondTarget: promptMode.targetSha,
                        });
                      } else if (promptMode.kind === "new-tag") {
                        if (!val) return;
                        void executeGitAction({
                          kind: "create-tag",
                          target: val,
                          secondTarget: promptMode.targetSha,
                        });
                      } else if (promptMode.kind === "reword") {
                        if (!val) return;
                        void executeGitAction({
                          kind: "reword-commit",
                          target: promptMode.targetSha,
                          message: val,
                        });
                      } else if (promptMode.kind === "squash") {
                        void executeGitAction({
                          kind: "squash-commit",
                          target: promptMode.targetSha,
                          message: val || undefined,
                        });
                      } else if (promptMode.kind === "new-stash") {
                        void executeGitAction({
                          kind: "stash-create",
                          target: val || "WIP",
                          message: val || "WIP",
                        });
                      } else if (promptMode.kind === "stash-branch") {
                        if (!val) return;
                        void executeGitAction({
                          kind: "stash-branch",
                          target: val,
                          secondTarget: String(promptMode.stashIndex),
                        });
                      }
                    }}
                  >
                    <Check size={12} color="#0f172a" />
                    <Text style={styles.promptConfirmText}>
                      {promptMode.kind === "new-stash" ? "Stash Now" : "Apply"}
                    </Text>
                  </Pressable>
                  <Pressable style={styles.promptCancelBtn} onPress={() => setPromptMode(null)}>
                    <Text style={styles.promptCancelText}>Cancel</Text>
                  </Pressable>
                </View>
              )}
            </View>
          ) : null}

          {/* Active Operation / Merge Conflict Alert Banner */}
          {conflictState.inProgress !== null || conflictState.conflictFiles.length > 0 ? (
            <View style={styles.conflictBanner} testID="ndl-git-conflict-banner">
              <View style={styles.conflictBannerLeft}>
                <AlertTriangle size={14} color="#f59e0b" />
                <Text style={styles.conflictBannerTitle}>
                  {conflictState.inProgress
                    ? `${conflictState.inProgress.toUpperCase()} IN PROGRESS`
                    : "UNRESOLVED MERGE CONFLICTS"}
                </Text>
                <Text style={styles.conflictBannerSub}>
                  {conflictState.conflictFiles.length > 0
                    ? `${conflictState.conflictFiles.length} conflicted file(s): ${conflictState.conflictFiles.slice(0, 3).join(", ")}${conflictState.conflictFiles.length > 3 ? "..." : ""}`
                    : "All conflicts resolved — ready to continue or abort."}
                </Text>
              </View>
              <View style={styles.conflictBannerActions}>
                {conflictState.conflictFiles.length > 0 ? (
                  <Pressable
                    style={styles.conflictBannerPrimaryBtn}
                    onPress={() => {
                      setConflictInitialFile(conflictState.conflictFiles[0] ?? null);
                      setConflictModalOpen(true);
                    }}
                    testID="ndl-git-resolve-3way-btn"
                  >
                    <Layers size={12} color="#0f172a" />
                    <Text style={styles.conflictBannerPrimaryText}>Resolve in 3-Way Merge...</Text>
                  </Pressable>
                ) : null}
                {conflictState.inProgress ? (
                  <Pressable
                    style={styles.conflictBannerContinueBtn}
                    disabled={actionBusy}
                    onPress={() =>
                      void executeGitAction({
                        kind: "continue-operation",
                        target: "auto",
                      })
                    }
                  >
                    <Play size={11} color="#10b981" />
                    <Text style={styles.conflictBannerContinueText}>Continue</Text>
                  </Pressable>
                ) : null}
                {conflictState.inProgress ? (
                  <Pressable
                    style={styles.conflictBannerAbortBtn}
                    disabled={actionBusy}
                    onPress={() =>
                      void executeGitAction({
                        kind: "abort-operation",
                        target: "auto",
                      })
                    }
                  >
                    <Square size={11} color="#f43f5e" />
                    <Text style={styles.conflictBannerAbortText}>Abort</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ) : null}

          {/* Main 3-Pane NDL-Git Body */}
          <View style={styles.threeColumnBody}>
            {/* LEFT PANE: Hierarchical Branch / Tag / Stash Tree (`ndl-git-ref-1.png`) */}
            <View style={styles.leftColumn}>
              <View style={styles.refFilterBox}>
                <TextInput
                  value={refTreeFilter}
                  onChangeText={setRefTreeFilter}
                  placeholder="Branch or tag"
                  placeholderTextColor="#64748b"
                  style={styles.refFilterInput}
                />
                {refTreeFilter ? (
                  <Pressable
                    onPress={() => setRefTreeFilter("")}
                    hitSlop={6}
                    style={styles.filterIconWrap}
                  >
                    <X size={12} color="#64748b" />
                  </Pressable>
                ) : (
                  <View style={styles.filterIconWrap}>
                    <Search size={13} color="#64748b" />
                  </View>
                )}
              </View>

              <ScrollView style={styles.refTreeScroll} showsVerticalScrollIndicator>
                {/* HEAD (Current Branch) */}
                <Pressable
                  style={[
                    styles.refTreeItem,
                    !selectedRef && !allBranches && styles.refTreeItemSelected,
                  ]}
                  onPress={() => {
                    setSelectedRef(null);
                    setSelectedStashIndex(null);
                    setSelectedCompareRef(null);
                    setAllBranches(false);
                  }}
                >
                  <GitCommitHorizontal size={13} color="#f59e0b" />
                  <Text
                    style={[
                      styles.refTreeItemText,
                      !selectedRef && !allBranches && styles.refTreeItemSelectedText,
                    ]}
                    numberOfLines={1}
                  >
                    HEAD (Current Branch)
                  </Text>
                </Pressable>

                {/* All Branches */}
                <Pressable
                  style={[
                    styles.refTreeItem,
                    !selectedRef && allBranches && styles.refTreeItemSelected,
                  ]}
                  onPress={() => {
                    setSelectedRef(null);
                    setSelectedStashIndex(null);
                    setSelectedCompareRef(null);
                    setAllBranches(true);
                  }}
                >
                  <FolderGit2 size={13} color="#10b981" />
                  <Text
                    style={[
                      styles.refTreeItemText,
                      !selectedRef && allBranches && styles.refTreeItemSelectedText,
                    ]}
                  >
                    All Branches
                  </Text>
                </Pressable>

                {/* Local Branches Section (with Folder Grouping!) */}
                <Pressable
                  style={styles.refGroupHeader}
                  onPress={() => setLocalBranchesOpen((v) => !v)}
                >
                  {localBranchesOpen ? (
                    <ChevronDown size={13} color="#94a3b8" />
                  ) : (
                    <ChevronRight size={13} color="#94a3b8" />
                  )}
                  <Text style={styles.refGroupTitle}>Local</Text>
                  <Pressable
                    style={styles.refGroupAddBtn}
                    onPress={() => {
                      setPromptMode({
                        kind: "new-branch",
                        targetSha: headSha ?? "HEAD",
                        defaultLabel: currentBranch ?? "HEAD",
                      });
                      setPromptInputValue("");
                    }}
                    hitSlop={6}
                  >
                    <Plus size={12} color="#10b981" />
                  </Pressable>
                </Pressable>

                {localBranchesOpen ? (
                  <View>
                    {groupedLocalBranches.rootItems.map(({ shortLabel, node }) =>
                      renderLocalBranchRow(node, shortLabel, false),
                    )}
                    {groupedLocalBranches.folders.map((folder) => {
                      const folderKey = `local-folder:${folder.folderName}`;
                      const isCollapsed = collapsedBranchFolders.has(folderKey);
                      return (
                        <View key={folderKey}>
                          <Pressable
                            style={styles.branchFolderRow}
                            onPress={() => toggleBranchFolder(folderKey)}
                          >
                            {isCollapsed ? (
                              <ChevronRight size={12} color="#94a3b8" />
                            ) : (
                              <ChevronDown size={12} color="#94a3b8" />
                            )}
                            {isCollapsed ? (
                              <Folder size={13} color="#94a3b8" />
                            ) : (
                              <FolderOpen size={13} color="#94a3b8" />
                            )}
                            <Text style={styles.branchFolderText} numberOfLines={1}>
                              {folder.folderName}
                            </Text>
                          </Pressable>
                          {!isCollapsed
                            ? folder.items.map(({ shortLabel, node }) =>
                                renderLocalBranchRow(node, shortLabel, true),
                              )
                            : null}
                        </View>
                      );
                    })}
                  </View>
                ) : null}

                {/* Remote Branches Section (with Folder Grouping!) */}
                <Pressable
                  style={styles.refGroupHeader}
                  onPress={() => setRemoteBranchesOpen((v) => !v)}
                >
                  {remoteBranchesOpen ? (
                    <ChevronDown size={13} color="#94a3b8" />
                  ) : (
                    <ChevronRight size={13} color="#94a3b8" />
                  )}
                  <Text style={styles.refGroupTitle}>Remote</Text>
                </Pressable>

                {remoteBranchesOpen ? (
                  <View>
                    {groupedRemoteBranches.rootItems.map(({ shortLabel, node }) =>
                      renderRemoteBranchRow(node, shortLabel, false),
                    )}
                    {groupedRemoteBranches.folders.map((folder) => {
                      const folderKey = `remote-folder:${folder.folderName}`;
                      const isCollapsed = collapsedBranchFolders.has(folderKey);
                      return (
                        <View key={folderKey}>
                          <Pressable
                            style={styles.branchFolderRow}
                            onPress={() => toggleBranchFolder(folderKey)}
                          >
                            {isCollapsed ? (
                              <ChevronRight size={12} color="#94a3b8" />
                            ) : (
                              <ChevronDown size={12} color="#94a3b8" />
                            )}
                            {isCollapsed ? (
                              <Folder size={13} color="#94a3b8" />
                            ) : (
                              <FolderOpen size={13} color="#94a3b8" />
                            )}
                            <Text style={styles.branchFolderText} numberOfLines={1}>
                              {folder.folderName}
                            </Text>
                          </Pressable>
                          {!isCollapsed
                            ? folder.items.map(({ shortLabel, node }) =>
                                renderRemoteBranchRow(node, shortLabel, true),
                              )
                            : null}
                        </View>
                      );
                    })}
                  </View>
                ) : null}

                {/* Tags Section */}
                <Pressable style={styles.refGroupHeader} onPress={() => setTagsOpen((v) => !v)}>
                  {tagsOpen ? (
                    <ChevronDown size={13} color="#94a3b8" />
                  ) : (
                    <ChevronRight size={13} color="#94a3b8" />
                  )}
                  <Text style={styles.refGroupTitle}>Tags ({filteredTags.length})</Text>
                </Pressable>

                {tagsOpen
                  ? filteredTags.map((tag) => {
                      const isSelected = selectedRef === tag.name;
                      return (
                        <Pressable
                          key={`tag-${tag.name}`}
                          style={[styles.refTreeItem, isSelected && styles.refTreeItemSelected]}
                          onPress={() => {
                            setSelectedStashIndex(null);
                            setSelectedCompareRef(null);
                            setSelectedRef(tag.name);
                            setAllBranches(false);
                          }}
                        >
                          <Tag size={12} color="#f59e0b" />
                          <Text
                            style={[
                              styles.refTreeItemText,
                              isSelected && styles.refTreeItemSelectedText,
                            ]}
                            numberOfLines={1}
                          >
                            {tag.name}
                          </Text>
                        </Pressable>
                      );
                    })
                  : null}

                {/* Stashes / Shelf Section */}
                <Pressable style={styles.refGroupHeader} onPress={() => setStashesOpen((v) => !v)}>
                  {stashesOpen ? (
                    <ChevronDown size={13} color="#94a3b8" />
                  ) : (
                    <ChevronRight size={13} color="#94a3b8" />
                  )}
                  <Text style={styles.refGroupTitle}>Stashes ({filteredStashes.length})</Text>
                  <Pressable
                    style={styles.refGroupAddBtn}
                    onPress={() => {
                      setPromptMode({ kind: "new-stash" });
                      setPromptInputValue("");
                    }}
                    hitSlop={6}
                  >
                    <Plus size={12} color="#f59e0b" />
                  </Pressable>
                </Pressable>

                {stashesOpen
                  ? filteredStashes.map((s) => {
                      const isStashSelected = selectedStashIndex === s.index;
                      return (
                        <Pressable
                          key={`stash-${s.index}`}
                          style={[
                            styles.refTreeItem,
                            isStashSelected && styles.refTreeItemSelected,
                          ]}
                          onPress={() => {
                            setSelectedCompareRef(null);
                            setSelectedStashIndex((prev) => (prev === s.index ? null : s.index));
                          }}
                        >
                          <Archive size={12} color="#f59e0b" />
                          <Text
                            style={[
                              styles.refTreeItemText,
                              isStashSelected && styles.refTreeItemSelectedText,
                            ]}
                            numberOfLines={1}
                          >
                            {s.ref}: {s.message}
                          </Text>
                        </Pressable>
                      );
                    })
                  : null}
              </ScrollView>

              {/* Selected Branch / Tag / Stash Docked Footer Action Bar */}
              {selectedLocalBranchObj ? (
                <View style={styles.leftFooterActionsDock}>
                  <Text style={styles.leftFooterDockTitle} numberOfLines={1}>
                    Branch: {selectedLocalBranchObj.name}
                  </Text>
                  <View style={styles.leftFooterPillsRow}>
                    {!selectedLocalBranchObj.isCurrent ? (
                      <Pressable
                        style={styles.miniActionPill}
                        onPress={() =>
                          void executeGitAction({
                            kind: "checkout-ref",
                            target: selectedLocalBranchObj.name,
                          })
                        }
                      >
                        <Text style={styles.miniActionPillText}>Checkout</Text>
                      </Pressable>
                    ) : null}
                    {!selectedLocalBranchObj.isCurrent ? (
                      <Pressable
                        style={styles.miniActionPill}
                        onPress={() =>
                          void executeGitAction({
                            kind: "merge-ref",
                            target: selectedLocalBranchObj.name,
                          })
                        }
                      >
                        <Text style={styles.miniActionPillText}>Merge</Text>
                      </Pressable>
                    ) : null}
                    {!selectedLocalBranchObj.isCurrent ? (
                      <Pressable
                        style={styles.miniActionPill}
                        onPress={() =>
                          void executeGitAction({
                            kind: "rebase-onto",
                            target: selectedLocalBranchObj.name,
                          })
                        }
                      >
                        <Text style={styles.miniActionPillText}>Rebase</Text>
                      </Pressable>
                    ) : null}
                    {!selectedLocalBranchObj.isCurrent ? (
                      <Pressable
                        style={styles.miniActionPill}
                        onPress={() => {
                          setSelectedStashIndex(null);
                          setSelectedCompareRef(selectedLocalBranchObj.name);
                        }}
                      >
                        <GitCompare size={10} color="#06b6d4" />
                        <Text style={styles.miniActionPillText}>Compare</Text>
                      </Pressable>
                    ) : null}
                    <Pressable
                      style={styles.miniActionPill}
                      onPress={() => {
                        setPromptMode({
                          kind: "new-branch",
                          targetSha: selectedLocalBranchObj.name,
                          defaultLabel: selectedLocalBranchObj.name,
                        });
                        setPromptInputValue("");
                      }}
                    >
                      <Text style={styles.miniActionPillText}>+ Branch</Text>
                    </Pressable>
                    {!selectedLocalBranchObj.isCurrent ? (
                      <Pressable
                        style={[styles.miniActionPill, styles.miniActionPillDanger]}
                        onPress={() =>
                          void executeGitAction({
                            kind: "delete-branch",
                            target: selectedLocalBranchObj.name,
                            force: false,
                          })
                        }
                      >
                        <Trash2 size={10} color="#f43f5e" />
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              ) : selectedRemoteBranchObj ? (
                <View style={styles.leftFooterActionsDock}>
                  <Text style={styles.leftFooterDockTitle} numberOfLines={1}>
                    Remote: {selectedRemoteBranchObj.name}
                  </Text>
                  <View style={styles.leftFooterPillsRow}>
                    <Pressable
                      style={styles.miniActionPill}
                      onPress={() => {
                        const localShort = selectedRemoteBranchObj.name.replace(/^[^/]+\//, "");
                        setPromptMode({
                          kind: "new-branch",
                          targetSha: selectedRemoteBranchObj.name,
                          defaultLabel: selectedRemoteBranchObj.name,
                        });
                        setPromptInputValue(localShort);
                      }}
                    >
                      <Text style={styles.miniActionPillText}>Checkout as Local</Text>
                    </Pressable>
                    <Pressable
                      style={styles.miniActionPill}
                      onPress={() =>
                        void executeGitAction({
                          kind: "merge-ref",
                          target: selectedRemoteBranchObj.name,
                        })
                      }
                    >
                      <Text style={styles.miniActionPillText}>Merge</Text>
                    </Pressable>
                    <Pressable
                      style={styles.miniActionPill}
                      onPress={() => {
                        setSelectedStashIndex(null);
                        setSelectedCompareRef(selectedRemoteBranchObj.name);
                      }}
                    >
                      <GitCompare size={10} color="#06b6d4" />
                      <Text style={styles.miniActionPillText}>Compare</Text>
                    </Pressable>
                  </View>
                </View>
              ) : selectedTagObj ? (
                <View style={styles.leftFooterActionsDock}>
                  <Text style={styles.leftFooterDockTitle} numberOfLines={1}>
                    Tag: {selectedTagObj.name}
                  </Text>
                  <View style={styles.leftFooterPillsRow}>
                    <Pressable
                      style={styles.miniActionPill}
                      onPress={() =>
                        void executeGitAction({
                          kind: "checkout-ref",
                          target: selectedTagObj.name,
                        })
                      }
                    >
                      <Text style={styles.miniActionPillText}>Checkout</Text>
                    </Pressable>
                    <Pressable
                      style={styles.miniActionPill}
                      onPress={() => {
                        setSelectedStashIndex(null);
                        setSelectedCompareRef(selectedTagObj.name);
                      }}
                    >
                      <GitCompare size={10} color="#06b6d4" />
                      <Text style={styles.miniActionPillText}>Compare</Text>
                    </Pressable>
                    <Pressable
                      style={[styles.miniActionPill, styles.miniActionPillDanger]}
                      onPress={() =>
                        void executeGitAction({
                          kind: "delete-tag",
                          target: selectedTagObj.name,
                        })
                      }
                    >
                      <Trash2 size={10} color="#f43f5e" />
                    </Pressable>
                  </View>
                </View>
              ) : null}
            </View>

            {/* CENTER PANE: NDL-Git Inline Filter Bar + Ultra-Clean Single-Line Commit Table (`ndl-git-ref-1.png`) */}
            <View style={styles.centerColumn}>
              {/* NDL-Git Inline Filter Bar */}
              <View style={styles.ndlFilterBar}>
                <View style={styles.ndlSearchBox}>
                  <TextInput
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    placeholder="Text or hash"
                    placeholderTextColor="#64748b"
                    style={styles.ndlSearchInput}
                    testID="ndl-git-search-input"
                  />
                  {searchQuery ? (
                    <Pressable
                      onPress={() => setSearchQuery("")}
                      hitSlop={6}
                      style={styles.filterIconWrap}
                    >
                      <X size={12} color="#64748b" />
                    </Pressable>
                  ) : null}
                  <Text style={styles.searchIconBadge}>.*</Text>
                  <View style={styles.filterIconWrap}>
                    <Search size={12} color="#64748b" />
                  </View>
                </View>

                {/* Branch Filter Pill */}
                <Pressable
                  style={styles.filterDropdownPill}
                  onPress={() => {
                    if (selectedRef) {
                      setSelectedRef(null);
                      setAllBranches(true);
                    } else {
                      setAllBranches((v) => !v);
                    }
                  }}
                >
                  <Text style={styles.filterDropdownLabel}>Branch:</Text>
                  <Text style={styles.filterDropdownValue} numberOfLines={1}>
                    {selectedRef ? selectedRef : allBranches ? "All" : (currentBranch ?? "HEAD")}
                  </Text>
                  <ChevronDown size={11} color="#94a3b8" />
                </Pressable>

                {/* User Filter Pill / Input */}
                {authorFilterOpen || authorFilter ? (
                  <View style={styles.authorInlineBox}>
                    <View style={styles.filterIconWrap}>
                      <User size={11} color="#06b6d4" />
                    </View>
                    <TextInput
                      value={authorFilter}
                      onChangeText={setAuthorFilter}
                      placeholder="User..."
                      placeholderTextColor="#64748b"
                      style={styles.authorInlineInput}
                      autoFocus
                      onBlur={() => {
                        if (!authorFilter.trim()) {
                          setAuthorFilterOpen(false);
                        }
                      }}
                      onKeyPress={(e: any) => {
                        if (e?.nativeEvent?.key === "Escape") {
                          setAuthorFilter("");
                          setAuthorFilterOpen(false);
                        }
                      }}
                      testID="ndl-git-author-input"
                    />
                    <Pressable
                      onPress={() => {
                        setAuthorFilter("");
                        setAuthorFilterOpen(false);
                      }}
                      hitSlop={8}
                      style={styles.authorClearBtn}
                      testID="ndl-git-author-clear-btn"
                    >
                      <X size={12} color="#94a3b8" />
                    </Pressable>
                  </View>
                ) : (
                  <Pressable
                    style={styles.filterDropdownPill}
                    onPress={() => setAuthorFilterOpen(true)}
                  >
                    <Text style={styles.filterDropdownLabel}>User</Text>
                    <ChevronDown size={11} color="#94a3b8" />
                  </Pressable>
                )}

                {/* Date Filter Pill */}
                <Pressable
                  style={styles.filterDropdownPill}
                  onPress={() => {
                    setDateFilterPreset((prev) =>
                      prev === "all"
                        ? "24h"
                        : prev === "24h"
                          ? "7d"
                          : prev === "7d"
                            ? "30d"
                            : "all",
                    );
                  }}
                >
                  <Calendar size={11} color="#94a3b8" />
                  <Text style={styles.filterDropdownLabel}>
                    {dateFilterPreset === "all" ? "Date" : `Date: ${dateFilterPreset}`}
                  </Text>
                  <ChevronDown size={11} color="#94a3b8" />
                </Pressable>

                {/* Paths Filter Pill */}
                {filePathFilter ? (
                  <View style={styles.filterActivePathPill}>
                    <Text style={styles.filterActivePathText} numberOfLines={1}>
                      Path: {filePathFilter.split("/").pop()}
                    </Text>
                    <Pressable onPress={() => setFilePathFilter("")} hitSlop={6}>
                      <X size={11} color="#06b6d4" />
                    </Pressable>
                  </View>
                ) : null}
              </View>

              {/* Single-Line Tabular Commit Rows (`ndl-git-ref-1.png`) */}
              {errorMsg ? (
                <View style={styles.emptyCenterBox}>
                  <Text style={styles.errorText}>{errorMsg}</Text>
                </View>
              ) : visibleCommits.length === 0 ? (
                <View style={styles.emptyCenterBox}>
                  <Text style={styles.emptyText}>
                    {loading
                      ? "Loading commit graph..."
                      : dateFilterPreset !== "all"
                        ? `No commits in the last ${dateFilterPreset}${selectedRef ? ` on ${selectedRef}` : ""}.`
                        : "No commits match current filter."}
                  </Text>
                  {!loading &&
                  (dateFilterPreset !== "all" ||
                    searchQuery ||
                    authorFilter ||
                    filePathFilter ||
                    selectedRef) ? (
                    <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                      {dateFilterPreset !== "all" ? (
                        <Pressable
                          style={styles.resetFiltersBtn}
                          onPress={() => setDateFilterPreset("all")}
                        >
                          <Text style={styles.resetFiltersBtnText}>
                            Clear Date Filter ({dateFilterPreset})
                          </Text>
                        </Pressable>
                      ) : null}
                      <Pressable
                        style={styles.resetFiltersBtn}
                        onPress={() => {
                          setDateFilterPreset("all");
                          setSearchQuery("");
                          setAuthorFilter("");
                          setAuthorFilterOpen(false);
                          setFilePathFilter("");
                          setSelectedRef(null);
                          setAllBranches(true);
                        }}
                      >
                        <Text style={styles.resetFiltersBtnText}>Reset All Filters</Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              ) : (
                <ScrollView style={styles.commitListScroll} showsVerticalScrollIndicator>
                  {graphLayout.rows.map((row) => {
                    const isSelected =
                      selectedStashIndex === null &&
                      selectedCompareRef === null &&
                      row.commit.sha === selectedCommitSha;
                    return (
                      <NdlGitCommitRow
                        key={row.commit.sha}
                        row={row}
                        isSelected={isSelected}
                        surfaceColor={theme.colors.surface0}
                        onSelectCommit={handleSelectCommit}
                      />
                    );
                  })}
                </ScrollView>
              )}
            </View>

            {/* RIGHT PANE: Vertically Split Top = Changed Files Directory Tree, Bottom = Clean Commit Message & Details (`ndl-git-ref-1.png`) */}
            <View style={styles.rightColumn}>
              {/* TOP HALF: Changed Files Directory Tree */}
              <View style={styles.rightTopFilesPane}>
                {/* NDL-Git File Tree Toolbar */}
                <View style={styles.rightFilesToolbar}>
                  <View style={styles.rightFilesToolbarLeft}>
                    {selectedStashIndex !== null ? (
                      <View style={styles.contextModePill}>
                        <Archive size={11} color="#f59e0b" />
                        <Text style={styles.contextModePillText}>
                          stash@{`{${selectedStashIndex}}`} ({activeChangedFiles.length})
                        </Text>
                        <Pressable onPress={() => setSelectedStashIndex(null)} hitSlop={6}>
                          <X size={11} color="#94a3b8" />
                        </Pressable>
                      </View>
                    ) : selectedCompareRef !== null ? (
                      <View style={styles.contextModePill}>
                        <GitCompare size={11} color="#06b6d4" />
                        <Text style={styles.contextModePillText}>
                          {selectedCompareRef} ↔ HEAD ({activeChangedFiles.length})
                        </Text>
                        <Pressable onPress={() => setSelectedCompareRef(null)} hitSlop={6}>
                          <X size={11} color="#94a3b8" />
                        </Pressable>
                      </View>
                    ) : (
                      <Text style={styles.filesCountLabel}>
                        {activeChangedFiles.length}{" "}
                        {activeChangedFiles.length === 1 ? "file" : "files"}
                      </Text>
                    )}
                  </View>

                  <View style={styles.rightFilesToolbarRight}>
                    {/* Open Full-Screen Repository Diff Button (`ndl-git-ref-2.png`) */}
                    <Pressable
                      style={[styles.openRepoDiffBtn, !selectedFilePath && styles.btnDisabled]}
                      disabled={!selectedFilePath}
                      onPress={() => setRepoDiffModalOpen(true)}
                      testID="ndl-git-open-repository-diff-btn"
                    >
                      <Columns2 size={12} color="#10b981" />
                      <Text style={styles.openRepoDiffBtnText}>Diff (⌘D)</Text>
                    </Pressable>

                    {/* Group by Directory Toggle */}
                    <Pressable
                      style={[styles.iconToggleBtn, groupFilesByDir && styles.iconToggleBtnActive]}
                      onPress={() => setGroupFilesByDir((v) => !v)}
                      testID="ndl-git-group-by-dir-btn"
                    >
                      <Folder size={13} color={groupFilesByDir ? "#10b981" : "#94a3b8"} />
                    </Pressable>

                    {/* Expand / Collapse All Directories */}
                    <Pressable
                      style={styles.iconToggleBtn}
                      onPress={() => {
                        if (collapsedFileDirs.size > 0) {
                          setCollapsedFileDirs(new Set());
                        } else {
                          setCollapsedFileDirs(new Set(groupedChangedFiles.map((g) => g.dirPath)));
                        }
                      }}
                    >
                      {collapsedFileDirs.size > 0 ? (
                        <ChevronDown size={13} color="#94a3b8" />
                      ) : (
                        <ChevronUp size={13} color="#94a3b8" />
                      )}
                    </Pressable>

                    {/* Filter History by Selected File */}
                    {selectedFilePath ? (
                      <Pressable
                        style={styles.iconToggleBtn}
                        onPress={() => setFilePathFilter(selectedFilePath)}
                      >
                        <History size={13} color="#06b6d4" />
                      </Pressable>
                    ) : null}
                  </View>
                </View>

                {/* Changed Files Hierarchical Tree Body */}
                <ScrollView style={styles.rightFilesTreeScroll} showsVerticalScrollIndicator>
                  {activeChangedFiles.length === 0 ? (
                    <View style={styles.emptyFilesBox}>
                      <Text style={styles.emptyText}>No changed files</Text>
                    </View>
                  ) : groupFilesByDir ? (
                    groupedChangedFiles.map((group) => {
                      const isCollapsed = collapsedFileDirs.has(group.dirPath);
                      return (
                        <View key={group.dirPath} style={styles.fileDirBlock}>
                          <Pressable
                            style={styles.fileDirHeaderRow}
                            onPress={() => toggleFileDir(group.dirPath)}
                          >
                            {isCollapsed ? (
                              <ChevronRight size={12} color="#94a3b8" />
                            ) : (
                              <ChevronDown size={12} color="#94a3b8" />
                            )}
                            {isCollapsed ? (
                              <Folder size={13} color="#94a3b8" />
                            ) : (
                              <FolderOpen size={13} color="#94a3b8" />
                            )}
                            <Text style={styles.fileDirPathText} numberOfLines={1}>
                              {group.dirPath === "." ? "(root)" : group.dirPath}
                            </Text>
                            <Text style={styles.fileDirCountText}>
                              {group.files.length} {group.files.length === 1 ? "file" : "files"}
                            </Text>
                          </Pressable>

                          {!isCollapsed
                            ? group.files.map((f) => renderChangedFileRow(f, false, true))
                            : null}
                        </View>
                      );
                    })
                  ) : (
                    activeChangedFiles.map((f) => renderChangedFileRow(f, true, false))
                  )}
                </ScrollView>
              </View>

              {/* BOTTOM HALF: Commit Message, Metadata & Operations (`ndl-git-ref-1.png` bottom-right) */}
              <View style={styles.rightBottomDetailsPane}>
                {selectedStashIndex !== null ? (
                  <ScrollView style={styles.commitDetailsScroll} showsVerticalScrollIndicator>
                    <View style={styles.compactOpsStrip}>
                      <Pressable
                        style={styles.compactOpPill}
                        disabled={actionBusy}
                        onPress={() =>
                          void executeGitAction({
                            kind: "stash-apply",
                            target: String(selectedStashIndex),
                          })
                        }
                      >
                        <Play size={11} color="#10b981" />
                        <Text style={styles.compactOpPillText}>Apply</Text>
                      </Pressable>
                      <Pressable
                        style={styles.compactOpPill}
                        disabled={actionBusy}
                        onPress={() => {
                          void executeGitAction({
                            kind: "stash-pop",
                            target: String(selectedStashIndex),
                          });
                          setSelectedStashIndex(null);
                        }}
                      >
                        <ArrowUp size={11} color="#06b6d4" />
                        <Text style={styles.compactOpPillText}>Pop</Text>
                      </Pressable>
                      <Pressable
                        style={styles.compactOpPill}
                        disabled={actionBusy}
                        onPress={() => {
                          void executeGitAction({
                            kind: "stash-drop",
                            target: String(selectedStashIndex),
                          });
                          setSelectedStashIndex(null);
                        }}
                      >
                        <Trash2 size={11} color="#f43f5e" />
                        <Text style={styles.compactOpPillText}>Drop</Text>
                      </Pressable>
                    </View>
                    <Text style={styles.ndlCommitSubjectTitle}>
                      {stashes.find((s) => s.index === selectedStashIndex)?.message ??
                        "Stashed Changes"}
                    </Text>
                  </ScrollView>
                ) : selectedCompareRef !== null ? (
                  <ScrollView style={styles.commitDetailsScroll} showsVerticalScrollIndicator>
                    <Text style={styles.ndlCommitSubjectTitle}>
                      Comparing {selectedCompareRef} ↔ HEAD ({currentBranch ?? "HEAD"})
                    </Text>
                    <Text style={styles.ndlCommitMetaFooter}>
                      Click any file above or press Diff (⌘D) to open the full-screen Side-by-Side
                      Repository Diff.
                    </Text>
                  </ScrollView>
                ) : !selectedCommit ? (
                  <View style={styles.emptyFilesBox}>
                    <Text style={styles.emptyText}>Select a commit to view details</Text>
                  </View>
                ) : (
                  <ScrollView style={styles.commitDetailsScroll} showsVerticalScrollIndicator>
                    {/* Compact Commit Operations Toolbar */}
                    <View style={styles.compactOpsStrip}>
                      <Pressable
                        style={styles.compactOpPill}
                        disabled={actionBusy}
                        onPress={() =>
                          void executeGitAction({
                            kind: "cherry-pick",
                            target: selectedCommit.sha,
                          })
                        }
                        testID="ndl-git-cherry-pick-btn"
                      >
                        <GitPullRequest size={11} color="#10b981" />
                        <Text style={styles.compactOpPillText}>Cherry-Pick</Text>
                      </Pressable>

                      <Pressable
                        style={styles.compactOpPill}
                        disabled={actionBusy}
                        onPress={() =>
                          void executeGitAction({
                            kind: "revert",
                            target: selectedCommit.sha,
                          })
                        }
                        testID="ndl-git-revert-btn"
                      >
                        <Undo2 size={11} color="#f59e0b" />
                        <Text style={styles.compactOpPillText}>Revert</Text>
                      </Pressable>

                      <Pressable
                        style={styles.compactOpPill}
                        disabled={actionBusy}
                        onPress={() => {
                          const fullMsg = selectedCommit.body
                            ? `${selectedCommit.subject}\n\n${selectedCommit.body}`
                            : selectedCommit.subject;
                          setPromptMode({
                            kind: "reword",
                            targetSha: selectedCommit.sha,
                            initialMessage: fullMsg,
                          });
                          setPromptInputValue(fullMsg);
                        }}
                        testID="ndl-git-reword-btn"
                      >
                        <Edit3 size={11} color="#06b6d4" />
                        <Text style={styles.compactOpPillText}>Reword</Text>
                      </Pressable>

                      {selectedCommit.parents && selectedCommit.parents.length > 0 ? (
                        <Pressable
                          style={styles.compactOpPill}
                          disabled={actionBusy}
                          onPress={() => {
                            setPromptMode({
                              kind: "squash",
                              targetSha: selectedCommit.sha,
                              initialMessage: selectedCommit.subject,
                            });
                            setPromptInputValue("");
                          }}
                          testID="ndl-git-squash-btn"
                        >
                          <Scissors size={11} color="#10b981" />
                          <Text style={styles.compactOpPillText}>Squash</Text>
                        </Pressable>
                      ) : null}

                      <Pressable
                        style={styles.compactOpPill}
                        disabled={actionBusy}
                        onPress={() =>
                          void executeGitAction({
                            kind: "drop-commit",
                            target: selectedCommit.sha,
                          })
                        }
                        testID="ndl-git-drop-commit-btn"
                      >
                        <Trash2 size={11} color="#f43f5e" />
                        <Text style={styles.compactOpPillText}>Drop</Text>
                      </Pressable>

                      <Pressable
                        style={styles.compactOpPill}
                        disabled={actionBusy}
                        onPress={() =>
                          setPromptMode((prev) =>
                            prev?.kind === "reset"
                              ? null
                              : { kind: "reset", targetSha: selectedCommit.sha },
                          )
                        }
                        testID="ndl-git-reset-btn"
                      >
                        <RotateCcw size={11} color="#f43f5e" />
                        <Text style={styles.compactOpPillText}>Reset...</Text>
                      </Pressable>

                      <Pressable
                        style={styles.compactOpPill}
                        disabled={actionBusy}
                        onPress={() =>
                          void executeGitAction({
                            kind: "checkout-ref",
                            target: selectedCommit.sha,
                          })
                        }
                      >
                        <GitMerge size={11} color="#06b6d4" />
                        <Text style={styles.compactOpPillText}>Checkout</Text>
                      </Pressable>

                      <Pressable
                        style={styles.compactOpPill}
                        disabled={actionBusy}
                        onPress={() => {
                          setPromptMode({
                            kind: "new-branch",
                            targetSha: selectedCommit.sha,
                            defaultLabel: selectedCommit.shortSha,
                          });
                          setPromptInputValue("");
                        }}
                      >
                        <Plus size={11} color="#10b981" />
                        <Text style={styles.compactOpPillText}>Branch</Text>
                      </Pressable>

                      <Pressable
                        style={styles.compactOpPill}
                        disabled={actionBusy}
                        onPress={() => {
                          setPromptMode({
                            kind: "new-tag",
                            targetSha: selectedCommit.sha,
                          });
                          setPromptInputValue("");
                        }}
                      >
                        <Tag size={11} color="#f59e0b" />
                        <Text style={styles.compactOpPillText}>Tag</Text>
                      </Pressable>

                      {onOpenCommitTab ? (
                        <Pressable
                          style={styles.compactOpPill}
                          onPress={() => {
                            onOpenCommitTab(selectedCommit.sha);
                            onClose();
                          }}
                        >
                          <ExternalLink size={11} color="#06b6d4" />
                        </Pressable>
                      ) : null}
                    </View>

                    {/* NDL-Git Commit Subject & Body (`ndl-git-ref-1.png` bottom-right) */}
                    <Text style={styles.ndlCommitSubjectTitle}>{selectedCommit.subject}</Text>

                    {selectedCommit.body ? (
                      <Text style={styles.ndlCommitBodyText}>{selectedCommit.body}</Text>
                    ) : null}

                    {/* NDL-Git Footer Line: `<sha> <author> <email> on <date> at <time>` */}
                    <View style={styles.ndlCommitFooterBlock}>
                      <View style={styles.ndlCommitFooterLine}>
                        <Pressable
                          onPress={() => void handleCopySha(selectedCommit.sha)}
                          style={styles.ndlInlineShaBtn}
                        >
                          <Text style={styles.ndlInlineShaText}>{selectedCommit.shortSha}</Text>
                          <Copy size={10} color="#64748b" />
                        </Pressable>
                        <Text style={styles.ndlCommitMetaFooter}>
                          {selectedCommit.authorName}{" "}
                          {selectedCommit.authorEmail ? `<${selectedCommit.authorEmail}>` : ""}{" "}
                          {formatNdlFullDate(selectedCommit.authorDate)}
                        </Text>
                      </View>

                      {selectedCommit.refs && selectedCommit.refs.length > 0 ? (
                        <Text style={styles.ndlInBranchesText}>
                          In refs: {selectedCommit.refs.join(", ")}
                        </Text>
                      ) : null}
                    </View>
                  </ScrollView>
                )}
              </View>
            </View>
          </View>
        </View>
      </View>

      {/* DEDICATED FULL-SCREEN NDL-GIT "REPOSITORY DIFF" WINDOW */}
      {repoDiffModalOpen && selectedFilePath ? (
        <View style={styles.repoDiffBackdrop} testID="ndl-git-repository-diff-modal">
          <View style={styles.repoDiffWindow}>
            {/* NDL-Git Repository Diff Top Header Bar */}
            <View style={styles.repoDiffHeaderBar}>
              <View style={styles.repoDiffHeaderLeft}>
                <Text style={styles.repoDiffWindowTitle} numberOfLines={1}>
                  Repository Diff: {selectedFilePath.split("/").pop()}
                </Text>

                {/* Prev / Next Hunk (`↑` `↓`) */}
                <View style={styles.repoDiffNavGroup}>
                  <Pressable
                    style={[styles.repoDiffNavBtn, hunkCount <= 1 && styles.btnDisabled]}
                    disabled={hunkCount <= 1}
                    onPress={() =>
                      setActiveHunkIndex((prev) =>
                        hunkCount > 0 ? (prev - 1 + hunkCount) % hunkCount : 0,
                      )
                    }
                  >
                    <ArrowUp size={13} color={theme.colors.foregroundMuted} />
                  </Pressable>
                  <Pressable
                    style={[styles.repoDiffNavBtn, hunkCount <= 1 && styles.btnDisabled]}
                    disabled={hunkCount <= 1}
                    onPress={() =>
                      setActiveHunkIndex((prev) => (hunkCount > 0 ? (prev + 1) % hunkCount : 0))
                    }
                  >
                    <ArrowDown size={13} color={theme.colors.foregroundMuted} />
                  </Pressable>
                </View>

                {/* Prev / Next Changed File in Commit (`← 4/11 files →`) */}
                <View style={styles.repoDiffFileSwitcher}>
                  <Pressable
                    style={[styles.repoDiffNavBtn, selectedFileIndex <= 0 && styles.btnDisabled]}
                    disabled={selectedFileIndex <= 0}
                    onPress={() => {
                      if (selectedFileIndex > 0) {
                        setSelectedFilePath(activeChangedFiles[selectedFileIndex - 1].path);
                      }
                    }}
                    testID="repo-diff-prev-file-btn"
                  >
                    <ArrowLeft size={13} color={theme.colors.foregroundMuted} />
                  </Pressable>

                  <Text style={styles.repoDiffFileCounterText} numberOfLines={1}>
                    {selectedFileIndex >= 0
                      ? `${selectedFileIndex + 1} / ${activeChangedFiles.length}`
                      : `1 / ${activeChangedFiles.length}`}{" "}
                    — {selectedFilePath}
                  </Text>

                  <Pressable
                    style={[
                      styles.repoDiffNavBtn,
                      (selectedFileIndex === -1 ||
                        selectedFileIndex >= activeChangedFiles.length - 1) &&
                        styles.btnDisabled,
                    ]}
                    disabled={
                      selectedFileIndex === -1 || selectedFileIndex >= activeChangedFiles.length - 1
                    }
                    onPress={() => {
                      if (
                        selectedFileIndex >= 0 &&
                        selectedFileIndex < activeChangedFiles.length - 1
                      ) {
                        setSelectedFilePath(activeChangedFiles[selectedFileIndex + 1].path);
                      }
                    }}
                    testID="repo-diff-next-file-btn"
                  >
                    <ArrowRight size={13} color={theme.colors.foregroundMuted} />
                  </Pressable>
                </View>
              </View>

              <View style={styles.repoDiffHeaderRight}>
                <Pressable
                  style={styles.closeBtn}
                  onPress={() => setRepoDiffModalOpen(false)}
                  testID="repo-diff-close-btn"
                >
                  <X size={16} color={theme.colors.foregroundMuted} />
                </Pressable>
              </View>
            </View>

            {/* Repository Diff Body (`SplitDiffViewer` Full Height) */}
            <View style={styles.repoDiffBody}>
              {loadingFileDiff ? (
                <View style={styles.emptyCenterBox}>
                  <Text style={styles.emptyText}>Loading repository diff...</Text>
                </View>
              ) : (
                <SplitDiffViewer
                  file={selectedFileDiff}
                  mode={diffViewMode}
                  onModeChange={setDiffViewMode}
                  enableHunkActions={true}
                  hunkActionBusy={actionBusy}
                  leftRevisionLabel={leftLabel}
                  rightRevisionLabel={rightLabel}
                  fullHeight={true}
                  activeHunkIndex={activeHunkIndex}
                  onRollbackHunk={(_file, _hunk, patch) =>
                    void executeGitAction({
                      kind: "apply-hunk-patch",
                      target: selectedFilePath,
                      patch,
                      patchMode: "rollback",
                    })
                  }
                  onStageHunk={(_file, _hunk, patch) =>
                    void executeGitAction({
                      kind: "apply-hunk-patch",
                      target: selectedFilePath,
                      patch,
                      patchMode: "stage",
                    })
                  }
                />
              )}
            </View>
          </View>
        </View>
      ) : null}

      {/* 3-Way Merge Conflict Resolver Modal */}
      {conflictModalOpen ? (
        <MergeConflictResolverModal
          visible={conflictModalOpen}
          onClose={() => setConflictModalOpen(false)}
          serverId={serverId}
          cwd={cwd}
          conflictFiles={conflictState.conflictFiles}
          inProgressOperation={conflictState.inProgress}
          initialFilePath={conflictInitialFile}
          onResolved={() => void fetchGraphData()}
        />
      ) : null}
    </>
  );

  if (isWeb && typeof document !== "undefined" && document.body) {
    return createPortal(modalContent, document.body);
  }

  return <Portal>{modalContent}</Portal>;
}

export type PyCharmGitModalProps = NdlGitModalProps;
export const PyCharmGitModal = NdlGitModal;
