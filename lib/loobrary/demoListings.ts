// Demo and test records inside the Loobrary graph.
//
// The seed characters from scripts/seed-loobrary.ts (Mira, Tobi, Lena, Adi)
// and the listings they own are EXAMPLES of how sharing works: they are kept
// in the graph on purpose so a new person can see what a full shelf looks
// like, but they are not real neighbours and nobody can borrow from them.
//
// Drill listings and test actors left behind by QA and smoke runs are noise:
// they are hidden from every public surface (lists, search, counts, graph,
// companion lookup) without deleting a single row.
//
// Every decision here is made by exact id on the server. Names are written by
// people and can be anything, so a name is never evidence of anything.
// Hiding is reversible: remove the id from these lists and the record is back.

/** Seed characters created by scripts/seed-loobrary.ts (exact agent ids). */
export const SEED_AGENT_IDS: readonly string[] = ['agt_mira', 'agt_tobi', 'agt_lena', 'agt_adi'];

/** Test actors whose records are drill data, never a real person (exact agent ids). */
export const TEST_AGENT_IDS: readonly string[] = [
  'agt_a8dad85160169019', // qa_reboot
  'agt_912c44834d0b6dc0', // Prod Smoke (owner agent:prod-smoke)
];

/** Drill listings hidden from every public surface (exact resource ids). */
export const HIDDEN_RESOURCE_IDS: readonly string[] = [
  'res_e9e1fa5f6438d168', // "QA Share a Resource Drill" by qa_reboot
];

function idOf(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

export function isSeedAgentId(agentId: unknown): boolean {
  const id = idOf(agentId);
  return Boolean(id) && SEED_AGENT_IDS.includes(id);
}

export function isTestAgentId(agentId: unknown): boolean {
  const id = idOf(agentId);
  return Boolean(id) && TEST_AGENT_IDS.includes(id);
}

/** True for a listing owned by one of the seed characters (an example, not a real person's). */
export function isExampleResource(resource: { ownerAgentId?: unknown } | null | undefined): boolean {
  return isSeedAgentId(resource?.ownerAgentId);
}

/** True for a drill listing: hidden from public lists, search, counts and the map. */
export function isHiddenResource(
  resource: { id?: unknown; ownerAgentId?: unknown } | null | undefined
): boolean {
  const id = idOf(resource?.id);
  if (id && HIDDEN_RESOURCE_IDS.includes(id)) return true;
  return isTestAgentId(resource?.ownerAgentId);
}

/** True for a test actor (QA, smoke) that must not surface as a person. */
export function isHiddenAgent(agent: { id?: unknown } | null | undefined): boolean {
  return isTestAgentId(agent?.id);
}

/** True for a seed character: shown as an example person, never as a real neighbour. */
export function isExampleAgent(agent: { id?: unknown } | null | undefined): boolean {
  return isSeedAgentId(agent?.id);
}
