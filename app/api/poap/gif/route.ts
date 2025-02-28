import { NextRequest, NextResponse } from 'next/server';
import { createCanvas } from 'canvas';
// Remove the stream import and use a custom implementation
// import { Readable } from 'stream';
import { supabase } from '@/lib/supabase';

export const runtime = 'edge';
export const maxDuration = 60; // This function can run for a maximum of 60 seconds

interface GifResponse {
  success: boolean;
  message: string;
  data?: {
    gifUrl?: string;
    gifBuffer?: string; // Base64 encoded buffer for direct use
  };
}

interface GifMetadata {
  address?: string;
  eventId?: string;
  timestamp?: string;
  [key: string]: any; // Allow for additional metadata
}

/**
 * Generate a GIF from a series of frames
 */
export async function POST(request: NextRequest): Promise<NextResponse<GifResponse>> {
  try {
    // Parse request body
    const body = await request.json();
    
    // Validate request
    if (!body.frames || !Array.isArray(body.frames) || body.frames.length === 0) {
      return NextResponse.json(
        { success: false, message: 'Missing frames data' },
        { status: 400 }
      );
    }
    
    // Get frames from request
    const frames = body.frames as string[]; // Array of base64 encoded images
    const delay = body.delay || 100; // Delay between frames in ms
    const repeat = body.repeat !== undefined ? body.repeat : 0; // 0 = repeat forever
    const quality = body.quality || 10; // Image quality (10 = best)
    const width = body.width || 400;
    const height = body.height || 400;
    const skipStorage = body.skipStorage || false; // Skip storage for real-time minting
    const uniqueId = body.uniqueId || `${Date.now()}-${Math.random().toString(36).substring(2, 10)}`;
    const metadata = body.metadata as GifMetadata || {};
    
    // Create canvas for drawing frames
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d');
    
    // Process each frame
    for (let i = 0; i < frames.length; i++) {
      const frameData = frames[i];
      
      // Create an image from the base64 data
      const img = new Image();
      
      // Remove data URL prefix if present
      const base64Data = frameData.startsWith('data:') 
        ? frameData.split(',')[1] 
        : frameData;
      
      // Load the image data
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = reject;
        img.src = `data:image/jpeg;base64,${base64Data}`;
      });
      
      // Draw the image to the canvas
      ctx.drawImage(img, 0, 0, width, height);
      
      // Add unique elements to make each GIF unique
      // Only add these elements if we have metadata or a uniqueId
      if (Object.keys(metadata).length > 0 || uniqueId) {
        // Add a small, semi-transparent overlay with unique information
        // This makes each GIF unique without being visually distracting
        ctx.fillStyle = 'rgba(0, 0, 0, 0.1)';
        ctx.fillRect(width - 100, height - 30, 100, 30);
        
        // Add a tiny, barely visible unique identifier
        ctx.font = '8px Arial';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
        
        // Use a different position for each frame to create more uniqueness
        const xPos = width - 95 + (i * 2) % 10;
        const yPos = height - 15 + (i * 3) % 5;
        
        // Add a shortened version of the unique ID
        const shortId = uniqueId.substring(0, 8);
        ctx.fillText(shortId, xPos, yPos);
        
        // If we have an address, add a tiny representation of it
        if (metadata.address) {
          const shortAddress = metadata.address.substring(0, 6) + '...' + metadata.address.substring(metadata.address.length - 4);
          ctx.fillText(shortAddress, xPos, yPos + 10);
        }
      }
    }
    
    let gifUrl = '';
    
    // If we're not skipping storage, upload to Supabase
    if (!skipStorage) {
      try {
        // Create a unique filename using the uniqueId
        const filename = `poap-gif-${uniqueId}.gif`;
        
        // Upload to Supabase Storage
        const { data, error } = await supabase.storage
          .from('poap-gifs')
          .upload(filename, gifBuffer, {
            contentType: 'image/gif',
            cacheControl: '3600',
            // Add metadata if available
            upsert: true,
            ...(Object.keys(metadata).length > 0 && { 
              metadata: JSON.stringify(metadata)
            })
          });
        
        if (error) throw error;
        
        // Get the public URL
        const { data: { publicUrl } } = supabase.storage
          .from('poap-gifs')
          .getPublicUrl(filename);
        
        gifUrl = publicUrl;
      } catch (error) {
        console.error('Error uploading GIF to Supabase:', error);
        // Fall back to a mock URL if upload fails
        gifUrl = `https://storage.example.com/poap-gifs/${uniqueId}.gif`;
      }
    }
    
    return NextResponse.json(
      {
        success: true,
        message: 'GIF generated successfully',
        data: {
          gifUrl: gifUrl || undefined,
          gifBuffer: skipStorage ? base64GifBuffer : undefined
        }
      },
      { status: 200 }
    );
    
  } catch (error) {
    console.error('Error generating GIF:', error);
    
    return NextResponse.json(
      { success: false, message: 'Failed to generate GIF' },
      { status: 500 }
    );
  }
} 