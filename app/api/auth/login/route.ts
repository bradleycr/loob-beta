import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { 
  getLibraryCollection, 
  setSessionCookie,
  UserSession 
} from '@/lib/auth';

// Utility function for handling errors
const handleError = (message: string, status: number, code: string = '') => {
  console.error(`[ERROR]: ${message}`);
  return NextResponse.json({ error: message, code }, { status });
};

export async function POST(request: NextRequest) {
  try {
    const { pseudonym, password } = await request.json();

    if (!pseudonym || !password) {
      return handleError('Missing pseudonym or password.', 400, 'missing_fields');
    }

    const libraryCollection = await getLibraryCollection();
    
    // First try to find by pseudonym
    const userDoc = await libraryCollection.findOne({ 
      pseudonym: pseudonym.trim(),
      dataType: 'userAccount'
    });

    if (!userDoc) {
      return handleError('Invalid pseudonym or password.', 401, 'invalid_credentials');
    }

    const passwordMatch = await bcrypt.compare(password, userDoc.password);

    if (!passwordMatch) {
      return handleError('Invalid pseudonym or password.', 401, 'invalid_credentials');
    }

    // Ensure the user document has an _id
    if (!userDoc._id) {
      return handleError('User document is missing ID.', 500, 'invalid_user');
    }

    // Remove sensitive data and ensure required fields
    const { password: _, ...userData } = userDoc;
    
    // Initialize any missing fields with defaults
    const safeUserData: UserSession = {
      userId: userData._id,
      pseudonym: userData.pseudonym,
      email: userData.email || null,
      phone: userData.phone || null,
      isAnonymous: false,
      connectedLoobricates: userData.connectedLoobricates || [],
      discoveredCompanions: userData.discoveredCompanions || [],
      hasChosenCompanion: userData.hasChosenCompanion || false,
      activeCompanion: userData.activeCompanion || null
    };

    // Log the user data for debugging (only in development)
    if (process.env.NODE_ENV === 'development') {
      console.log('Login successful for user:', {
        userId: safeUserData.userId,
        pseudonym: safeUserData.pseudonym
      });
    }

    // Update the user document if any fields were missing
    if (!userData.connectedLoobricates || !userData.discoveredCompanions) {
      await libraryCollection.updateOne(
        { _id: userData._id },
        { 
          $set: {
            connectedLoobricates: safeUserData.connectedLoobricates,
            discoveredCompanions: safeUserData.discoveredCompanions,
            hasChosenCompanion: safeUserData.hasChosenCompanion,
            activeCompanion: safeUserData.activeCompanion,
            updatedAt: new Date().toISOString()
          }
        }
      );
    }

    // Set session cookie
    setSessionCookie(safeUserData);

    return NextResponse.json({
      message: 'Login successful.',
      user: safeUserData
    });
    
  } catch (error) {
    console.error('Error in /api/auth/login:', error);
    return handleError('Internal Server Error', 500, 'internal_error');
  }
}
