import {
  createContext,
  Fragment,
  memo,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import TriangleAlert from "lucide-react-native/icons/triangle-alert";
import {
  Text,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type PressableStateCallbackType,
} from "react-native";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import { SidebarRowLabel } from "@/components/sidebar/sidebar-header-row";
import { PressHighlight } from "@/components/ui/press-highlight";
import {
  SkeletonPulse,
  type SkeletonPulseHandle,
  useSkeletonPulse,
} from "@/components/ui/skeleton";
import { density } from "@/styles/density";
import type { Theme } from "@/styles/theme";
import { useRetainedPanelActive } from "@/components/retained-panel";
import { useAppVisible } from "@/hooks/use-app-visible";
import { useAppSettings } from "@/hooks/use-settings";
import { builtinSidebarNavIcon, builtinSidebarNavLabelKey } from "@/sidebar-nav";
import { pluginScreensHostKey, rememberPluginContributionHost } from "@/plugins/contribution-host";
import { useInstalledPlugin, usePluginInstallations } from "@/plugins/registry";
import { buildPluginSurfaceRoute } from "@/plugins/routes";
import { useFetchQuery } from "@/data/query";
import { useUsageDisplay } from "./display";
import { formatPct } from "./format";
import { useSidebarUsageHost } from "./hosts";
import { useUsageInSidebar } from "./in-sidebar";
import { useUsageHostReports } from "./queries";
import { UsageSourceIcon } from "./source-icon";
import { UsageMeter } from "./meter";
import {
  choosePinnedUsageLayout,
  METER_GAP,
  MIN_METER_WIDTH,
  resolvePinnedUsage,
  pinnedUsageMeasureKey,
  resolveUsageSidebarItem,
  type PinnedUsageLayout,
  type PinnedUsageSource,
  type PinnedUsageValue,
  type UsageSidebarItemState,
} from "./pinned";
import type { UsageTone } from "./types";
import { useUsageSummaryLines, type UsageSummaryLines } from "./summary-lines";
import { UsageModal } from "./usage-modal";

const CLAUDE_ICON_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M4.709 15.955l4.72-2.647.08-.23-.08-.128H9.2l-.79-.048-2.698-.073-2.339-.097-2.266-.122-.571-.121L0 11.784l.055-.352.48-.321.686.06 1.52.103 2.278.158 1.652.097 2.449.255h.389l.055-.157-.134-.098-.103-.097-2.358-1.596-2.552-1.688-1.336-.972-.724-.491-.364-.462-.158-1.008.656-.722.881.06.225.061.893.686 1.908 1.476 2.491 1.833.365.304.145-.103.019-.073-.164-.274-1.355-2.446-1.446-2.49-.644-1.032-.17-.619a2.97 2.97 0 01-.104-.729L6.283.134 6.696 0l.996.134.42.364.62 1.414 1.002 2.229 1.555 3.03.456.898.243.832.091.255h.158V9.01l.128-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.584.28.48.685-.067.444-.286 1.851-.559 2.903-.364 1.942h.212l.243-.242.985-1.306 1.652-2.064.73-.82.85-.904.547-.431h1.033l.76 1.129-.34 1.166-1.064 1.347-.881 1.142-1.264 1.7-.79 1.36.073.11.188-.02 2.856-.606 1.543-.28 1.841-.315.833.388.091.395-.328.807-1.969.486-2.309.462-3.439.813-.042.03.049.061 1.549.146.662.036h1.622l3.02.225.79.522.474.638-.079.485-1.215.62-1.64-.389-3.829-.91-1.312-.329h-.182v.11l1.093 1.068 2.006 1.81 2.509 2.33.127.578-.322.455-.34-.049-2.205-1.657-.851-.747-1.926-1.62h-.128v.17l.444.649 2.345 3.521.122 1.08-.17.353-.608.213-.668-.122-1.374-1.925-1.415-2.167-1.143-1.943-.14.08-.674 7.254-.316.37-.729.28-.607-.461-.322-.747.322-1.476.389-1.924.315-1.53.286-1.9.17-.632-.012-.042-.14.018-1.434 1.967-2.18 2.945-1.726 1.845-.414.164-.717-.37.067-.662.401-.589 2.388-3.036 1.44-1.882.93-1.086-.006-.158h-.055L4.132 18.56l-1.13.146-.487-.456.061-.746.231-.243 1.908-1.312-.006.006z"/></svg>';

const CODEX_ICON_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd"><path d="M21.55 10.004a5.416 5.416 0 00-.478-4.501c-1.217-2.09-3.662-3.166-6.05-2.66A5.59 5.59 0 0010.831 1C8.39.995 6.224 2.546 5.473 4.838A5.553 5.553 0 001.76 7.496a5.487 5.487 0 00.691 6.5 5.416 5.416 0 00.477 4.502c1.217 2.09 3.662 3.165 6.05 2.66A5.586 5.586 0 0013.168 23c2.443.006 4.61-1.546 5.361-3.84a5.553 5.553 0 003.715-2.66 5.488 5.488 0 00-.693-6.497v.001zm-8.381 11.558a4.199 4.199 0 01-2.675-.954c.034-.018.093-.05.132-.074l4.44-2.53a.71.71 0 00.364-.623v-6.176l1.877 1.069c.02.01.033.029.036.05v5.115c-.003 2.274-1.87 4.118-4.174 4.123zM4.192 17.78a4.059 4.059 0 01-.498-2.763c.032.02.09.055.131.078l4.44 2.53c.225.13.504.13.73 0l5.42-3.088v2.138a.068.068 0 01-.027.057L9.9 19.288c-1.999 1.136-4.552.46-5.707-1.51h-.001zM3.023 8.216A4.15 4.15 0 015.198 6.41l-.002.151v5.06a.711.711 0 00.364.624l5.42 3.087-1.876 1.07a.067.067 0 01-.063.005l-4.489-2.559c-1.995-1.14-2.679-3.658-1.53-5.63h.001zm15.417 3.54l-5.42-3.088L14.896 7.6a.067.067 0 01.063-.006l4.489 2.557c1.998 1.14 2.683 3.662 1.529 5.633a4.163 4.163 0 01-2.174 1.807V12.38a.71.71 0 00-.363-.623zm1.867-2.773a6.04 6.04 0 00-.132-.078l-4.44-2.53a.731.731 0 00-.729 0l-5.42 3.088V7.325a.068.068 0 01.027-.057L14.1 4.713c2-1.137 4.555-.46 5.707 1.513.487.833.664 1.809.499 2.757h.001zm-11.741 3.81l-1.877-1.068a.065.065 0 01-.036-.051V6.559c.001-2.277 1.873-4.122 4.181-4.12.976 0 1.92.338 2.671.954-.034.018-.092.05-.131.073l-4.44 2.53a.71.71 0 00-.365.623l-.003 6.173v.002zm1.02-2.168L12 9.25l2.414 1.375v2.75L12 14.75l-2.415-1.375v-2.75z"/></svg>';

interface ZeroSubUsageWindow {
  id: string;
  label: string;
  usedPercent: number;
  resetsAt: string | null;
}

interface ZeroSubAccountView {
  id: string;
  family: "claude" | "codex";
  label: string;
  email: string | null;
  status: "ready" | "signed_out" | "limited" | "checking" | "disabled";
  isDefault: boolean;
  usage: {
    fetchedAt: string;
    windows: ZeroSubUsageWindow[];
  } | null;
}

interface ZeroSubStateView {
  accounts: ZeroSubAccountView[];
}

function useZeroSubPlugin() {
  const { serverId: hostId } = useSidebarUsageHost();
  const hostPlugin = useInstalledPlugin(hostId ?? "", "zerosub");
  const allPlugins = usePluginInstallations("zerosub");
  return hostPlugin ?? allPlugins[0] ?? null;
}

function toneFromUsedPercent(usedPercent: number): UsageTone {
  if (usedPercent >= 90) return "danger";
  if (usedPercent >= 75) return "warning";
  return "default";
}

function zeroSubWindowShortLabel(id: string, label: string): string | null {
  const lowerId = id.toLowerCase();
  const lowerLabel = label.toLowerCase();
  if (lowerId === "five_hour" || lowerId === "primary" || lowerLabel === "5-hour") {
    return "5h";
  }
  if (
    lowerId === "seven_day" ||
    lowerId === "weekly" ||
    lowerId === "secondary" ||
    lowerLabel === "weekly"
  ) {
    return "wk";
  }
  return null;
}

/** The account a family's summary shows: the default ready account with windows when possible. */
function pickZeroSubActiveAccount(
  familyAccounts: ZeroSubAccountView[],
): ZeroSubAccountView | undefined {
  return (
    familyAccounts.find((a) => a.isDefault && a.status === "ready" && a.usage?.windows?.length) ??
    familyAccounts.find((a) => a.status === "ready" && a.usage?.windows?.length) ??
    familyAccounts.find((a) => a.isDefault && a.usage?.windows?.length) ??
    familyAccounts.find((a) => a.usage?.windows?.length) ??
    familyAccounts[0]
  );
}

function resolveZeroSubPinnedUsage(
  state: ZeroSubStateView | null | undefined,
  displayAs: "used" | "remaining",
): PinnedUsageSource[] {
  if (!state?.accounts || state.accounts.length === 0) return [];
  const meaning = displayAs === "remaining" ? "left" : "used";
  const families: Array<{ family: "claude" | "codex"; label: string; icon: string }> = [
    { family: "claude", label: "Claude", icon: CLAUDE_ICON_SVG },
    { family: "codex", label: "Codex", icon: CODEX_ICON_SVG },
  ];

  const sources: PinnedUsageSource[] = [];
  for (const { family, label, icon } of families) {
    const familyAccounts = state.accounts.filter(
      (a) => a.family === family && a.status !== "disabled" && a.status !== "signed_out",
    );
    if (familyAccounts.length === 0) continue;

    const activeAccount = pickZeroSubActiveAccount(familyAccounts);
    if (!activeAccount) continue;

    const rawWindows = activeAccount?.usage?.windows ?? [];
    const summaryValues: PinnedUsageValue[] = [];

    for (const w of rawWindows) {
      const shortLabel = zeroSubWindowShortLabel(w.id, w.label);
      if (!shortLabel) continue;

      const used = Math.min(100, Math.max(0, w.usedPercent));
      const percent = displayAs === "remaining" ? Math.max(0, 100 - used) : used;
      const percentText = formatPct(percent);
      summaryValues.push({
        key: `zerosub-${activeAccount.id}/${w.id}`,
        label: `ZeroSub ${label} (${activeAccount.label}) ${w.label} ${percentText} ${meaning}`,
        valueText: percentText,
        shortLabel,
        compactLabel: shortLabel,
        meter: { percent, tone: toneFromUsedPercent(used) },
      });
    }

    if (summaryValues.length > 0) {
      const readyCount = familyAccounts.filter((a) => a.status === "ready").length;
      const accountBadge =
        familyAccounts.length > 1 ? `${readyCount}/${familyAccounts.length}` : undefined;
      sources.push({
        key: `zerosub-${family}-${activeAccount.id}`,
        icon,
        accountBadge,
        hasError: false,
        values: summaryValues,
      });
    }
  }
  return sources;
}

/**
 * ZeroSub's multi-account summary, or null when ZeroSub is not installed or has no usage
 * windows. The sidebar prefers it over the built-in single-account sources.
 */
function useZeroSubUsageSummary(displayAs: "used" | "remaining"): PinnedUsageSource[] | null {
  const zeroSubPlugin = useZeroSubPlugin();

  const zeroSubQuery = useFetchQuery({
    queryKey: ["zerosub-sidebar-state", zeroSubPlugin?.serverId],
    queryFn: async () => {
      if (!zeroSubPlugin) return null;
      return (await zeroSubPlugin.invoke("zerosub.state", {
        refreshUsage: false,
      })) as ZeroSubStateView;
    },
    enabled: Boolean(zeroSubPlugin),
    dataShape: "value",
    staleTimeMs: 10_000,
    refetchInterval: 15_000,
  });

  return useMemo(() => {
    if (!zeroSubPlugin || !zeroSubQuery.data) return null;
    const zeroSubSources = resolveZeroSubPinnedUsage(zeroSubQuery.data, displayAs);
    return zeroSubSources.length > 0 ? zeroSubSources : null;
  }, [displayAs, zeroSubPlugin, zeroSubQuery.data]);
}

const ThemedTriangleAlert = withUnistyles(TriangleAlert);

// One line of the summary: the small text's line box, which the 14px source icon fits inside.
const SUMMARY_LINE_HEIGHT = 16;
const SUMMARY_ROW_GAP = 4;
const SOURCE_ICON_SIZE = 14;
const NO_SOURCES: readonly PinnedUsageSource[] = [];
const ENTRY_ICON_SIZE = { touch: "md", pointer: "sm" } as const;
const errorIconColor = (theme: Theme) => ({ color: theme.colors.statusDanger });

/** What the sidebar Usage item shows, from its host's reports and the user's pins. */
function useUsageSidebarItemState(): UsageSidebarItemState {
  const { t } = useTranslation();
  const active = useRetainedPanelActive();
  const isAppVisible = useAppVisible();
  const { inSidebar } = useUsageInSidebar();
  const host = useSidebarUsageHost();
  const zeroSubPlugin = useZeroSubPlugin();
  const { reports, settled } = useUsageHostReports({
    // Only poll built-in single-account usage sources when ZeroSub is not installed.
    serverId: inSidebar && !zeroSubPlugin ? host.serverId : null,
    shouldPoll: active && inSidebar && isAppVisible,
  });
  const { preferences } = useUsageDisplay(reports);
  const zeroSubSources = useZeroSubUsageSummary(preferences.displayAs);
  const sources = useMemo(
    () => zeroSubSources ?? resolvePinnedUsage(reports, preferences, t),
    [preferences, reports, t, zeroSubSources],
  );
  return useMemo(
    () => resolveUsageSidebarItem({ hostPending: host.pending, reportsSettled: settled, sources }),
    [host.pending, settled, sources],
  );
}

/**
 * The sidebar footer's Usage item, shown from the first frame while it is on: a placeholder the
 * size of one summary line until the reports load, then each pinned window's percent and
 * balance's amount under its source's icon, or a plain Usage row when none has data. Every state
 * opens the Usage modal.
 */
function useTypographyKey(): string {
  const {
    settings: { uiBaseFontSize, uiFontFamily },
  } = useAppSettings();
  return `${uiBaseFontSize}:${uiFontFamily ?? ""}`;
}

export function UsageSidebarItem() {
  const { t } = useTranslation();
  const zeroSubPlugin = useZeroSubPlugin();
  const label = zeroSubPlugin ? "ZeroSub" : t(builtinSidebarNavLabelKey("usage"));
  const state = useUsageSidebarItemState();
  const openUsage = useOpenSidebarUsage();
  const typographyKey = useTypographyKey();
  return (
    <UsageItemButton
      label={label}
      state={state}
      errorLabel={t("providerUsage.refreshFailed")}
      onPress={openUsage}
      typographyKey={typographyKey}
    />
  );
}

const OpenSidebarUsageContext = createContext<(() => void) | null>(null);

/**
 * One owner for the footer's Usage icon and Usage item: both open the Usage modal over the current
 * screen.
 * The modal mounts on first open and unmounts once it has finished closing, so its host's reports
 * load only while it is shown.
 */
export function UsageSidebarRoot({ children }: { children: ReactNode }) {
  const router = useRouter();
  const zeroSubPlugin = useZeroSubPlugin();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const openUsage = useCallback(() => {
    if (zeroSubPlugin) {
      rememberPluginContributionHost(pluginScreensHostKey("zerosub"), zeroSubPlugin.serverId);
      router.push(
        buildPluginSurfaceRoute(zeroSubPlugin.serverId, "zerosub", {
          kind: "surface",
          id: "accounts",
        }),
      );
      return;
    }
    setMounted(true);
    setOpen(true);
  }, [router, zeroSubPlugin]);
  const closeUsage = useCallback(() => setOpen(false), []);
  const unmountUsage = useCallback(() => setMounted(false), []);

  return (
    <OpenSidebarUsageContext.Provider value={openUsage}>
      {children}
      {mounted ? <UsageModal visible={open} onClose={closeUsage} onDismiss={unmountUsage} /> : null}
    </OpenSidebarUsageContext.Provider>
  );
}

/** Both sidebar entry points send the same open command. */
export function useOpenSidebarUsage(): () => void {
  const openUsage = useContext(OpenSidebarUsageContext);
  if (!openUsage) throw new Error("Sidebar Usage must be inside UsageSidebarRoot.");
  return openUsage;
}

function pinnedUsageLabel(
  label: string,
  sources: readonly PinnedUsageSource[],
  errorLabel: string,
): string {
  const values = sources.flatMap((source) => source.values);
  const summary = values.map((value) => value.label).join(", ");
  const error = sources.some((source) => source.hasError) ? `, ${errorLabel}` : "";
  return `${label}: ${summary}${error}`;
}

/** React Native Web adds `hovered` to the press state; native leaves it out. */
type HoverablePressState = PressableStateCallbackType & { hovered?: boolean };

interface MeasuredWidth {
  key: string;
  width: number;
}

function linesOf(layout: PinnedUsageLayout): UsageSummaryLines {
  return layout === "wrapped" ? 2 : 1;
}

function layoutWidth(event: LayoutChangeEvent): number {
  return event.nativeEvent.layout.width;
}

/** A summary the item has measured in full: the sources it shows and how much of each fits. */
interface SummaryLine {
  sources: readonly PinnedUsageSource[];
  layout: PinnedUsageLayout;
}

type MeasuredCopy = "labels" | "compact" | "values";

/** What the widths are measured for: they count only while they carry the current `measureKey`. */
interface MeasuredContent {
  measureKey: string;
  meterCount: number;
}

interface SummaryMeasures {
  /**
   * The row's width as of the last time it changed the layout, not its width now: it moves with the
   * layout, so a resize that stays within one layout (every pixel of a sidebar drag) leaves the
   * state, and so the render, alone.
   */
  available: number | null;
  labels: MeasuredWidth | null;
  compact: MeasuredWidth | null;
  values: MeasuredWidth | null;
}

type SummaryMeasuresAction =
  | { type: "available"; width: number; content: MeasuredContent }
  | { type: "copy"; copy: MeasuredCopy; measured: MeasuredWidth; available: number | null };

const UNMEASURED_SUMMARY: SummaryMeasures = {
  available: null,
  labels: null,
  compact: null,
  values: null,
};

function currentWidth(measured: MeasuredWidth | null, measureKey: string): number | null {
  return measured?.key === measureKey ? measured.width : null;
}

function isMeasured(measures: SummaryMeasures, measureKey: string): boolean {
  return [measures.labels, measures.compact, measures.values].every(
    (measured) => measured?.key === measureKey,
  );
}

function chooseMeasuredLayout(
  measures: SummaryMeasures,
  { measureKey, meterCount }: MeasuredContent,
): PinnedUsageLayout | null {
  return choosePinnedUsageLayout({
    available: measures.available,
    labelsWidth: currentWidth(measures.labels, measureKey),
    compactWidth: currentWidth(measures.compact, measureKey),
    valuesWidth: currentWidth(measures.values, measureKey),
    meterCount,
  });
}

function reduceSummaryMeasures(
  state: SummaryMeasures,
  action: SummaryMeasuresAction,
): SummaryMeasures {
  if (action.type === "available") {
    if (state.available === action.width) return state;
    const next = { ...state, available: action.width };
    return chooseMeasuredLayout(next, action.content) ===
      chooseMeasuredLayout(state, action.content)
      ? state
      : next;
  }
  const current = state[action.copy];
  const sameCopy = current?.key === action.measured.key && current.width === action.measured.width;
  const sameAvailable = action.available === null || action.available === state.available;
  if (sameCopy && sameAvailable) return state;
  return {
    ...state,
    available: action.available ?? state.available,
    [action.copy]: action.measured,
  };
}

interface MeasuredSummary {
  /** Changes with the content measured; the copies remount on it so each reports again. */
  measureKey: string;
  /** True once all three off-screen copies have reported their widths for `measureKey`. */
  measured: boolean;
  /** The richest layout that fits `sources`, or null until every copy has measured them. */
  layout: PinnedUsageLayout | null;
  onAvailableLayout: (event: LayoutChangeEvent) => void;
  onLabelsLayout: (event: LayoutChangeEvent) => void;
  onCompactLayout: (event: LayoutChangeEvent) => void;
  onValuesLayout: (event: LayoutChangeEvent) => void;
}

/**
 * The summary's layout for `sources`, from the row's available width and the widths of three
 * off-screen copies. Each copy's width is tagged with the content it measured, so a layout is
 * chosen only once all three report for the current content, never from the previous content's.
 *
 * The row reports its width at every step of a sidebar resize. Only a width that changes the
 * layout reaches state; the latest width is kept aside, and a copy's report brings state up to it,
 * so the layout never rests on a width the row has left.
 */
function useMeasuredSummary(
  sources: readonly PinnedUsageSource[],
  typographyKey: string,
): MeasuredSummary {
  const { fontScale } = useWindowDimensions();
  const measureKey = `${fontScale}:${typographyKey}:${pinnedUsageMeasureKey(sources)}`;
  const meterCount = useMemo(
    () =>
      sources.reduce(
        (count, source) => count + source.values.filter((value) => value.meter).length,
        0,
      ),
    [sources],
  );
  const [measures, setMeasures] = useState(UNMEASURED_SUMMARY);
  const latestAvailable = useRef<number | null>(null);
  const onAvailableLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const width = layoutWidth(event);
      latestAvailable.current = width;
      setMeasures((current) =>
        reduceSummaryMeasures(current, {
          type: "available",
          width,
          content: { measureKey, meterCount },
        }),
      );
    },
    [measureKey, meterCount],
  );
  const onCopyLayout = useCallback(
    (copy: MeasuredCopy, event: LayoutChangeEvent) => {
      const measured = { key: measureKey, width: layoutWidth(event) };
      const available = latestAvailable.current;
      setMeasures((current) =>
        reduceSummaryMeasures(current, { type: "copy", copy, measured, available }),
      );
    },
    [measureKey],
  );
  const onLabelsLayout = useCallback(
    (event: LayoutChangeEvent) => onCopyLayout("labels", event),
    [onCopyLayout],
  );
  const onCompactLayout = useCallback(
    (event: LayoutChangeEvent) => onCopyLayout("compact", event),
    [onCopyLayout],
  );
  const onValuesLayout = useCallback(
    (event: LayoutChangeEvent) => onCopyLayout("values", event),
    [onCopyLayout],
  );
  const measured = isMeasured(measures, measureKey);
  const layout =
    sources.length > 0 && measured
      ? chooseMeasuredLayout(measures, { measureKey, meterCount })
      : null;
  return {
    measureKey,
    measured,
    layout,
    onAvailableLayout,
    onLabelsLayout,
    onCompactLayout,
    onValuesLayout,
  };
}

/**
 * The summary line on screen and the lines the row holds. The line changes only to content that is
 * final: the report list has loaded and the copies have measured that content. Until the first,
 * the row holds the lines the item last settled on; after it, the line on screen stays until its
 * successor is measured. So reports streaming in one by one, or a refresh whose values need
 * another layout, swap the line once, never through partial or clipped frames.
 */
function useShownSummary(
  state: UsageSidebarItemState,
  layout: PinnedUsageLayout | null,
): { line: SummaryLine | null; lines: UsageSummaryLines } {
  const reservedLines = useUsageSummaryLines((store) => store.lines);
  const rememberLines = useUsageSummaryLines((store) => store.remember);
  const summary = state.kind === "summary" ? state : null;
  const finalLine =
    summary?.complete && layout !== null ? { sources: summary.sources, layout } : null;
  const [heldLine, setHeldLine] = useState<SummaryLine | null>(null);
  // Adjusted during render, so a final line is on screen in the frame it is chosen.
  if (finalLine && (heldLine?.sources !== finalLine.sources || heldLine.layout !== layout)) {
    setHeldLine(finalLine);
  }
  // Loading another host, or no pinned value with data: the held line no longer describes it.
  if (!summary && heldLine !== null) setHeldLine(null);
  const line = summary ? (finalLine ?? heldLine) : null;
  let settledLines: UsageSummaryLines | null = finalLine ? linesOf(finalLine.layout) : null;
  if (state.kind === "entry") settledLines = 1;
  useEffect(() => {
    if (settledLines !== null) rememberLines(settledLines);
  }, [rememberLines, settledLines]);
  let lines = reservedLines;
  if (state.kind === "entry") lines = 1;
  else if (line) lines = linesOf(line.layout);
  return { line, lines };
}

function UsageSummaryLine({
  measure,
  line,
  lines,
}: {
  measure: MeasuredSummary;
  line: SummaryLine | null;
  lines: UsageSummaryLines;
}) {
  const wrapped = line?.layout === "wrapped" || (line === null && lines === 2);
  return (
    <View
      style={wrapped ? styles.wrappedLine : styles.line}
      onLayout={measure.onAvailableLayout}
      pointerEvents="none"
    >
      {line ? <PinnedUsageLine sources={line.sources} layout={line.layout} /> : null}
      {line ? null : <UsageSummarySkeleton lines={lines} />}
    </View>
  );
}

/**
 * Stands in for the summary's lines: on each, an account's icon circle and two meter/value pairs.
 * It overlays the line box, which reserves the lines, so it never sizes the row itself.
 */
function UsageSummarySkeleton({ lines }: { lines: UsageSummaryLines }) {
  const pulse = useSkeletonPulse();
  return (
    <View style={styles.skeleton} pointerEvents="none" aria-hidden testID="sidebar-usage-skeleton">
      <UsageSummarySkeletonLine pulse={pulse} />
      {lines === 2 ? <UsageSummarySkeletonLine pulse={pulse} /> : null}
    </View>
  );
}

function UsageSummarySkeletonLine({ pulse }: { pulse: SkeletonPulseHandle }) {
  return (
    <View style={styles.group}>
      <SkeletonPulse pulse={pulse} style={styles.skeletonIcon} />
      <SkeletonPulse pulse={pulse} style={[styles.skeletonMeter, styles.iconGap]} />
      <SkeletonPulse pulse={pulse} style={[styles.skeletonValue, styles.skeletonMeterGap]} />
      <SkeletonPulse pulse={pulse} style={[styles.skeletonIcon, styles.sourceGap]} />
      <SkeletonPulse pulse={pulse} style={[styles.skeletonMeter, styles.iconGap]} />
      <SkeletonPulse pulse={pulse} style={[styles.skeletonValue, styles.skeletonMeterGap]} />
    </View>
  );
}

function UsageSummaryMeasureCopies({
  sources,
  measure,
}: {
  sources: readonly PinnedUsageSource[];
  measure: MeasuredSummary;
}) {
  if (sources.length === 0 || measure.measured) return null;
  return (
    <View
      // Unmount the three hidden measurement copies once widths settle for the current
      // content and font scale (container resizes reuse those cached widths).
      key={measure.measureKey}
      style={styles.measure}
      testID="sidebar-usage-measure"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
    >
      <View style={styles.measured} onLayout={measure.onLabelsLayout}>
        <PinnedUsageLine sources={sources} layout="labels" measuring />
      </View>
      <View style={styles.measured} onLayout={measure.onCompactLayout}>
        <PinnedUsageLine sources={sources} layout="compact" measuring />
      </View>
      <View style={styles.measured} onLayout={measure.onValuesLayout}>
        <PinnedUsageLine sources={sources} layout="values" measuring />
      </View>
    </View>
  );
}

/**
 * One button for every state, so a press that starts while the item loads lands on the summary or
 * the Usage row it turns into.
 *
 * The summary is one line: each account's icon, then per window a meter and "31% 5h", and per
 * balance "$14/$50 extra". Off-screen copies measure the line with full labels, bare period
 * shorthands, and values alone; the richest layout that fits is shown, and what it leaves out takes
 * no space at all. When even the values alone overflow, they wrap onto a second line, each account
 * whole. Until a summary is final, the loading line holds the row (see `useShownSummary`).
 */
export const UsageItemButton = memo(function UsageItemButton({
  label,
  state,
  errorLabel,
  onPress,
  typographyKey = "",
}: {
  label: string;
  state: UsageSidebarItemState;
  errorLabel: string;
  onPress: () => void;
  typographyKey?: string;
}) {
  const entry = state.kind === "entry";
  const sources = state.kind === "summary" ? state.sources : NO_SOURCES;
  const measure = useMeasuredSummary(sources, typographyKey);
  const { line, lines } = useShownSummary(state, measure.layout);
  const style = useCallback(
    (pressState: HoverablePressState) => [
      styles.trigger,
      lines === 2 && styles.triggerTwoLines,
      pressState.hovered && styles.triggerHovered,
    ],
    [lines],
  );
  const renderEntry = useCallback(
    (pressState: HoverablePressState) => (
      // Keep pointer events on PressHighlight itself so a press started during loading
      // survives the transition to `summary` or `entry` without losing its target node.
      <View style={styles.entry} pointerEvents="none">
        <SidebarRowLabel
          icon={builtinSidebarNavIcon("usage")}
          label={label}
          iconSize={ENTRY_ICON_SIZE}
          isHighlighted={pressState.hovered === true}
        />
      </View>
    ),
    [label],
  );
  return (
    <View style={styles.container}>
      <PressHighlight
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={line ? pinnedUsageLabel(label, line.sources, errorLabel) : label}
        aria-busy={!entry && line === null}
        style={style}
        highlightStyle={styles.triggerPressed}
        testID="sidebar-usage"
      >
        {entry ? renderEntry : <UsageSummaryLine measure={measure} line={line} lines={lines} />}
      </PressHighlight>
      <UsageSummaryMeasureCopies sources={sources} measure={measure} />
    </View>
  );
});

function valueSuffix(value: PinnedUsageValue, layout: PinnedUsageLayout): string {
  if (layout === "labels" || layout === "meters") return value.shortLabel;
  if (layout === "compact") return value.compactLabel;
  return "";
}

/**
 * On one line the items are direct children of the row, so every meter shares the leftover width
 * equally. Wrapped, each account is one group, so its icon never ends a line apart from its values.
 */
const PinnedUsageLine = memo(function PinnedUsageLine({
  sources,
  layout,
  measuring = false,
}: {
  sources: readonly PinnedUsageSource[];
  layout: PinnedUsageLayout;
  measuring?: boolean;
}) {
  const wrapped = layout === "wrapped";
  return (
    <>
      {sources.map((source, sourceIndex) => {
        const items = (
          <>
            <View
              style={[styles.source, sourceIndex === 0 || wrapped ? null : styles.sourceGap]}
              testID={measuring ? undefined : "sidebar-usage-source"}
            >
              <UsageSourceIcon svg={source.icon} size={SOURCE_ICON_SIZE} />
              {source.accountBadge ? (
                <Text style={styles.accountBadge} numberOfLines={1}>
                  {source.accountBadge}
                </Text>
              ) : null}
              {source.hasError ? (
                <ThemedTriangleAlert
                  size={12}
                  uniProps={errorIconColor}
                  testID={measuring ? undefined : "sidebar-usage-error"}
                />
              ) : null}
            </View>
            {source.values.map((value, valueIndex) => {
              const leadStyle = valueIndex === 0 ? styles.iconGap : styles.valueGap;
              const suffix = valueSuffix(value, layout);
              const meter = layout === "meters" ? value.meter : null;
              return (
                <Fragment key={value.key}>
                  {meter ? (
                    <View
                      style={[styles.meterSlot, leadStyle]}
                      testID={measuring ? undefined : "sidebar-usage-meter"}
                    >
                      <UsageMeter percent={meter.percent} tone={meter.tone} quiet />
                    </View>
                  ) : null}
                  <Text
                    style={[styles.value, meter ? null : leadStyle]}
                    numberOfLines={1}
                    testID={measuring ? undefined : "sidebar-usage-pinned-value"}
                  >
                    {value.valueText}
                    {suffix === "" ? null : <Text style={styles.valueLabel}>{` ${suffix}`}</Text>}
                  </Text>
                </Fragment>
              );
            })}
          </>
        );
        return wrapped ? (
          <View key={source.key} style={styles.group}>
            {items}
          </View>
        ) : (
          <Fragment key={source.key}>{items}</Fragment>
        );
      })}
    </>
  );
});

const styles = StyleSheet.create((theme) => ({
  container: {
    width: "100%",
    overflow: "hidden",
  },
  trigger: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    overflow: "hidden",
    // Same row geometry and leading rail as the sidebar's other rows and the footer icons, so the
    // placeholder, one line of values and the plain Usage row are one height.
    minHeight: density.tightRowHeight,
    paddingVertical: theme.spacing[1],
    paddingHorizontal: theme.spacing[2],
    borderRadius: theme.borderRadius.lg,
  },
  // Two lines of values and the gap between them, inside the row's padding.
  triggerTwoLines: {
    minHeight: 2 * SUMMARY_LINE_HEIGHT + SUMMARY_ROW_GAP + 2 * theme.spacing[1],
  },
  triggerHovered: {
    backgroundColor: theme.colors.surfaceSidebarHover,
  },
  triggerPressed: {
    backgroundColor: theme.colors.surfaceSidebarSelected,
  },
  // The plain Usage row's icon and label, on the sidebar rows' gap.
  entry: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[2],
  },
  line: {
    flex: 1,
    minWidth: 0,
    minHeight: SUMMARY_LINE_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    overflow: "hidden",
  },
  // At most two lines: a third would start below the cap and is cut off. The gaps between groups
  // match the one-line gap between accounts, and no group starts a line indented.
  wrappedLine: {
    flex: 1,
    minWidth: 0,
    minHeight: 2 * SUMMARY_LINE_HEIGHT + SUMMARY_ROW_GAP,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: theme.spacing[3],
    rowGap: SUMMARY_ROW_GAP,
    maxHeight: 2 * SUMMARY_LINE_HEIGHT + SUMMARY_ROW_GAP,
    overflow: "hidden",
  },
  group: {
    height: SUMMARY_LINE_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
  },
  // Over the row, which reserves the lines, so it never sizes the row itself.
  skeleton: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    justifyContent: "center",
    rowGap: SUMMARY_ROW_GAP,
  },
  skeletonIcon: {
    width: SOURCE_ICON_SIZE,
    height: SOURCE_ICON_SIZE,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.surfaceSidebarSelected,
  },
  skeletonMeter: {
    width: 18,
    height: 6,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.surfaceSidebarSelected,
  },
  skeletonMeterGap: {
    marginLeft: METER_GAP,
  },
  // About the width of "31%", at the small text's cap height.
  skeletonValue: {
    width: 24,
    height: 10,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.surfaceSidebarSelected,
  },
  // Wide enough that nothing inside wraps or shrinks; each child reports its natural width.
  measure: {
    position: "absolute",
    top: 0,
    left: 0,
    width: 10_000,
    opacity: 0,
  },
  measured: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
  },
  source: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[1],
  },
  accountBadge: {
    fontSize: 10,
    fontWeight: theme.fontWeight.semibold,
    color: "#10b981",
    fontVariant: ["tabular-nums"],
  },
  sourceGap: {
    marginLeft: theme.spacing[3],
  },
  iconGap: {
    marginLeft: theme.spacing[1.5],
  },
  valueGap: {
    marginLeft: theme.spacing[2],
  },
  // Every slot takes an equal share of the leftover width, so the line fills the row.
  meterSlot: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    minWidth: MIN_METER_WIDTH,
    marginRight: METER_GAP,
  },
  value: {
    flexShrink: 0,
    color: theme.colors.foreground,
    fontSize: theme.fontSize.sm,
    lineHeight: SUMMARY_LINE_HEIGHT,
    fontVariant: ["tabular-nums"],
  },
  valueLabel: {
    color: theme.colors.foregroundMuted,
  },
}));
