import { describe, expect, it } from "vitest";
import {
  computeNextWbsMetadata,
  formatWbsPath,
  getProjectWbsStats,
  getRfiRollupBucket,
  isWbsLeaf,
  isWbsNodeRfiEligible,
} from "../wbs";
import type { WbsNode } from "../types";

const NODES: WbsNode[] = [
  { id: "t1", projectId: "p1", parentId: null, depth: 1, sortOrder: 1, levelType: "Tower", name: "Tower A", code: "1", executionMode: "parallel" },
  { id: "t2", projectId: "p1", parentId: null, depth: 1, sortOrder: 2, levelType: "Infra", name: "Clubhouse", code: "2", executionMode: "parallel" },
  { id: "f1", projectId: "p1", parentId: "t1", depth: 2, sortOrder: 1, levelType: "Floor", name: "Ground", code: "1.1", executionMode: "sequential" },
  { id: "z1", projectId: "p1", parentId: "f1", depth: 3, sortOrder: 1, levelType: "Zone", name: "Core", code: "1.1.1", executionMode: "sequential" },
];

describe("wbs", () => {
  it("computes WBS metadata codes and paths cleanly", () => {
    expect(computeNextWbsMetadata(NODES, "p1", null)).toEqual({
      depth: 1,
      code: "3",
      sortOrder: 3,
    });
    expect(computeNextWbsMetadata(NODES, "p1", "f1")).toEqual({
      depth: 3,
      code: "1.1.2",
      sortOrder: 2,
    });
    expect(formatWbsPath(NODES, "z1")).toBe("Tower A › Ground › Core");
  });

  it("detects asymmetric tree stats, leaf eligibility, and rollup buckets", () => {
    expect(isWbsLeaf(NODES, "t1")).toBe(false);
    expect(isWbsLeaf(NODES, "t2")).toBe(true);
    expect(isWbsNodeRfiEligible(NODES, NODES[0])).toBe(false);
    expect(isWbsNodeRfiEligible(NODES, NODES[1])).toBe(true);

    const stats = getProjectWbsStats(NODES, "p1");
    expect(stats.minLeafDepth).toBe(1);
    expect(stats.maxLeafDepth).toBe(3);
    expect(stats.isAsymmetric).toBe(true);

    expect(
      getRfiRollupBucket({ wbsNodeId: "t2", tower: "Clubhouse", floor: "" }, NODES, "p1", 2)
    ).toBe("Clubhouse");
    expect(
      getRfiRollupBucket({ wbsNodeId: "z1", tower: "Tower A", floor: "Ground" }, NODES, "p1", 1)
    ).toBe("Tower A");
  });
});
