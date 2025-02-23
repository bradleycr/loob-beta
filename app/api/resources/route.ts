import { NextResponse } from 'next/server';
import { AstraDB } from "@datastax/astra-db-ts";

// Initialize AstraDB
const astraDb = new AstraDB(
  process.env.ASTRA_DB_APPLICATION_TOKEN!,
  process.env.ASTRA_DB_ENDPOINT!,
  process.env.ASTRA_DB_NAMESPACE!
);

async function getCollection(name: string) {
  try {
    return await astraDb.collection(name);
  } catch (error) {
    console.error(`Error accessing ${name} collection:`, error);
    throw new Error('Database connection failed');
  }
}

// Function to transfer image from Telegram to Supabase
async function transferImageToSupabase(fileId: string, userId: string): Promise<string> {
  try {
    // 1. Get file path from Telegram
    const getFileResponse = await fetch(
      `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/getFile?file_id=${fileId}`
    );
    
    if (!getFileResponse.ok) {
      throw new Error('Failed to get file info from Telegram');
    }

    const fileInfo = await getFileResponse.json();
    const filePath = fileInfo.result.file_path;

    // 2. Download file from Telegram
    const fileUrl = `https://api.telegram.org/file/bot${process.env.TELEGRAM_BOT_TOKEN}/${filePath}`;
    const fileResponse = await fetch(fileUrl);
    
    if (!fileResponse.ok) {
      throw new Error('Failed to download file from Telegram');
    }

    const fileBlob = await fileResponse.blob();

    // 3. Upload to Supabase
    const timestamp = Date.now();
    const fileName = `telegram_${userId}_${timestamp}.${filePath.split('.').pop()}`;
    const supabaseUrl = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/entry-photos/${fileName}`;
    
    const uploadResponse = await fetch(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/entry-photos/${fileName}`,
      {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${process.env.SUPABASE_SERVICE_KEY}`,
          'Content-Type': fileBlob.type
        },
        body: fileBlob
      }
    );

    if (!uploadResponse.ok) {
      throw new Error('Failed to upload to Supabase');
    }

    return supabaseUrl;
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
      description,
      offeringType,
      photos,
      telegramUserId,
      createdBy,
      creatorPseudonym,
      pseudonym,
      email,
      phone
    } = body;

    // Validate required fields
    if (!title || !offeringType || !description || !createdBy) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    // Get the collection
    const collection = await getCollection('library');

    // Process photos if any
    const photoUrls: string[] = [];
    const failedUploads: string[] = [];
    
    if (photos && photos.length > 0) {
      for (const fileId of photos) {
        try {
          const supabaseUrl = await transferImageToSupabase(
            fileId,
            createdBy
          );
          photoUrls.push(supabaseUrl);
        } catch (error) {
          console.error(`Failed to transfer image ${fileId}:`, error);
          failedUploads.push(fileId);
        }
      }
    }

    // Prepare the document
    const document = {
      dataType: 'userEntry',
      title,
      offeringType,
      description,
      photos: photoUrls,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'active',
      createdBy,
      creatorPseudonym,
      pseudonym,
      email,
      phone,
      telegramUserId: telegramUserId?.toString()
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
      { error: 'Failed to create resource' },
      { status: 500 }
    );
  }
} 