import { NextResponse } from 'next/server';
import { getCollection } from '../../../lib/astraDB';
import { supabase } from '../../../lib/supabase/client';

// Helper function to download and upload image from Telegram to Supabase
async function transferImageToSupabase(telegramUrl: string, userId: string): Promise<string> {
  try {
    // Download image from Telegram
    const response = await fetch(telegramUrl);
    if (!response.ok) throw new Error('Failed to download image from Telegram');
    const buffer = await response.arrayBuffer();
    
    // Upload to Supabase
    const fileName = `telegram-${Date.now()}-${Math.random().toString(36).substring(7)}.jpg`;
    const { data, error } = await supabase.storage
      .from('entry-photos')
      .upload(`${userId}/${fileName}`, buffer, {
        contentType: 'image/jpeg',
        upsert: false
      });

    if (error) throw error;

    // Get public URL
    const { data: urlData } = supabase.storage
      .from('entry-photos')
      .getPublicUrl(`${userId}/${fileName}`);

    return urlData.publicUrl;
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
    if (images && images.length > 0) {
      for (const imageUrl of images) {
        const supabaseUrl = await transferImageToSupabase(
          imageUrl,
          telegramUserId.toString()
        );
        photoUrls.push(supabaseUrl);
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

    return NextResponse.json({
      message: 'Resource created successfully',
      id: result.insertedId
    }, { status: 201 });

  } catch (error) {
    console.error('Error creating resource:', error);
    return NextResponse.json(
      { error: 'Failed to create resource' },
      { status: 500 }
    );
  }
} 