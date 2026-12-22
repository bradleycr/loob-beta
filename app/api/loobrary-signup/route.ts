import { openai } from '../../../lib/openai-client';
import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { getCollection } from '../../../lib/astradb';
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import {
  ensureLoobricateProfileFields,
  isPersistableImageUrl,
  resolveResourcePhotos,
} from '../../../lib/generatedImages';
// Initialize OpenAI client
// Text splitter configuration
const splitter = new RecursiveCharacterTextSplitter({
  chunkSize: 500,
  chunkOverlap: 50,
});

// Utility function for handling errors
const handleError = (message: string, status: number, code: string = '', missingFields: string[] = []) => {
  console.error(`[ERROR]: ${message}`);
  return NextResponse.json({ error: message, code, missingFields }, { status });
};

// Validate tags: Ensure each tag has both `category` and `value`
const validateTags = (tags: string[]) => {
  if (!tags || !Array.isArray(tags)) return false;
  return tags.every(tag => typeof tag === 'string' && tag.trim().length > 0);
};

// Update the validation to require user data
const validateEntry = (body: any) => {
  const errors: string[] = [];
  
  // Require user data for all entries
  if (!body.createdBy || typeof body.createdBy !== 'string') {
    errors.push('User ID is required');
  }
  if (!body.creatorPseudonym || typeof body.creatorPseudonym !== 'string') {
    errors.push('Creator pseudonym is required');
  }

  // Only require location for Loobricates
  if (body.dataType === 'loobricate') {
    if (!body.location || !body.latitude || !body.longitude) {
      errors.push('Valid location with coordinates is required for Loobricates');
    }
    if (!body.name?.trim()) errors.push('Loobricate name is required');
    if (!body.adminUsername?.trim()) errors.push('Admin username is required');
    if (!body.adminPassword?.trim()) errors.push('Admin password is required');
    
    // Validate members and admins arrays
    if (!Array.isArray(body.members) || body.members.length === 0) {
      errors.push('At least one member (creator) is required');
    }
    if (!Array.isArray(body.admins) || body.admins.length === 0) {
      errors.push('At least one admin (creator) is required');
    }
  } else {
    if (!body.loobricateId) errors.push('Loobricate ID is required');
    if (!body.title?.trim()) errors.push('Title is required');
  }

  if (!body.description?.trim()) errors.push('Description is required');

  // Validate photos array if present
  if (body.photos) {
    if (!Array.isArray(body.photos)) {
      errors.push('Photos must be an array');
    } else if (body.photos.length > 5) {
      errors.push('Maximum 5 photos allowed');
    }
  }

  // Validate photoUrls array if present
  if (body.photoUrls) {
    if (!Array.isArray(body.photoUrls)) {
      errors.push('PhotoUrls must be an array');
    } else {
      // Validate each photo URL (IPFS/Blob https, local dev proxy, or inline SVG)
      const invalidUrls = body.photoUrls.filter(
        (url: any) => !isPersistableImageUrl(url)
      );
      if (invalidUrls.length > 0) {
        errors.push('Invalid photo URLs detected in photoUrls');
      }
    }
  }
  
  return errors;
};

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    console.log('Received submission body:', body);

    // Check if user is anonymous or missing
    if (!body.createdBy || body.createdBy.startsWith('anon-')) {
      return handleError(
        'Authentication required',
        401,
        'auth_error'
      );
    }
    
    // Validate the entry
    const validationErrors = validateEntry(body);
    if (validationErrors.length > 0) {
      console.log('Validation errors:', validationErrors);
      return handleError(
        'Validation failed',
        400,
        'validation_error',
        validationErrors
      );
    }

    // Get the appropriate collection based on data type
    const collection = await getCollection(
      body.dataType === 'loobricate' ? 'usersandloobricates' : 'library'
    );

    // Hash password if it's a Loobricate entry
    if (body.dataType === 'loobricate' && body.adminPassword) {
      body.adminPassword = await bcrypt.hash(body.adminPassword, 10);
    }

    // Every Loobricate needs a profile image and every resource needs 1–5
    // images; generate when the submission did not upload any.
    if (body.dataType === 'loobricate') {
      const profile = await ensureLoobricateProfileFields(
        body.profilePhoto,
        body.profilePhotoPath,
        {
          name: String(body.name || 'Loobricate'),
          type: String(body.type || 'community'),
          seed: `${body.createdBy || ''}:${body.name || ''}`,
        }
      );
      body.profilePhoto = profile.profilePhoto;
      body.profilePhotoPath = profile.profilePhotoPath;
    } else {
      const kind =
        String(body.offeringType || '').toLowerCase().includes('venue') ||
        String(body.offeringType || '').toLowerCase().includes('space')
          ? 'space'
          : String(body.offeringType || '').toLowerCase().includes('talent') ||
              String(body.offeringType || '').toLowerCase().includes('skill')
            ? 'skill'
            : String(body.offeringType || '').toLowerCase().includes('service')
              ? 'service'
              : 'item';
      const photos = await resolveResourcePhotos(
        Array.isArray(body.photos) && body.photos.length ? body.photos : body.photoUrls,
        {
          title: String(body.title || 'Loobrary resource'),
          kind,
          tags: Array.isArray(body.tags) ? body.tags.map(String) : [],
          seed: `${body.loobricateId || ''}:${body.title || ''}`,
        }
      );
      body.photos = photos;
      body.photoUrls = photos;
    }

    // For non-Loobricate entries, ensure we have the Loobricate's location
    if (body.dataType !== 'loobricate' && body.loobricateId) {
      const loobricateCollection = await getCollection('usersandloobricates');
      const loobricate = await loobricateCollection.findOne({ _id: body.loobricateId });
      
      if (loobricate) {
        body.location = loobricate.location;
        body.latitude = loobricate.latitude;
        body.longitude = loobricate.longitude;
      }
    }

    // Add metadata
    body.createdAt = new Date().toISOString();
    body.updatedAt = new Date().toISOString();
    body.status = 'active';

    // Insert document
    const result = await collection.insertOne(body);

    return NextResponse.json({
      message: `${body.dataType === 'loobricate' ? 'Loobricate' : 'Entry'} created successfully`,
      id: result.insertedId
    }, { status: 201 });

  } catch (error) {
    console.error('Error processing request:', error);
    return handleError(
      error instanceof Error ? error.message : 'Internal server error',
      500,
      'internal_error'
    );
  }
}
