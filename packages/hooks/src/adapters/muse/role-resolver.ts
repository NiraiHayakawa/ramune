import type { Role } from "../../core/role.ts";
import { MuseInputParseError, type MuseInput } from "./schema.ts";

const MUSE_ROLE_MAP: ReadonlyMap<string, Role> = new Map<string, Role>([
  ["orchestrator", "orchestrator"],
  ["main", "orchestrator"],
  ["planner", "planner"],
  ["ramune/planner", "planner"],
  ["worker", "worker"],
  ["ramune/worker", "worker"],
  ["integrator", "integrator"],
  ["ramune/integrator", "integrator"],
]);

export function resolveMuseRole(input: MuseInput): Role {
  const rawRole = input.agentType ?? process.env["RAMUNE_ROLE"];
  if (rawRole === undefined) {
    return "orchestrator";
  }

  const role = MUSE_ROLE_MAP.get(rawRole);
  if (role !== undefined) {
    return role;
  }

  throw new MuseInputParseError(
    `agent_type "${rawRole}" は ramune が認識するロールではありません` +
      `（"planner" / "worker" / "integrator" または "ramune/*" のみ対応）。`,
  );
}
