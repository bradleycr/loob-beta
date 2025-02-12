import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { astraDb } from '@/lib/astraDB';

// Utility function for handling errors
const handleError = (message: string, status: number, code: string = '', missingFields: string[] = []) => {
  console.error(`[ERROR]: ${message}`);
  return NextResponse.json({ error: message, code, missingFields }, { status });
};

export async function POST(request: NextRequest) {
  try {
    console.log('Processing signup request...');
    const body = await request.json();
    const { pseudonym, email, phone, password } = body;

    // Validate required fields
    const missingFields: string[] = [];
    if (!pseudonym) missingFields.push('pseudonym');
    if (!email) missingFields.push('email');
    if (!password) missingFields.push('password');

    if (missingFields.length > 0) {
      return handleError(
        `Missing required fields: ${missingFields.join(', ')}`,
        400,
        'missing_fields',
        missingFields
      );
    }

    // Validate email format
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return handleError('Invalid email format.', 400, 'invalid_email');
    }

    // Hash the password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Get the collection
    const collection = await astraDb.collection('usersandloobricates');

    // Check for duplicate email (case insensitive)
    const duplicateEmail = await collection.findOne({
      email: email.toLowerCase(),
      dataType: 'userAccount'
    });

    if (duplicateEmail) {
      return handleError('An account with this email already exists.', 400, 'duplicate_email');
    }

    // Check for duplicate pseudonym (case insensitive)
    // AstraDB doesn't support regex, so we'll do a direct comparison with lowercase
    const duplicatePseudonym = await collection.findOne({
      pseudonym: pseudonym.toLowerCase(),
      dataType: 'userAccount'
    });

    if (duplicatePseudonym) {
      return handleError('This pseudonym is already taken.', 400, 'duplicate_pseudonym');
    }

    // Create the new user document
    const userDocument = {
      pseudonym: pseudonym.toLowerCase(), // Store pseudonym in lowercase for consistent comparison
      displayPseudonym: pseudonym, // Store original pseudonym for display
      email: email.toLowerCase(),
      phone: phone || null,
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

    console.log('User signup successful:', { id: result.insertedId, pseudonym });
    
    // Return success response with safe user data
    return NextResponse.json({ 
      message: 'Account created successfully.',
      user: {
        id: result.insertedId,
        pseudonym: insertedUser.displayPseudonym, // Use the display version
        email: insertedUser.email,
        phone: insertedUser.phone,
        connectedLoobricates: insertedUser.connectedLoobricates,
        discoveredCompanions: insertedUser.discoveredCompanions,
        hasChosenCompanion: insertedUser.hasChosenCompanion,
        activeCompanion: insertedUser.activeCompanion,
        settings: insertedUser.settings
      }
    }, { status: 201 });
  } catch (error) {
    console.error('Unexpected error processing signup:', error);
    return handleError('Internal server error.', 500, 'internal_error');
  }
}
