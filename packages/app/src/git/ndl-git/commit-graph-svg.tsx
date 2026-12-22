import { memo, useMemo } from "react";
import { View } from "react-native";
import Svg, { Circle, Line, Path } from "react-native-svg";
import {
  COMMIT_ROW_HEIGHT,
  type CommitGraphRowLayout,
  GRAPH_LANE_COLORS,
} from "./commit-graph-layout";

const LANE_WIDTH = 14;
const ROW_HEIGHT = COMMIT_ROW_HEIGHT;
const NODE_RADIUS = 4;

function laneCenterX(lane: number): number {
  return 10 + lane * LANE_WIDTH;
}

export const CommitRowGraphSvg = memo(function CommitRowGraphSvg({
  row,
  surfaceColor,
}: {
  row: CommitGraphRowLayout;
  surfaceColor: string;
}) {
  const width = Math.max(24, (row.laneCount + 1) * LANE_WIDTH + 6);
  const centerY = ROW_HEIGHT / 2;
  const cx = laneCenterX(row.lane);
  const nodeColor = GRAPH_LANE_COLORS[row.colorIndex % GRAPH_LANE_COLORS.length];
  const sizeStyle = useMemo(() => ({ width, height: ROW_HEIGHT, flexShrink: 0 }), [width]);

  return (
    <View style={sizeStyle}>
      <Svg width={width} height={ROW_HEIGHT}>
        {row.segments.map((seg) => {
          const x1 = laneCenterX(seg.fromLane);
          const x2 = laneCenterX(seg.toLane);
          const stroke = GRAPH_LANE_COLORS[seg.colorIndex % GRAPH_LANE_COLORS.length];
          const segmentKey = `${seg.span}:${seg.fromLane}:${seg.toLane}:${seg.colorIndex}`;

          if (seg.span === "top-to-bottom") {
            return (
              <Line
                key={segmentKey}
                x1={x1}
                y1={0}
                x2={x2}
                y2={ROW_HEIGHT}
                stroke={stroke}
                strokeWidth={1.75}
              />
            );
          }

          if (seg.span === "top-to-center") {
            if (x1 === x2) {
              return (
                <Line
                  key={segmentKey}
                  x1={x1}
                  y1={0}
                  x2={x2}
                  y2={centerY}
                  stroke={stroke}
                  strokeWidth={1.75}
                />
              );
            }
            const d = `M ${x1} 0 C ${x1} ${centerY * 0.65}, ${x2} ${centerY * 0.35}, ${x2} ${centerY}`;
            return <Path key={segmentKey} d={d} stroke={stroke} strokeWidth={1.75} fill="none" />;
          }

          if (x1 === x2) {
            return (
              <Line
                key={segmentKey}
                x1={x1}
                y1={centerY}
                x2={x2}
                y2={ROW_HEIGHT}
                stroke={stroke}
                strokeWidth={1.75}
              />
            );
          }
          const midY = centerY + (ROW_HEIGHT - centerY) * 0.55;
          const d = `M ${x1} ${centerY} C ${x1} ${midY}, ${x2} ${centerY + 3}, ${x2} ${ROW_HEIGHT}`;
          return <Path key={segmentKey} d={d} stroke={stroke} strokeWidth={1.75} fill="none" />;
        })}

        <Circle
          cx={cx}
          cy={centerY}
          r={row.isMerge ? NODE_RADIUS + 0.5 : NODE_RADIUS}
          fill={row.commit.isOnRemote ? nodeColor : surfaceColor}
          stroke={nodeColor}
          strokeWidth={1.75}
        />
      </Svg>
    </View>
  );
});
