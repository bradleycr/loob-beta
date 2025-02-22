import { config } from 'dotenv'
import path from 'path'
import { createInitialAdmin } from '../app/api/admin/auth/route'

// Load environment variables from .env.local
config({ path: path.resolve(process.cwd(), '.env.local') })

// Verify required environment variables
const requiredEnvVars = [
  'ASTRA_DB_APPLICATION_TOKEN',
  'ASTRA_DB_ENDPOINT',
  'ASTRA_DB_NAMESPACE'
]

const missingVars = requiredEnvVars.filter(varName => !process.env[varName])

if (missingVars.length > 0) {
  console.error('Missing required environment variables:', missingVars.join(', '))
  process.exit(1)
}

async function setup() {
  try {
    await createInitialAdmin()
    console.log('Admin setup completed successfully')
    process.exit(0)
  } catch (error) {
    console.error('Setup failed:', error)
    process.exit(1)
  }
}

setup() 