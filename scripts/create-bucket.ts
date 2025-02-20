import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import path from 'path';

// Load environment variables
dotenv.config({ path: path.join(process.cwd(), '.env.local') });

async function createBucket() {
  console.log('Creating Storage Bucket...\n');

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Missing required environment variables');
    process.exit(1);
  }

  // Create Supabase admin client with service role key
  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false }
  });

  try {
    // Check if bucket exists
    console.log('Checking existing buckets...');
    const { data: buckets, error: listError } = await supabase.storage.listBuckets();
    
    if (listError) {
      throw new Error(`Failed to list buckets: ${listError.message}`);
    }

    const existingBucket = buckets.find(b => b.name === 'entry-photos');
    if (existingBucket) {
      console.log('Bucket already exists, updating configuration...');
      
      // Update bucket configuration
      const { error: updateError } = await supabase.storage.updateBucket('entry-photos', {
        public: true,
        fileSizeLimit: 5242880, // 5MB
        allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp']
      });

      if (updateError) {
        throw new Error(`Failed to update bucket: ${updateError.message}`);
      }
      
      console.log('✅ Bucket configuration updated');
    } else {
      console.log('Creating new bucket...');
      
      // Create new bucket
      const { error: createError } = await supabase.storage.createBucket('entry-photos', {
        public: true,
        fileSizeLimit: 5242880, // 5MB
        allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp']
      });

      if (createError) {
        throw new Error(`Failed to create bucket: ${createError.message}`);
      }
      
      console.log('✅ Bucket created successfully');
    }

    // Verify bucket exists and is accessible
    const { data: verifyBuckets, error: verifyError } = await supabase.storage.listBuckets();
    
    if (verifyError) {
      throw new Error(`Failed to verify bucket: ${verifyError.message}`);
    }

    const bucket = verifyBuckets.find(b => b.name === 'entry-photos');
    if (!bucket) {
      throw new Error('Bucket verification failed: bucket not found after creation');
    }

    console.log('\n✅ Bucket setup complete!');
    console.log('Bucket details:', bucket);

  } catch (error) {
    console.error('\n❌ Setup failed:', error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

createBucket(); 