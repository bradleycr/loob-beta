// Which address opens which main view.
//
// Each main view has its own URL so Back, Forward and reload work the way a
// person expects. The Map's canonical address stays `/` (everyone lands there),
// and `/map` is a second address that opens it too and stays in the address
// bar; the other views each have one path.

export type ViewType =
  | "Chat"
  | "Map"
  | "Profile"
  | "NFCReader"
  | "AddEntry"
  | "LoobricateProfile"
  | "EditEntry"
  | "MemoryBank"
  | "Loobrary";

export const ALLOWED_VIEWS: ViewType[] = [
  "Chat",
  "Map",
  "Profile",
  "NFCReader",
  "AddEntry",
  "LoobricateProfile",
  "EditEntry",
  "MemoryBank",
  "Loobrary",
];

export const VIEW_PATHS: Partial<Record<ViewType, string>> = {
  Map: "/",
  Chat: "/chat",
  Profile: "/profile",
  AddEntry: "/add",
  Loobrary: "/loobrary",
  NFCReader: "/scan",
  MemoryBank: "/memory",
  EditEntry: "/edit",
};

/** Extra addresses that open a view without replacing its canonical path. */
export const VIEW_ALIASES: Partial<Record<ViewType, string[]>> = {
  Map: ["/map"],
};

export function viewFromPath(pathname: string): ViewType | null {
  for (const key of Object.keys(VIEW_PATHS) as ViewType[]) {
    if (VIEW_PATHS[key] === pathname) return key;
  }
  for (const key of Object.keys(VIEW_ALIASES) as ViewType[]) {
    if ((VIEW_ALIASES[key] || []).includes(pathname)) return key;
  }
  return null;
}

export function urlForView(nextView: ViewType, loobricate?: any): string {
  if (nextView === "LoobricateProfile") {
    // One place page, one address: /place/ID, used by the map, the Loobrary
    // and chat links alike. It survives a reload and can be shared.
    const id = loobricate?.id || loobricate?._id;
    return id ? urlForPlace(String(id)) : "/";
  }
  return VIEW_PATHS[nextView] || "/";
}

/** A place's own page: /place/ID. */
export function urlForPlace(placeId: string): string {
  return `/place/${encodeURIComponent(String(placeId))}`;
}

/** Reads the place id out of /place/ID, or null for any other path. */
export function placeIdFromPath(pathname: string): string | null {
  const match = /^\/place\/([^/]+)\/?$/.exec(pathname || "");
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

/**
 * The Map with a chosen place: /map?place=ID. This address is the one that
 * survives a reload and can be shared; opening it selects that place.
 */
export function urlForMapPlace(placeId: string): string {
  return `/map?place=${encodeURIComponent(String(placeId))}`;
}

/** True when this pathname (with no query) already opens `view`. */
export function pathOpensView(pathname: string, view: ViewType): boolean {
  if (!pathname) return false;
  if (view === "LoobricateProfile") return placeIdFromPath(pathname) !== null;
  if (VIEW_PATHS[view] === pathname) return true;
  return (VIEW_ALIASES[view] || []).includes(pathname);
}

/** The Loobrary's own tabs. Spaces has a linkable address: /loobrary?tab=spaces. */
export type LoobraryTab = "browse" | "spaces" | "loans" | "mine";

const LOOBRARY_TABS: LoobraryTab[] = ["browse", "spaces", "loans", "mine"];

/** Reads ?tab= from the Loobrary's address; anything else means the default. */
export function loobraryTabFromSearch(search: string): LoobraryTab | null {
  try {
    const tab = new URLSearchParams(search || "").get("tab");
    return tab && (LOOBRARY_TABS as string[]).includes(tab) ? (tab as LoobraryTab) : null;
  } catch {
    return null;
  }
}

/** The address of a Loobrary tab. Browse is the bare /loobrary. */
export function urlForLoobraryTab(tab: LoobraryTab): string {
  return tab === "browse" ? "/loobrary" : `/loobrary?tab=${tab}`;
}
