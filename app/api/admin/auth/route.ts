import { NextRequest, NextResponse } from 'next/server'
import { AstraDB } from "@datastax/astra-db-ts"
import bcrypt from 'bcryptjs'
import { cookies } from 'next/headers'

const astraDb = new AstraDB(
  process.env.ASTRA_DB_APPLICATION_TOKEN!,
  process.env.ASTRA_DB_ENDPOINT!,
  process.env.ASTRA_DB_NAMESPACE!
)

// Utility function for handling errors
const handleError = (message: string, status: number, code: string = '') => {
  console.error(`[ERROR]: ${message}`)
  return NextResponse.json({ error: message, code }, { status })
}

async function getUsersCollection() {
  try {
    return await astraDb.collection('usersandloobricates')
  } catch (error) {
    console.error('Error accessing users collection:', error)
    throw new Error('Database connection failed.')
  }
}

export async function GET() {
  return NextResponse.json({ message: 'Not implemented' }, { status: 501 });
}

export async function POST(request: NextRequest) {
  try {
    const { username, password } = await request.json()

    if (!username || !password) {
      return handleError('Missing username or password.', 400, 'missing_fields')
    }

    const usersCollection = await getUsersCollection()
    
    // Find admin user
    const user = await usersCollection.findOne({
      pseudonym: username.trim(),
      dataType: 'userAccount',
      isAdmin: true
    })

    if (!user) {
      return handleError('Invalid credentials or not an admin user.', 401, 'invalid_credentials')
    }

    const passwordMatch = await bcrypt.compare(password, user.password)

    if (!passwordMatch) {
      return handleError('Invalid credentials.', 401, 'invalid_credentials')
    }

    // Set admin session cookie
    cookies().set('admin_session', user._id, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 60 * 60 * 24, // 24 hours
      path: '/'
    })

    return NextResponse.json({
      success: true,
      user: {
        id: user._id,
        pseudonym: user.pseudonym,
        email: user.email,
        role: 'admin'
      }
    })
  } catch (error) {
    console.error('Login error:', error)
    return handleError('An error occurred during login.', 500, 'server_error')
  }
}

// Helper function to create initial admin (you can call this once to set up)
export async function createInitialAdmin() {
  try {
    const astraDb = getAstraDB()
    const usersCollection = await astraDb.collection('usersandloobricates')
    
    // Check if admin already exists
    const existingAdmin = await usersCollection.findOne({
      pseudonym: 'admin',
      dataType: 'userAccount',
      isAdmin: true
    })

    if (existingAdmin) {
      console.log('Admin user already exists')
      return
    }

    // Create admin user
    const hashedPassword = await bcrypt.hash('admin', 10)
    await usersCollection.insertOne({
      pseudonym: 'admin',
      password: hashedPassword,
      dataType: 'userAccount',
      isAdmin: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      connectedLoobricates: [],
      discoveredCompanions: ['base-loob']
    })
    
    console.log('Initial admin created successfully')
  } catch (error) {
    console.error('Error creating initial admin:', error)
    throw error
  }
} 