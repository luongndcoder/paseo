import { useCallback, useState, type ReactNode } from "react";
import { useGlobalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { ImportSessionSheet } from "@/components/import-session-sheet";
import { useHostChooser } from "@/hosts/host-chooser";
import { useHostRuntimeClient } from "@/runtime/host-runtime";
import { navigateToAgent } from "@/utils/navigate-to-agent";
import { useOpenProject } from "@/hooks/use-open-project";
import {
  useActiveWorkspaceSelection,
  useLastWorkspaceSelection,
} from "@/stores/navigation-active-workspace-store";
import { useWorkspace } from "@/stores/session-store-hooks";

interface UseImportSessionOptions {
  serverId?: string;
  cwd?: string;
  workspaceId?: string;
  /** Each import gets a fresh workspace instead of joining the one open at its directory. */
  newWorkspace?: boolean;
}

interface UseImportSessionResult {
  open: () => void;
  sheet: ReactNode;
}

interface ImportedAgentTarget {
  id: string;
  cwd: string;
}

/**
 * Sends the user to an agent that belongs to a workspace other than the one they
 * are looking at. The imported session's own directory decides the destination,
 * so the project has to exist before the route can resolve.
 */
export function useNavigateToImportedAgent(
  serverId: string | null | undefined,
): (agent: ImportedAgentTarget) => Promise<void> {
  const normalizedServerId = serverId?.trim() || null;
  const openProject = useOpenProject(normalizedServerId);

  return useCallback(
    async (agent: ImportedAgentTarget) => {
      if (!normalizedServerId) return;
      const project = await openProject(agent.cwd);
      if (project.ok) {
        navigateToAgent({ serverId: normalizedServerId, agentId: agent.id });
      }
    },
    [normalizedServerId, openProject],
  );
}

// oxlint-disable-next-line complexity -- resolves route, host, and workspace fallbacks in one hook
export function useImportSession({
  serverId,
  cwd,
  workspaceId,
  newWorkspace,
}: UseImportSessionOptions = {}): UseImportSessionResult {
  const { t } = useTranslation();
  const chooseHost = useHostChooser();
  const activeSelection = useActiveWorkspaceSelection();
  const lastSelection = useLastWorkspaceSelection();
  const globalParams = useGlobalSearchParams<{
    serverId?: string;
    sourceDirectory?: string;
  }>();

  const fallbackSelection = activeSelection ?? lastSelection;
  const routeServerId =
    typeof globalParams.serverId === "string" ? globalParams.serverId.trim() : "";
  const routeSourceDirectory =
    typeof globalParams.sourceDirectory === "string" ? globalParams.sourceDirectory.trim() : "";

  const effectiveServerId =
    serverId?.trim() || routeServerId || fallbackSelection?.serverId || undefined;
  const fallbackWorkspace = useWorkspace(
    effectiveServerId ?? null,
    workspaceId ?? fallbackSelection?.workspaceId ?? null,
  );
  const effectiveCwd =
    cwd?.trim() ||
    routeSourceDirectory ||
    fallbackWorkspace?.workspaceDirectory ||
    fallbackWorkspace?.projectRootPath ||
    undefined;
  const effectiveWorkspaceId =
    workspaceId?.trim() || fallbackWorkspace?.id || fallbackSelection?.workspaceId || undefined;

  const [importServerId, setImportServerId] = useState<string | null>(null);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const client = useHostRuntimeClient(importServerId ?? "");
  const navigateToImportedAgent = useNavigateToImportedAgent(importServerId);

  const openForHost = useCallback((chosenServerId: string) => {
    setImportServerId(chosenServerId);
    setIsSheetOpen(true);
  }, []);

  const open = useCallback(() => {
    if (effectiveServerId) {
      openForHost(effectiveServerId);
      return;
    }
    chooseHost({
      title: t("importSession.chooseHostTitle"),
      onChooseHost: openForHost,
    });
  }, [chooseHost, effectiveServerId, openForHost, t]);

  const close = useCallback(() => setIsSheetOpen(false), []);

  return {
    open,
    sheet: (
      <ImportSessionSheet
        visible={isSheetOpen}
        client={client}
        serverId={importServerId}
        cwd={effectiveCwd}
        workspaceId={effectiveWorkspaceId}
        newWorkspace={newWorkspace}
        onClose={close}
        onImported={navigateToImportedAgent}
      />
    ),
  };
}
