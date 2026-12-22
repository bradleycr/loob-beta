import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../../../../lib/db/index';

const astraDb = getDb();

async function getLibraryCollection() {
  try {
    return await astraDb.collection('usersandloobricates');
  } catch (error) {
    console.error('Error accessing library collection:', error);
    throw new Error('Database connection failed.');
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ loobricateId: string }> }
) {
  const { loobricateId } = await params;

  try {
    const { userId, action } = await request.json();

    if (!userId || !action) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    const libraryCollection = await getLibraryCollection();

    // Get current loobricate data
    const loobricate = await libraryCollection.findOne({
      _id: loobricateId,
      dataType: 'loobricate'
    });

    if (!loobricate) {
      return NextResponse.json(
        { error: 'Loobricate not found' },
        { status: 404 }
      );
    }

    // Get current user data
    const user = await libraryCollection.findOne({
      _id: userId,
      dataType: 'userAccount'
    });

    if (!user) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      );
    }

    // Initialize arrays if they don't exist
    const members = loobricate.members || [];
    const connectedLoobricates = user.connectedLoobricates || [];
    // Entries may be legacy id strings or objects ({ id, name, role }).
    const connectionId = (c: any) => (typeof c === 'string' ? c : c?.id);
    const alreadyConnected = connectedLoobricates.some(
      (c: any) => connectionId(c) === loobricateId
    );

    let updatedMembers, updatedConnections;

    if (action === 'add') {
      // Add user to loobricate members if not already present
      if (!members.includes(userId)) {
        updatedMembers = [...members, userId];
      } else {
        updatedMembers = members;
      }

      // Add loobricate to user's connections if not already present
      if (!alreadyConnected) {
        updatedConnections = [
          ...connectedLoobricates,
          { id: loobricateId, name: loobricate.name || 'Loobricate', type: loobricate.type || 'community', role: 'member' },
        ];
      } else {
        updatedConnections = connectedLoobricates;
      }
    } else if (action === 'remove') {
      // Remove user from loobricate members
      updatedMembers = members.filter(id => id !== userId);
      // Remove loobricate from user's connections
      updatedConnections = connectedLoobricates.filter(
        (c: any) => connectionId(c) !== loobricateId
      );
    } else {
      return NextResponse.json(
        { error: 'Invalid action' },
        { status: 400 }
      );
    }

    // Update loobricate document
    const loobricateResult = await libraryCollection.updateOne(
      { _id: loobricateId },
      { 
        $set: { 
          members: updatedMembers,
          updatedAt: new Date().toISOString()
        } 
      }
    );
    if (loobricateResult && loobricateResult.acknowledged === false) {
      throw new Error('Failed to update loobricate document');
    }

    // Update user document
    const userResult = await libraryCollection.updateOne(
      { _id: userId },
      { 
        $set: { 
          connectedLoobricates: updatedConnections,
          updatedAt: new Date().toISOString()
        } 
      }
    );

    return NextResponse.json({
      message: `Successfully ${action}ed user to loobricate`,
      members: updatedMembers,
      connectedLoobricates: updatedConnections
    });

  } catch (error) {
    console.error('Error updating loobricate members:', error);
    return NextResponse.json(
      { error: 'Failed to update loobricate members' },
      { status: 500 }
    );
  }
} 