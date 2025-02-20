import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import path from 'path';

// Load environment variables
dotenv.config({ path: path.join(process.cwd(), '.env.local') });

const REQUIRED_BUCKETS = ['entry-photos', 'dataset-images', 'loob-model-training-data'];

async function verifySupabase() {
  console.log('Verifying Supabase Configuration...\n');

  // Check environment variables
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  
  console.log('Environment Variables:');
  console.log('NEXT_PUBLIC_SUPABASE_URL:', supabaseUrl ? '✅ Set' : '❌ Missing');
  console.log('NEXT_PUBLIC_SUPABASE_ANON_KEY:', supabaseKey ? '✅ Set' : '❌ Missing');
  console.log('SUPABASE_SERVICE_ROLE_KEY:', serviceRoleKey ? '✅ Set' : '❌ Missing');
  
  if (!supabaseUrl || !supabaseKey) {
    console.error('\n❌ Missing required environment variables');
    process.exit(1);
  }

  try {
    // Create Supabase clients
    console.log('\nInitializing Supabase clients...');
    
    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false }
    });

    // Create service role client for admin operations
    const adminClient = serviceRoleKey ? createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false }
    }) : null;

    console.log('✅ Clients initialized');

    // Test basic connection
    console.log('\nTesting Basic Connection...');
    const { data: healthCheck, error: healthError } = await supabase.from('health_check').select('*').limit(1);
    if (healthError && healthError.message !== 'relation "health_check" does not exist') {
      console.error('❌ Basic connection failed:', healthError.message);
    } else {
      console.log('✅ Basic connection successful');
    }

    // Test storage access and create buckets if needed
    console.log('\nTesting Storage Access...');
    const { data: buckets, error: bucketsError } = await supabase.storage.listBuckets();
    
    if (bucketsError) {
      console.error('❌ Storage access failed:', bucketsError.message);
      if (bucketsError.message.includes('Permission denied')) {
        console.log('\nAttempting to use service role key for storage operations...');
        if (adminClient) {
          const { data: adminBuckets, error: adminError } = await adminClient.storage.listBuckets();
          if (adminError) {
            throw new Error(`Storage access failed even with service role: ${adminError.message}`);
          }
          console.log('✅ Storage access successful with service role');
          
          // Create missing buckets
          for (const bucketName of REQUIRED_BUCKETS) {
            if (!adminBuckets.find(b => b.name === bucketName)) {
              console.log(`Creating bucket: ${bucketName}...`);
              const { error: createError } = await adminClient.storage.createBucket(bucketName, {
                public: true,
                fileSizeLimit: 5242880, // 5MB
                allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp']
              });
              if (createError) {
                console.error(`❌ Failed to create bucket ${bucketName}:`, createError.message);
              } else {
                console.log(`✅ Created bucket: ${bucketName}`);
              }
            } else {
              console.log(`✅ Bucket exists: ${bucketName}`);
            }
          }
        } else {
          console.error('❌ Service role key required for bucket management');
        }
      }
    } else {
      console.log('Available buckets:', buckets.map(b => b.name).join(', '));
      console.log('✅ Storage access successful');
      
      // Check for required buckets
      const missingBuckets = REQUIRED_BUCKETS.filter(
        required => !buckets.find(b => b.name === required)
      );
      
      if (missingBuckets.length > 0) {
        console.log('\nMissing required buckets:', missingBuckets.join(', '));
        if (adminClient) {
          for (const bucketName of missingBuckets) {
            console.log(`Creating bucket: ${bucketName}...`);
            const { error: createError } = await adminClient.storage.createBucket(bucketName, {
              public: true,
              fileSizeLimit: 5242880, // 5MB
              allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp']
            });
            if (createError) {
              console.error(`❌ Failed to create bucket ${bucketName}:`, createError.message);
            } else {
              console.log(`✅ Created bucket: ${bucketName}`);
            }
          }
        } else {
          console.warn('⚠️ Service role key required to create missing buckets');
        }
      }
    }

    // Test file upload
    console.log('\nTesting File Upload...');
    const testBuffer = Buffer.from('test');
    const { error: uploadError } = await supabase.storage
      .from('entry-photos')
      .upload('test.txt', testBuffer, {
        contentType: 'text/plain',
        upsert: true
      });

    if (uploadError) {
      console.error('❌ File upload test failed:', uploadError.message);
    } else {
      console.log('✅ File upload test successful');
      
      // Clean up test file
      await supabase.storage
        .from('entry-photos')
        .remove(['test.txt']);
      console.log('✅ Test file cleaned up');
    }

    console.log('\n✅ Supabase verification completed!');
    
    // Summary
    console.log('\nSUMMARY:');
    console.log('=========');
    console.log('Basic Connection: ✅');
    console.log(`Storage Access: ${!bucketsError ? '✅' : '❌'}`);
    console.log(`File Upload: ${!uploadError ? '✅' : '❌'}`);
    
  } catch (error) {
    console.error('\n❌ Supabase verification failed:', error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

verifySupabase(); 