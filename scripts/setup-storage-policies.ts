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

    // Create SQL for storage policies
    const policies = [
      {
        name: 'Allow public read access',
        definition: `
          CREATE POLICY "Allow public read access" ON storage.objects
          FOR SELECT USING (bucket_id = 'entry-photos');
        `
      },
      {
        name: 'Allow authenticated uploads',
        definition: `
          CREATE POLICY "Allow authenticated uploads" ON storage.objects
          FOR INSERT TO authenticated USING (
            bucket_id = 'entry-photos' AND
            (storage.foldername(name))[1] != 'private'
          );
        `
      },
      {
        name: 'Allow owners to update and delete',
        definition: `
          CREATE POLICY "Allow owners to update and delete" ON storage.objects
          FOR ALL TO authenticated USING (
            bucket_id = 'entry-photos' AND
            auth.uid() = owner
          );
        `
      }
    ]

    // Execute each policy
    console.log('\nSetting up storage policies...')
    
    for (const policy of policies) {
      console.log(`\nCreating policy: ${policy.name}`)
      
      const { error } = await supabase.rpc('create_storage_policy', {
        policy_name: policy.name,
        policy_definition: policy.definition
      })

      if (error) {
        if (error.message.includes('already exists')) {
          console.log(`Policy "${policy.name}" already exists`)
        } else {
          throw new Error(`Failed to create policy "${policy.name}": ${error.message}`)
        }
      } else {
        console.log(`✅ Created policy: ${policy.name}`)
      }
    }

    console.log('\n✅ Storage policies setup complete!')
    console.log('\nPolicies created:')
    policies.forEach(p => console.log(`- ${p.name}`))

  } catch (error) {
    console.error('\n❌ Setup failed:', error instanceof Error ? error.message : String(error))
    process.exit(1)
  }
}

setupStoragePolicies() 