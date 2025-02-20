import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import path from 'path';

// Load environment variables
dotenv.config({ path: path.join(process.cwd(), '.env.local') });

async function testImageUpload() {
  console.log('Testing Image Upload Functionality...\n');

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.error('Missing Supabase environment variables');
    process.exit(1);
  }

  console.log('Supabase URL:', supabaseUrl);
  console.log('Testing with both anonymous and service role keys...\n');

  // Create Supabase clients
  const anonClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false }
  });

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false }
  });

  try {
    // First check if bucket exists using admin client
    console.log('Checking bucket access (admin)...');
    const { data: adminBuckets, error: adminBucketError } = await adminClient.storage.listBuckets();
    
    if (adminBucketError) {
      throw new Error(`Admin bucket access error: ${adminBucketError.message}`);
    }

    const entryPhotosBucket = adminBuckets.find(b => b.name === 'entry-photos');
    if (!entryPhotosBucket) {
      throw new Error('entry-photos bucket not found');
    }

    console.log('✅ Bucket access verified (admin)');

    // Check anonymous access
    console.log('\nChecking bucket access (anonymous)...');
    const { data: anonBuckets, error: anonBucketError } = await anonClient.storage.listBuckets();
    
    if (anonBucketError) {
      console.warn('⚠️ Anonymous bucket access failed:', anonBucketError.message);
      console.log('This is expected if bucket listing is restricted. Continuing with upload test...');
    } else {
      console.log('✅ Anonymous bucket access works');
    }

    // Create a test image buffer (1x1 pixel PNG)
    const testImageBuffer = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

    // Test upload with anonymous client
    console.log('\nTesting upload with anonymous client...');
    const { data: anonUpload, error: anonUploadError } = await anonClient.storage
      .from('entry-photos')
      .upload('test-anon.png', testImageBuffer, {
        contentType: 'image/png',
        upsert: true
      });

    if (anonUploadError) {
      console.warn('⚠️ Anonymous upload failed:', anonUploadError.message);
      console.log('Testing upload with admin client instead...');
      
      // Try with admin client
      const { data: adminUpload, error: adminUploadError } = await adminClient.storage
        .from('entry-photos')
        .upload('test-admin.png', testImageBuffer, {
          contentType: 'image/png',
          upsert: true
        });

      if (adminUploadError) {
        throw new Error(`Admin upload failed: ${adminUploadError.message}`);
      }

      console.log('✅ Admin upload successful');
      console.log('File data:', adminUpload);

      // Get public URL
      console.log('\nGetting public URL...');
      const { data: urlData } = adminClient.storage
        .from('entry-photos')
        .getPublicUrl('test-admin.png');

      console.log('Public URL:', urlData.publicUrl);

      // Test URL accessibility
      console.log('\nTesting URL accessibility...');
      const response = await fetch(urlData.publicUrl);
      if (!response.ok) {
        throw new Error(`Failed to access uploaded image: ${response.statusText}`);
      }
      console.log('✅ URL is accessible');

      // Clean up
      console.log('\nCleaning up test file...');
      const { error: removeError } = await adminClient.storage
        .from('entry-photos')
        .remove(['test-admin.png']);

      if (removeError) {
        console.warn('Warning: Failed to clean up test file:', removeError.message);
      } else {
        console.log('✅ Test file cleaned up');
      }
    } else {
      console.log('✅ Anonymous upload successful');
      console.log('File data:', anonUpload);

      // Get public URL
      console.log('\nGetting public URL...');
      const { data: urlData } = anonClient.storage
        .from('entry-photos')
        .getPublicUrl('test-anon.png');

      console.log('Public URL:', urlData.publicUrl);

      // Test URL accessibility
      console.log('\nTesting URL accessibility...');
      const response = await fetch(urlData.publicUrl);
      if (!response.ok) {
        throw new Error(`Failed to access uploaded image: ${response.statusText}`);
      }
      console.log('✅ URL is accessible');

      // Clean up
      console.log('\nCleaning up test file...');
      const { error: removeError } = await anonClient.storage
        .from('entry-photos')
        .remove(['test-anon.png']);

      if (removeError) {
        console.warn('Warning: Failed to clean up test file:', removeError.message);
      } else {
        console.log('✅ Test file cleaned up');
      }
    }

    console.log('\n✅ All tests completed!');
    console.log('\nRecommendations:');
    if (anonBucketError || anonUploadError) {
      console.log('- Configure bucket policies to allow anonymous uploads');
      console.log('- Update RLS policies for the storage bucket');
    } else {
      console.log('- Anonymous access is working correctly');
      console.log('- Make sure to implement proper client-side validation');
    }

  } catch (error) {
    console.error('\n❌ Test failed:', error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

testImageUpload(); 