import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { getCollection } from '../../../lib/astradb';
import { buildUserSession, setSessionCookie } from '@/lib/auth';

// Utility function for handling errors
const handleError = (message: string, status: number, code: string = '', missingFields: string[] = []) => {
  console.error(`[ERROR]: ${message}`);
  return NextResponse.json({ error: message, code, missingFields }, { status });
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Turn an email local-part into a friendly, unique pseudonym (e.g. "bradley" or "bradley482").
async function derivePseudonym(collection: any, email: string): Promise<string> {
  let base = email.split('@')[0].toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20);
  if (base.length < 3) base = `loob${base}`;
  let candidate = base;
  for (let i = 0; i < 25; i++) {
    const taken = await collection.findOne({ pseudonym: candidate, dataType: 'userAccount' });
    if (!taken) return candidate;
    candidate = `${base}${Math.floor(10 + Math.random() * 89)}`;
  }
  return `${base}${Date.now().toString(36).slice(-4)}`;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email, password } = body || {};
    // `pseudonym` is the old field name, `displayName` the new one. Both optional now:
    // email + password is all a modern account needs; a display name is derived if omitted.
    const rawPseudonym = (body?.displayName ?? body?.pseudonym ?? '').toString().trim();
    const phone = body?.phone || null;

    // Validate required fields
    const missingFields: string[] = [];
    if (!email || typeof email !== 'string') missingFields.push('email');
    if (!password || typeof password !== 'string') missingFields.push('password');

    if (missingFields.length > 0) {
      return handleError(
        `Missing required fields: ${missingFields.join(', ')}`,
        400,
        'missing_fields',
        missingFields
      );
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Validate email format
    if (!EMAIL_RE.test(normalizedEmail)) {
      return handleError('Invalid email format.', 400, 'invalid_email');
    }

    if (password.length < 8) {
      return handleError('Password must be at least 8 characters.', 400, 'weak_password');
    }

    // Hash the password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Get the collection
    const collection = await getCollection('usersandloobricates');

    // Check for duplicate email (case insensitive)
    const duplicateEmail = await collection.findOne({
      email: normalizedEmail,
      dataType: 'userAccount'
    });

    if (duplicateEmail) {
      return handleError('An account with this email already exists.', 400, 'duplicate_email');
    }

    // Pseudonym is optional: derive one from the email when not supplied.
    let pseudonym = rawPseudonym || '';
    if (pseudonym) {
      if (pseudonym.length > 32) {
        return handleError('Display name must be 32 characters or fewer.', 400, 'invalid_pseudonym');
      }
      const duplicatePseudonym = await collection.findOne({
        pseudonym: pseudonym.toLowerCase(),
        dataType: 'userAccount'
      });
      if (duplicatePseudonym) {
        return handleError('This display name is already taken.', 400, 'duplicate_pseudonym');
      }
    } else {
      pseudonym = await derivePseudonym(collection, normalizedEmail);
    }

    // Create the new user document
    const userDocument = {
      pseudonym: pseudonym.toLowerCase(), // Store pseudonym in lowercase for consistent comparison
      displayPseudonym: pseudonym, // Store original pseudonym for display
      email: normalizedEmail,
      phone,
      password: hashedPassword,
      dataType: 'userAccount',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      connectedLoobricates: [],
      discoveredCompanions: [],
      hasChosenCompanion: false,
      activeCompanion: null,
      settings: {
        notifications: true,
        privacy: 'public',
        theme: 'light'
      }
    };

    // Insert the new user
    const result = await collection.insertOne(userDocument);

    if (!result.insertedId) {
      return handleError('Failed to create user account', 500, 'creation_failed');
    }

    // Fetch the inserted user to ensure all fields are present
    const insertedUser = await collection.findOne({
      _id: result.insertedId,
      dataType: 'userAccount'
    });

    if (!insertedUser) {
      return handleError('Failed to create user account', 500, 'creation_failed');
    }

    // Sign the new account in straight away: no second round-trip, no "account created but login failed".
    const session = buildUserSession(insertedUser);
    await setSessionCookie(session);

    console.log('User signup successful:', { id: result.insertedId, pseudonym });

    // Return success response with safe user data (session-shaped, same as /api/auth/login)
    return NextResponse.json({
      message: 'Account created successfully.',
      user: session
    }, { status: 201 });
  } catch (error) {
    console.error('Unexpected error processing signup:', error);
    return handleError('Internal server error.', 500, 'internal_error');
  }
}
