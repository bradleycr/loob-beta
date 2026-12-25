import { NextRequest, NextResponse } from "next/server";
import { astraDb } from "../../../lib/astradb";
import type { Collection } from "../../../lib/db";
import { getSessionCookie } from "../../../lib/auth";
import { resolveUserConnections } from "../../../lib/loobrary/connections";

// Helper to get the legacy "library" collection
async function getLibraryCollection(): Promise<Collection> {
  try {
    return await astraDb.collection("library");
  } catch (error) {
    console.error("Error accessing library collection:", error);
    throw new Error("Database connection failed.");
  }
}

async function getUsersCollection(): Promise<Collection> {
  try {
    return await astraDb.collection("usersandloobricates");
  } catch (error) {
    console.error("Error accessing users collection:", error);
    throw new Error("Database connection failed.");
  }
}

async function getEntriesCollection(): Promise<Collection> {
  try {
    return await astraDb.collection("entries");
  } catch (error) {
    console.error("Error accessing entries collection:", error);
    throw new Error("Database connection failed.");
  }
}

const asString = (value: unknown): string =>
  value === undefined || value === null ? "" : String(value);

function normalizePhotos(doc: any): string[] {
  if (Array.isArray(doc.photos)) {
    return doc.photos
      .map((photo: any) =>
        typeof photo === "string" ? photo : photo?.url || photo?.src || ""
      )
      .filter(Boolean);
  }
  if (Array.isArray(doc.photos?.gallery)) return doc.photos.gallery.filter(Boolean);
  return [];
}

// Map a stored entry into the Entry shape the Profile renders.
function transformEntry(doc: any) {
  return {
    id: asString(doc._id ?? doc.id ?? doc.document_id),
    title: doc.title ?? doc.label ?? "Untitled",
    description: doc.description ?? doc.details ?? doc.content ?? "",
    offeringType: doc.offeringType ?? "memory",
    photos: normalizePhotos(doc),
    createdAt:
      doc.createdAt ??
      doc.timestamp ??
      doc.created_at ??
      doc.updatedAt ??
      new Date(0).toISOString(),
    status: doc.status ?? "available",
    loobricateId: asString(doc.loobricateId),
    createdBy: asString(doc.createdBy),
    creatorPseudonym: doc.creatorPseudonym ?? doc.pseudonym ?? "",
    ...(doc.location ? { location: doc.location } : {}),
  };
}

// Helper function to transform discovery documents
const transformDiscovery = (doc: any) => ({
  id: doc._id,
  type: doc.type,
  timestamp: doc.timestamp,
  details: doc.details,
  // Flatten the fields the profile card renders so older discovery docs
  // (which only carry type/timestamp/details) display their real content.
  title: doc.title || doc.name || (doc.details && (doc.details.title || doc.details.name)) || undefined,
  description: doc.description || (doc.details && doc.details.description) || undefined,
  discoveredAt: doc.discoveredAt || doc.timestamp || doc.createdAt || undefined
});

export async function GET(request: NextRequest) {
  try {
    // Identity comes from the verified session only, and only for the signed-in
    // account's own profile: it carries email, phone and personal entries. A
    // display name (or any other id) in the query string is not proof of who is
    // asking, so it is never used to look a person up.
    const session = await getSessionCookie();
    if (!session || session.isAnonymous || !session.userId) {
      return NextResponse.json(
        { error: "Authentication required", code: "not_authenticated" },
        { status: 401 }
      );
    }
    const { searchParams } = new URL(request.url);
    const requested = searchParams.get("uid"); // e.g. /api/profile?uid=<userId>
    if (requested && requested !== session.userId) {
      return NextResponse.json(
        { error: "You can only read your own profile" },
        { status: 403 }
      );
    }
    const uid = session.userId;

    if (!uid) {
      return NextResponse.json(
        {
          user: null,
          entries: [],
          message: "No pseudonym provided.",
        },
        { status: 200 }
      );
    }

    if (uid.startsWith("anon")) {
      return NextResponse.json(
        {
          user: null,
          entries: [],
          message: "Anonymous user. Log in to see personal entries.",
        },
        { status: 200 }
      );
    }

    const library = await getLibraryCollection();
    const users = await getUsersCollection();
    const entriesCollection = await getEntriesCollection();

    // Canonical account store first; fall back to legacy accounts in library.
    let userAccount = await users.findOne({
      _id: uid,
      dataType: "userAccount",
    });
    if (!userAccount) {
      userAccount = await library.findOne({
        _id: uid,
        dataType: "userAccount",
      });
    }

    if (!userAccount) {
      return NextResponse.json(
        {
          user: null,
          entries: [],
          message: `No user found with ID: ${uid}`,
        },
        { status: 200 }
      );
    }

    const accountId = asString(userAccount._id ?? uid);

    // Canonical entries live in the `entries` collection, keyed by createdBy.
    const canonicalEntries = await (
      await entriesCollection.find({ dataType: "userEntry", createdBy: accountId })
    ).toArray();

    // Legacy entries and discoveries used the account's pseudonym in library.
    const legacyDocs = userAccount.pseudonym
      ? await (await library.find({ pseudonym: userAccount.pseudonym })).toArray()
      : [];

    const legacyEntryDocs = legacyDocs.filter(
      (doc: any) =>
        doc.dataType === "userEntry" ||
        doc.dataType === "memory" ||
        doc.dataType === "daily_dump" ||
        doc.offeringType
    );

    const seenEntryIds = new Set<string>();
    const entries: any[] = [];
    for (const doc of [...canonicalEntries, ...legacyEntryDocs]) {
      const entry = transformEntry(doc);
      const key = entry.id || `${entry.title}:${entry.createdAt}`;
      if (seenEntryIds.has(key)) continue;
      seenEntryIds.add(key);
      entries.push(entry);
    }
    entries.sort((a, b) => {
      const ta = new Date(a.createdAt).getTime() || 0;
      const tb = new Date(b.createdAt).getTime() || 0;
      return tb - ta;
    });

    const discoveries = legacyDocs
      .filter((doc: any) => doc.dataType === "discovery")
      .map(transformDiscovery);

    const connectedLoobricates = await resolveUserConnections(users, userAccount);

    const userObj = {
      userId: accountId,
      pseudonym: userAccount.displayPseudonym || userAccount.pseudonym || uid,
      displayPseudonym: userAccount.displayPseudonym || null,
      email: userAccount.email ?? "",
      phone: userAccount.phone ?? "",
      description: userAccount.description ?? "",
      hasChosenCompanion: userAccount.hasChosenCompanion ?? false,
      avatar: userAccount.avatar ?? null,
      activeCompanion: userAccount.activeCompanion ?? null,
      discoveredCompanions: userAccount.discoveredCompanions ?? [],
      activeLoobricate: userAccount.activeLoobricate ?? null,
      connectedLoobricates,
    };

    return NextResponse.json(
      {
        user: userObj,
        entries,
        discoveries,
        connectedLoobricates,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Error in GET /api/profile:", error);
    return NextResponse.json(
      {
        message: "Internal Server Error in /api/profile.",
      },
      { status: 500 }
    );
  }
}
