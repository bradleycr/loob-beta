/**
 * Seeds an admin user in the `usersandloobricates` collection.
 *
 * Usage:
 *   ADMIN_USERNAME=admin ADMIN_PASSWORD='<choose a strong password>' npx tsx scripts/setup-admin.ts
 *
 * No default password is baked in (the old script seeded admin/admin).
 * Set ADMIN_USERNAME only to create a named admin instead of the default pseudonym.
 */
import { config } from 'dotenv'
import path from 'path'
import bcrypt from 'bcryptjs'
import { getDb } from '../lib/db/index'

// Load environment variables from .env.local
config({ path: path.resolve(process.cwd(), '.env.local') })

async function setup() {
  const username = (process.env.ADMIN_USERNAME || 'admin').trim()
  const password = process.env.ADMIN_PASSWORD

  if (!password) {
    console.error('ADMIN_PASSWORD is required. Refusing to seed an admin with a default password.')
    process.exit(1)
  }
  if (password.length < 12) {
    console.error('ADMIN_PASSWORD must be at least 12 characters.')
    process.exit(1)
  }

  try {
    const astraDb = getDb()
    const usersCollection = await astraDb.collection('usersandloobricates')

    const existingAdmin = await usersCollection.findOne({
      pseudonym: username,
      dataType: 'userAccount',
      isAdmin: true
    })

    if (existingAdmin) {
      console.log(`Admin "${username}" already exists; rotating password only.`)
      await usersCollection.updateOne(
        { _id: existingAdmin._id },
        { $set: { password: await bcrypt.hash(password, 10), updatedAt: new Date().toISOString() } }
      )
      console.log('Admin password rotated successfully')
      process.exit(0)
    }

    const hashedPassword = await bcrypt.hash(password, 10)
    await usersCollection.insertOne({
      pseudonym: username,
      password: hashedPassword,
      dataType: 'userAccount',
      isAdmin: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      connectedLoobricates: [],
      discoveredCompanions: ['base-loob']
    })

    console.log(`Initial admin "${username}" created successfully`)
    process.exit(0)
  } catch (error) {
    console.error('Setup failed:', error)
    process.exit(1)
  }
}

setup()
