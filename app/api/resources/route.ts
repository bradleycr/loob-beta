import { NextResponse } from 'next/server';
import { getCollection } from '../../../lib/astradb';
import { supabase } from '../../../lib/supabase/client';

// Helper function to download and upload image from Telegram to Supabase
async function transferImageToSupabase(telegramUrl: string, userId: string): Promise<string> {
  try {
    // Download image from Telegram
    const response = await fetch(telegramUrl);
    if (!response.ok) {
      throw new Error(`Failed to download image from Telegram: ${response.statusText}`);
    }
    
    const contentType = response.headers.get('content-type');
    if (!contentType?.startsWith('image/')) {
      throw new Error('Invalid content type: File is not an image');
    }
    
    const buffer = await response.arrayBuffer();
    const size = buffer.byteLength;
    
    // Check file size (5MB limit)
    if (size > 5 * 1024 * 1024) {
      throw new Error('Image file size exceeds 5MB limit');
    }
    
    // Upload to Supabase with retry logic
    const fileName = `telegram-${Date.now()}-${Math.random().toString(36).substring(7)}.jpg`;
    let retries = 3;
    let lastError;
    
    while (retries > 0) {
      try {
        const { data, error } = await supabase.storage
          .from('entry-photos')
          .upload(`${userId}/${fileName}`, buffer, {
            contentType: contentType,
            upsert: false
          });

        if (error) throw error;

        // Get public URL
        const { data: urlData } = supabase.storage
          .from('entry-photos')
          .getPublicUrl(`${userId}/${fileName}`);

        // Verify URL is accessible
        const verifyResponse = await fetch(urlData.publicUrl, { method: 'HEAD' });
        if (!verifyResponse.ok) {
          throw new Error('Failed to verify uploaded image URL');
        }

        return urlData.publicUrl;
      } catch (error) {
        lastError = error;
        retries--;
        if (retries > 0) {
          await new Promise(resolve => setTimeout(resolve, 1000)); // Wait 1 second before retry
        }
      }
    }
    
    throw lastError || new Error('Failed to upload image after multiple attempts');
  } catch (error) {
    console.error('Error transferring image:', error);
    throw error;
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      title,
      category,
      description,
      images,
      telegramUserId,
      createdAt
    } = body;

    // Validate required fields
    if (!title || !category || !description || !telegramUserId) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    // Get the collection
    const collection = await getCollection('library');

    // Process images if any
    const photoUrls: string[] = [];
    const failedUploads: string[] = [];
    
    if (images && images.length > 0) {
      for (const imageUrl of images) {
        try {
          const supabaseUrl = await transferImageToSupabase(
            imageUrl,
            telegramUserId.toString()
          );
          photoUrls.push(supabaseUrl);
        } catch (error) {
          console.error(`Failed to transfer image ${imageUrl}:`, error);
          failedUploads.push(imageUrl);
        }
      }
    }

    // Prepare the document
    const document = {
      title,
      offeringType: category === 'venue' ? 'venue' : category,
      description,
      photos: photoUrls,
      createdAt,
      updatedAt: createdAt,
      status: 'active',
      telegramUserId: telegramUserId.toString(),
      dataType: 'userEntry'
    };

    // Insert into AstraDB
    const result = await collection.insertOne(document);

    // Return response with warning if some uploads failed
    return NextResponse.json({
      message: 'Resource created successfully',
      id: result.insertedId,
      photoUrls,
      warnings: failedUploads.length > 0 ? {
        failedUploads,
        message: 'Some images failed to upload'
      } : undefined
    }, { status: 201 });

  } catch (error) {
    console.error('Error creating resource:', error);
    return NextResponse.json(
      { 
        error: 'Failed to create resource',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
} 