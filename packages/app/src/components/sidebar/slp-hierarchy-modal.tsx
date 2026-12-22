import AlertCircle from "lucide-react-native/icons/circle-alert";
import CheckCircle2 from "lucide-react-native/icons/circle-check";
import Clock from "lucide-react-native/icons/clock";
import GitFork from "lucide-react-native/icons/git-fork";
import X from "lucide-react-native/icons/x";
import { memo, useCallback, useMemo } from "react";
import { FlatList, Modal, Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { PressHighlight } from "@/components/ui/press-highlight";
import { StatusRing } from "@/components/status-ring";
import type { SidebarWorkspaceEntry } from "@/hooks/use-sidebar-workspaces-list";
import { useProvidersSnapshot } from "@/hooks/use-providers-snapshot";
import { navigateToWorkspace } from "@/stores/navigation-active-workspace-store";
import { useWorkspaceLayoutStore } from "@/stores/workspace-layout-store";
import type { SubagentRow } from "@/subagents/select";
import { buildSubagentRowPresentationData } from "@/subagents/track-presentation";
import type { SidebarStateBucket } from "@/utils/sidebar-agent-state";
import {
  buildSubagentForest,
  deriveSubagentRole,
  formatShortModelName,
  getProviderAccentTone,
  getSlpRolePresentation,
  resolveCodingAgentInfo,
  resolveRowBranch,
  useWorkspaceBranchMap,
  type CodingAgentInfo,
  type ProviderAccentTone,
  type SubagentTreeNode,
  type WorkspaceAgentSidebarSummary,
  type WorkspaceRootAgentSummary,
} from "./sidebar-workspace-agent-tree";

function StatusDot({ bucket }: { bucket: SidebarStateBucket }) {
  if (bucket === "running") {
    return (
      <View style={styles.spinnerWrap}>
        <StatusRing />
      </View>
    );
  }
  if (bucket === "needs_input") return <AlertCircle size={13} color="#f59e0b" />;
  if (bucket === "failed") return <AlertCircle size={13} color="#f43f5e" />;
  if (bucket === "waiting") return <Clock size={13} color="#38bdf8" />;
  if (bucket === "attention") return <AlertCircle size={13} color="#f59e0b" />;
  return <CheckCircle2 size={13} color="#64748b" />;
}

function statusTextFor(
  bucket: SidebarStateBucket | null | undefined,
  row: SubagentRow | null,
): string | null {
  switch (bucket) {
    case "running":
      return "Running";
    case "needs_input":
      return "Needs input";
    case "failed":
      return "Failed";
    case "waiting": {
      const waitingOn = row?.kind === "paseo" ? row.waitingOn : undefined;
      return waitingOn && waitingOn > 0 ? `Waiting on ${waitingOn}` : "Waiting";
    }
    case "attention":
      return "Review";
    default:
      return null;
  }
}

function formatRelativeActivity(date: Date | undefined): string | null {
  if (!date) return null;
  const elapsedMs = Date.now() - date.getTime();
  if (!Number.isFinite(elapsedMs)) return null;
  if (elapsedMs < 60_000) return "just now";
  const minutes = Math.floor(elapsedMs / 60_000);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

const SlpMetaChips = memo(function SlpMetaChips({
  model,
  codingAgent,
  branch,
  lastActivityAt,
  childCount = 0,
}: {
  model: string | null;
  codingAgent: CodingAgentInfo | null;
  branch: string | null;
  lastActivityAt?: Date;
  childCount?: number;
}) {
  const activityLabel = formatRelativeActivity(lastActivityAt);
  if (!model && !codingAgent && !branch && !activityLabel && childCount === 0) return null;
  const codingAgentColor = codingAgent ? getProviderAccentTone(codingAgent.id).text : "#94a3b8";
  return (
    <View style={styles.metaRow}>
      {codingAgent ? (
        <View style={styles.metaChip}>
          {codingAgent.Icon ? <codingAgent.Icon size={11} color={codingAgentColor} /> : null}
          <Text style={[styles.metaText, { color: codingAgentColor }]} numberOfLines={1}>
            {codingAgent.label}
          </Text>
        </View>
      ) : null}
      {model ? (
        <View style={styles.metaChip}>
          <Text style={styles.metaText} numberOfLines={1}>
            {model}
          </Text>
        </View>
      ) : null}
      {branch ? (
        <View style={styles.metaChip}>
          <GitFork size={11} color="#64748b" />
          <Text style={styles.metaText} numberOfLines={1}>
            {branch}
          </Text>
        </View>
      ) : null}
      {activityLabel ? (
        <View style={styles.metaChip}>
          <Clock size={10} color="#64748b" />
          <Text style={styles.metaText} numberOfLines={1}>
            {activityLabel}
          </Text>
        </View>
      ) : null}
      {childCount > 0 ? (
        <View style={styles.metaChip}>
          <Text style={styles.metaText} numberOfLines={1}>
            {childCount} {childCount === 1 ? "peer" : "peers"}
          </Text>
        </View>
      ) : null}
    </View>
  );
});

const SlpSupervisorCard = memo(function SlpSupervisorCard({
  supervisor,
  workspace,
  codingAgent,
  onPress,
}: {
  supervisor: WorkspaceRootAgentSummary;
  workspace: SidebarWorkspaceEntry;
  codingAgent: CodingAgentInfo | null;
  onPress: () => void;
}) {
  const canOpen = !supervisor.isDraftOrDefault;
  return (
    <PressHighlight
      accessibilityRole={canOpen ? "button" : undefined}
      accessibilityLabel={`Orchestrator: ${supervisor.title?.trim() || workspace.name}`}
      onPress={canOpen ? onPress : undefined}
      style={[styles.card, styles.supervisorCard, { borderLeftColor: "#a78bfa" }]}
      testID="slp-supervisor-card"
    >
      <View style={styles.cardMainRow}>
        <StatusDot bucket={supervisor.statusBucket ?? "done"} />
        <View style={[styles.seatPill, styles.supervisorPill]}>
          <Text style={[styles.seatText, { color: "#a78bfa" }]}>Orchestrator</Text>
        </View>
        <Text style={styles.cardTitle} numberOfLines={2}>
          {supervisor.title?.trim() || workspace.name}
        </Text>
        {statusTextFor(supervisor.statusBucket, null) ? (
          <Text style={styles.cardStatusText}>{statusTextFor(supervisor.statusBucket, null)}</Text>
        ) : null}
      </View>
      <SlpMetaChips
        model={supervisor.modelShort}
        codingAgent={codingAgent}
        branch={workspace.currentBranch ?? null}
      />
    </PressHighlight>
  );
});

const SlpNodeCard = memo(function SlpNodeCard({
  node,
  depth,
  workspace,
  branchByWorkspace,
  resolveCodingAgent,
  onOpen,
}: {
  node: SubagentTreeNode;
  depth: number;
  workspace: SidebarWorkspaceEntry;
  branchByWorkspace: ReadonlyMap<string, string>;
  resolveCodingAgent: (provider: string) => CodingAgentInfo | null;
  onOpen: (row: SubagentRow) => void;
}) {
  const { row } = node;
  const role = useMemo(() => deriveSubagentRole(row), [row]);
  const seat = useMemo(() => (role ? getSlpRolePresentation(role) : null), [role]);
  const tone: ProviderAccentTone = seat?.tone ?? getProviderAccentTone(row.provider);
  const presentation = useMemo(() => buildSubagentRowPresentationData(row), [row]);
  const model = useMemo(
    () => (row.kind === "paseo" ? formatShortModelName(row.model) : null),
    [row],
  );
  const codingAgent = useMemo(
    () => (row.kind === "paseo" ? resolveCodingAgent(row.provider) : null),
    [resolveCodingAgent, row],
  );
  const branch = resolveRowBranch(row, workspace, branchByWorkspace);
  // Provider-owned subagents have no SLP seat; their pill names the subagent TYPE
  // ("m-doc-writer", "web-fetch"…), which is what actually tells them apart. The parent's
  // provider id reads as noise.
  const pillLabel =
    seat?.label ?? (row.kind === "provider" ? row.title?.trim() || "Task" : row.provider);
  const title =
    row.kind === "paseo"
      ? row.title?.trim() || "Subagent"
      : row.description?.trim() || row.title?.trim() || "Subagent task";
  const statusText = statusTextFor(presentation.statusBucket, row);
  const handlePress = useCallback(() => onOpen(row), [onOpen, row]);

  return (
    <PressHighlight
      accessibilityRole="button"
      accessibilityLabel={`${pillLabel}: ${title}`}
      onPress={handlePress}
      style={[
        styles.card,
        { marginLeft: depth * 18, borderLeftColor: tone.border, backgroundColor: tone.bg },
      ]}
      testID={`slp-node-${row.kind}-${row.id}`}
    >
      <View style={styles.cardMainRow}>
        <StatusDot bucket={presentation.statusBucket ?? "done"} />
        <View style={[styles.seatPill, { borderColor: tone.border }]}>
          {seat ? <seat.Icon size={11} color={tone.text} /> : null}
          <Text style={[styles.seatText, { color: tone.text }]} numberOfLines={1}>
            {pillLabel}
          </Text>
        </View>
        <Text style={styles.cardTitle} numberOfLines={2}>
          {title}
        </Text>
        {statusText ? <Text style={styles.cardStatusText}>{statusText}</Text> : null}
      </View>
      <SlpMetaChips
        model={model}
        codingAgent={codingAgent}
        branch={branch}
        lastActivityAt={row.kind === "paseo" ? row.lastActivityAt : undefined}
        childCount={node.children.length}
      />
    </PressHighlight>
  );
});

/** A level caption between sections, e.g. "LEADS · 6" or "SESSION TASKS · 24". */
function LevelHeader({ label, count }: { label: string; count: number }) {
  return (
    <View style={styles.levelHeader}>
      <Text style={styles.levelHeaderText}>
        {label}
        {count > 0 ? ` · ${count}` : ""}
      </Text>
      <View style={styles.levelHeaderRule} />
    </View>
  );
}

type SlpFlatRow =
  | { kind: "supervisor"; key: string }
  | { kind: "header"; key: string; label: string; count: number }
  | { kind: "node"; key: string; node: SubagentTreeNode; depth: number };

type OpenTarget =
  | { kind: "agent"; agentId: string }
  | { kind: "provider_subagent"; parentAgentId: string; subagentId: string };

function flattenTree(
  nodes: readonly SubagentTreeNode[],
  depth: number,
  rows: SlpFlatRow[],
  seen: Set<string>,
): void {
  for (const node of nodes) {
    const key = `${node.row.kind}:${node.row.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({ kind: "node", key, node, depth });
    flattenTree(node.children, depth + 1, rows, seen);
  }
}

function countSubtree(node: SubagentTreeNode): number {
  return 1 + node.children.reduce((sum, child) => sum + countSubtree(child), 0);
}

/**
 * Full-screen SLP hierarchy view for a workspace: the supervisor card on top, then the leads
 * with their builders and checkers nested beneath each of them, then the supervisor's own
 * session tasks (provider subagents) as the peer crowd. Every card shows the model it runs,
 * the coding agent its provider fronts, its checkout branch and recent activity. Cards open the
 * agent's session directly.
 */
export function SlpHierarchyModal({
  workspace,
  summary,
  visible,
  onClose,
}: {
  workspace: SidebarWorkspaceEntry;
  summary: WorkspaceAgentSidebarSummary;
  visible: boolean;
  onClose: () => void;
}) {
  const { entries: providerEntries } = useProvidersSnapshot(workspace.serverId);
  const resolveCodingAgent = useCallback(
    (provider: string) => resolveCodingAgentInfo(provider, providerEntries),
    [providerEntries],
  );
  const branchByWorkspace = useWorkspaceBranchMap(workspace.serverId);
  const forest = useMemo(() => buildSubagentForest(summary.subagents), [summary.subagents]);
  const supervisor = summary.primaryAgent;
  const supervisorCodingAgent = supervisor ? resolveCodingAgent(supervisor.provider) : null;

  // Roots split by row kind: managed agents are the leads' level; provider-owned subagents
  // are the supervisor's own session tasks and read as the peer crowd below them.
  const { leadRoots, peerRoots } = useMemo(() => {
    const leads: SubagentTreeNode[] = [];
    const peers: SubagentTreeNode[] = [];
    for (const node of forest) {
      (node.row.kind === "paseo" ? leads : peers).push(node);
    }
    return { leadRoots: leads, peerRoots: peers };
  }, [forest]);
  const peerCount = useMemo(
    () => peerRoots.reduce((sum, node) => sum + countSubtree(node), 0),
    [peerRoots],
  );
  const counts = useMemo(() => {
    const next = { running: 0, waiting: 0, needsInput: 0, failed: 0, done: 0 };
    for (const row of summary.subagents) {
      const bucket = buildSubagentRowPresentationData(row).statusBucket;
      if (bucket === "running") next.running += 1;
      else if (bucket === "waiting") next.waiting += 1;
      else if (bucket === "needs_input") next.needsInput += 1;
      else if (bucket === "failed") next.failed += 1;
      else next.done += 1;
    }
    return next;
  }, [summary.subagents]);

  const flatRows = useMemo(() => {
    const rows: SlpFlatRow[] = [];
    if (supervisor) {
      rows.push({
        kind: "header",
        key: "header-orchestrator",
        label: "ORCHESTRATOR",
        count: 1,
      });
      rows.push({ kind: "supervisor", key: "supervisor" });
    }
    if (leadRoots.length > 0) {
      rows.push({
        kind: "header",
        key: "header-leads",
        label: "LEADS",
        count: leadRoots.length,
      });
      flattenTree(leadRoots, 0, rows, new Set());
    }
    if (peerRoots.length > 0) {
      rows.push({
        kind: "header",
        key: "header-peers",
        label: "SESSION TASKS",
        count: peerCount,
      });
      flattenTree(peerRoots, 0, rows, new Set());
    }
    return rows;
  }, [leadRoots, peerCount, peerRoots, supervisor]);

  const countsText = useMemo(() => {
    const parts: string[] = [];
    if (counts.running > 0) parts.push(`${counts.running} running`);
    if (counts.waiting > 0) parts.push(`${counts.waiting} waiting`);
    if (counts.needsInput > 0) parts.push(`${counts.needsInput} input`);
    if (counts.failed > 0) parts.push(`${counts.failed} failed`);
    if (parts.length === 0 && counts.done > 0) parts.push(`${counts.done} done`);
    return parts.join(" · ");
  }, [counts]);

  const openTarget = useCallback(
    (target: OpenTarget) => {
      const resolvedWorkspaceKey =
        workspace.workspaceKey || `${workspace.serverId}:${workspace.workspaceId}`;
      useWorkspaceLayoutStore.getState().openTab({
        workspaceKey: resolvedWorkspaceKey,
        target,
        intent: "reveal",
        pin: true,
      });
      navigateToWorkspace({
        serverId: workspace.serverId,
        workspaceId: workspace.workspaceId,
        target,
        pin: true,
      });
      onClose();
    },
    [onClose, workspace.serverId, workspace.workspaceId, workspace.workspaceKey],
  );

  const handleOpenRow = useCallback(
    (row: SubagentRow) => {
      if (row.kind === "paseo") {
        openTarget({ kind: "agent", agentId: row.id });
        return;
      }
      openTarget({
        kind: "provider_subagent",
        parentAgentId: row.parentAgentId,
        subagentId: row.id,
      });
    },
    [openTarget],
  );

  const handleOpenSupervisor = useCallback(() => {
    if (!supervisor || supervisor.isDraftOrDefault) return;
    openTarget({ kind: "agent", agentId: supervisor.id });
  }, [openTarget, supervisor]);

  const keyExtractor = useCallback((item: SlpFlatRow) => item.key, []);
  const emptyComponent = useMemo(
    () => <Text style={styles.emptyText}>No agents in this workspace yet.</Text>,
    [],
  );

  const renderItem = useCallback(
    ({ item }: { item: SlpFlatRow }) => {
      if (item.kind === "supervisor") {
        return supervisor ? (
          <SlpSupervisorCard
            supervisor={supervisor}
            workspace={workspace}
            codingAgent={supervisorCodingAgent}
            onPress={handleOpenSupervisor}
          />
        ) : null;
      }
      if (item.kind === "header") {
        return <LevelHeader label={item.label} count={item.count} />;
      }
      return (
        <SlpNodeCard
          node={item.node}
          depth={item.depth}
          workspace={workspace}
          branchByWorkspace={branchByWorkspace}
          resolveCodingAgent={resolveCodingAgent}
          onOpen={handleOpenRow}
        />
      );
    },
    [
      branchByWorkspace,
      handleOpenRow,
      handleOpenSupervisor,
      resolveCodingAgent,
      supervisor,
      supervisorCodingAgent,
      workspace,
    ],
  );

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              SLP hierarchy
            </Text>
            {countsText ? (
              <Text style={styles.headerCounts} numberOfLines={1}>
                {countsText}
              </Text>
            ) : null}
          </View>
          <PressHighlight onPress={onClose} hitSlop={8} style={styles.closeButton}>
            <X size={18} color="#94a3b8" />
          </PressHighlight>
        </View>
        <FlatList
          data={flatRows}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator
          ListEmptyComponent={emptyComponent}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create((theme) => ({
  overlay: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  headerLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "baseline",
    gap: 10,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: theme.colors.foreground,
  },
  headerCounts: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: theme.fontFamily.mono,
    color: theme.colors.foregroundMuted,
  },
  closeButton: {
    padding: 6,
    borderRadius: 6,
  },
  content: {
    padding: 16,
    gap: 8,
  },
  card: {
    backgroundColor: theme.colors.surface0,
    borderLeftWidth: 3,
    borderRadius: 8,
    padding: 10,
    gap: 6,
  },
  supervisorCard: {
    backgroundColor: theme.colors.surface1,
  },
  cardMainRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  seatPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    borderWidth: 1,
    flexShrink: 0,
  },
  supervisorPill: {
    backgroundColor: "rgba(167, 139, 250, 0.14)",
    borderColor: "rgba(167, 139, 250, 0.45)",
  },
  seatText: {
    fontSize: 11,
    fontWeight: "600",
    fontFamily: theme.fontFamily.ui,
  },
  cardTitle: {
    flex: 1,
    minWidth: 40,
    fontSize: 13,
    lineHeight: 17,
    color: theme.colors.foreground,
    fontFamily: theme.fontFamily.ui,
  },
  cardStatusText: {
    fontSize: 10,
    lineHeight: 13,
    fontFamily: theme.fontFamily.ui,
    fontWeight: "600",
    color: theme.colors.foregroundMuted,
    flexShrink: 0,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingLeft: 21,
    flexWrap: "wrap",
  },
  metaChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  metaText: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: theme.fontFamily.mono,
    color: theme.colors.foregroundMuted,
  },
  levelHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 6,
  },
  levelHeaderText: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.2,
    fontFamily: theme.fontFamily.ui,
    color: theme.colors.foregroundMuted,
  },
  levelHeaderRule: {
    flex: 1,
    height: 1,
    backgroundColor: theme.colors.border,
  },
  spinnerWrap: {
    width: 13,
    height: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: {
    fontSize: 13,
    color: theme.colors.foregroundMuted,
    textAlign: "center",
    paddingVertical: 24,
  },
}));
