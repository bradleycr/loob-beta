import { createClient } from '@supabase/supabase-js'
import dotenv from 'dotenv'
import path from 'path'

// Load environment variables
dotenv.config({ path: path.join(process.cwd(), '.env.local') })

async function setupStoragePolicies() {
  console.log('Setting up Storage Policies...\n')

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Missing required environment variables')
    process.exit(1)
  }

  // Create Supabase admin client
  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false }
  })

  try {
    // First, verify the bucket exists
    console.log('Verifying bucket...')
    const { data: buckets, error: bucketError } = await supabase.storage.listBuckets()
    
    if (bucketError) {
      throw new Error(`Failed to list buckets: ${bucketError.message}`)
    }

    const bucket = buckets.find(b => b.name === 'entry-photos')
    if (!bucket) {
      throw new Error('entry-photos bucket not found')
    }

    console.log('✅ Bucket verified')

    // Update bucket to be public
    console.log('\nUpdating bucket configuration...')
    const { error: updateError } = await supabase.storage.updateBucket('entry-photos', {
      public: true,
      fileSizeLimit: 5242880, // 5MB
      allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp']
    })

    if (updateError) {
      throw new Error(`Failed to update bucket: ${updateError.message}`)
    }

    console.log('✅ Bucket configuration updated')

    // Drop existing policies first
    console.log('\nRemoving existing policies...')
    try {
      await supabase.rpc('drop_storage_policy', { policy_name: 'Allow public read access' })
    } catch {}
    try {
      await supabase.rpc('drop_storage_policy', { policy_name: 'Allow public uploads' })
    } catch {}
    try {
      await supabase.rpc('drop_storage_policy', { policy_name: 'Allow public file management' })
    } catch {}

    // Create new policies using direct SQL
    console.log('\nCreating new policies...')
    
    const createPoliciesSQL = `
      -- Enable RLS
      ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

      -- Allow public read access
      CREATE POLICY "Allow public read access"
      ON storage.objects FOR SELECT
      USING (bucket_id = 'entry-photos');

      -- Allow public uploads
      CREATE POLICY "Allow public uploads"
      ON storage.objects FOR INSERT
      USING (
        bucket_id = 'entry-photos' AND
        (storage.foldername(name))[1] != 'private'
      );

      -- Allow public file management
      CREATE POLICY "Allow public file management"
      ON storage.objects FOR ALL
      USING (bucket_id = 'entry-photos');
    `

    const { error: sqlError } = await supabase.rpc('exec_sql', { sql: createPoliciesSQL })
    
    if (sqlError) {
      throw new Error(`Failed to create policies: ${sqlError.message}`)
    }

    console.log('✅ Storage policies created successfully!')

  } catch (error) {
    console.error('\n❌ Setup failed:', error instanceof Error ? error.message : String(error))
    process.exit(1)
  }
}

setupStoragePolicies() 