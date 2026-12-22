import { NextRequest, NextResponse } from "next/server";
import { astraDb } from "../../../lib/astradb";
import type { Collection } from "../../../lib/db";

// Helper to get "library" collection
async function getLibraryCollection(): Promise<Collection> {
  try {
    return await astraDb.collection("library");
  } catch (error) {
    console.error("Error accessing library collection:", error);
    throw new Error("Database connection failed.");
  }
}

// Transform docs into the shape your Profile expects
function transformDocToVenue(doc: any) {
  return {
    id: doc._id ?? doc.document_id ?? "",
    label: doc.title ?? "Untitled",
    details: doc.description ?? doc.content ?? "No details available.",
    // Decide visualType from dataType/offeringType
    visualType:
      doc.offeringType === "talent"
        ? "ThisWeek"
        : doc.dataType === "memory"
        ? "AllTime"
        : "Today",
  };
}

// Get the library collection
const getCollection = async () => {
  return await getLibraryCollection();
};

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
    const { searchParams } = new URL(request.url);
    const uid = searchParams.get("uid"); // e.g. /api/profile?uid=Brad

    // If no pseudonym or "uid" given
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

    // If user is anonymous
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

    // Get the library collection
    const library = await getLibraryCollection();

    // First, try to find the user account to ensure we're using the correct user document
    const userAccount = await library.findOne({ 
      _id: uid, 
      dataType: 'userAccount'
    });

    if (!userAccount) {
      // If we can't find the user by ID, return an error
      return NextResponse.json(
        {
          user: null,
          entries: [],
          message: `No user found with ID: ${uid}`,
        },
        { status: 200 }
      );
    }

    // Now find all docs that match this user ID
    const cursor = await library.find({ pseudonym: userAccount.pseudonym });
    const docs = await cursor.toArray();

    // If none found, respond accordingly
    if (!docs || docs.length === 0) {
      return NextResponse.json(
        {
          user: null,
          entries: [],
          message: `No entries found for pseudonym: ${userAccount.pseudonym}`,
        },
        { status: 200 }
      );
    }

    // We already have the user account, so use that
    const userDoc = userAccount;

    // Build the user object
    const userObj = {
      userId: uid,
      pseudonym: userDoc.pseudonym ?? uid,
      email: userDoc.email ?? "",
      phone: userDoc.phone ?? "",
      description: userDoc.description ?? "",
      hasChosenCompanion: userDoc.hasChosenCompanion ?? false,
      avatar: userDoc.avatar ?? null,
      activeCompanion: userDoc.activeCompanion ?? null,
      discoveredCompanions: userDoc.discoveredCompanions ?? []
    };

    // Filter docs that are considered "entries"
    const entryDocs = docs.filter(
      (doc) =>
        doc.dataType === "userEntry" ||
        doc.dataType === "memory" ||
        doc.dataType === "daily_dump" ||
        doc.offeringType
    );

    // Map them to the shape your Profile expects
    const entries = entryDocs.map(transformDocToVenue);

    // Get discoveries
    const discoveries = docs.filter(doc => doc.dataType === "discovery")
      .map(transformDiscovery);

    // Return combined data
    return NextResponse.json(
      {
        user: userObj,
        entries,
        discoveries,
        connectedLoobricates: docs.filter(doc => doc.dataType === "loobricate")
          .map(doc => ({
            id: doc._id || doc.id || `loobricate-${Date.now()}`,
            name: doc.name || 'Unnamed Loobricate',
            type: doc.type || 'community',
            role: doc.role || 'member',
            description: doc.description || '',
            tags: doc.tags || [],
            members: doc.members || [],
            admins: doc.admins || []
          }))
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
