import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../../lib/db/index';
import Pusher from 'pusher';

// Initialize AstraDB
const astraDb = getDb();

// Pusher is optional: credentials come from env, never source.
const pusher =
  process.env.PUSHER_APP_ID && process.env.PUSHER_KEY && process.env.PUSHER_SECRET
    ? new Pusher({
        appId: process.env.PUSHER_APP_ID,
        key: process.env.PUSHER_KEY,
        secret: process.env.PUSHER_SECRET,
        cluster: process.env.PUSHER_CLUSTER || 'eu',
        useTLS: true,
      })
    : null;

// In-memory store for last update times
const lastUpdateTimes = new Map<string, number>();
const THROTTLE_INTERVAL = 2000; // 2 seconds between updates

export async function POST(request: Request) {
  try {
    const { id, state } = await request.json();

    if (!id || !state) {
      return new NextResponse(JSON.stringify({ error: 'Missing required fields' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Check if we should throttle this update
    const now = Date.now();
    const lastUpdate = lastUpdateTimes.get(id) || 0;
    if (now - lastUpdate < THROTTLE_INTERVAL) {
      return new NextResponse(JSON.stringify({ 
        success: true,
        throttled: true,
        message: 'Update throttled'
      }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Update the last update time
    lastUpdateTimes.set(id, now);

    // Trigger Pusher event for the specific entity
    if (pusher) {
    await pusher.trigger(`user-${id}`, "vibe-update", {
      ...state,
      entityId: id,
      timestamp: new Date().toISOString()
    });
    }

    return new NextResponse(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (error) {
    console.error('Error in vibe_entities route:', error);
    return new NextResponse(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}

export async function GET(request: NextRequest) {
  try {
    const collection = await astraDb.collection('usersandloobricates');
    const url = new URL(request.url);
    const loobricateId = url.searchParams.get('loobricateId');

    if (!loobricateId) {
      return NextResponse.json(
        { error: 'loobricateId is required' },
        { status: 400 }
      );
    }

    const loobricate = await collection.findOne({ _id: loobricateId });
    
    if (!loobricate?.visual_state) {
      // Generate initial visual state if it doesn't exist
      const initialState = {
        complexity: 1 + Math.random(),
        energy: 0.3 + Math.random() * 0.4,
        harmony: 0.3 + Math.random() * 0.4,
        mutations: [],
        quaternion: {
          x: Math.random() * 0.2 - 0.1,
          y: Math.random() * 0.2 - 0.1,
          z: Math.random() * 0.2 - 0.1,
          w: 1
        },
        material_state: {
          specularPower: 256 + Math.random() * 128,
          swirlSpeed: 1.5 + Math.random(),
          persistence: 0.5 + Math.random() * 0.3
        }
      };

      // Update the loobricate with initial visual state
      await collection.updateOne(
        { _id: loobricateId },
        { 
          $set: { 
            visual_state: initialState,
            last_visual_update: new Date().toISOString()
          }
        }
      );

      return NextResponse.json({ visual_state: initialState });
    }

    return NextResponse.json({ visual_state: loobricate.visual_state });
  } catch (error) {
    console.error('Error fetching visual state:', error);
    return NextResponse.json(
      { error: 'Failed to fetch visual state' },
      { status: 500 }
    );
  }
} 