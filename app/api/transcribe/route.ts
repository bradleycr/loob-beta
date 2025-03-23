import OpenAI from 'openai';
import { NextRequest, NextResponse } from 'next/server';
import { writeFile } from 'fs/promises';
import { join } from 'path';
import { tmpdir } from 'os';
import { v4 as uuidv4 } from 'uuid';

// Helper to get file extension from MIME type
function getFileExtension(mimeType: string): string {
  const mimeToExt: { [key: string]: string } = {
    'audio/webm': 'webm',
    'audio/mp4': 'm4a',
    'audio/mpeg': 'mp3',
    'audio/wav': 'wav',
    'audio/x-m4a': 'm4a',
    'audio/aac': 'aac',
    'audio/webm;codecs=opus': 'webm',
    'audio/ogg': 'ogg',
    'audio/ogg;codecs=opus': 'ogg',
    'video/mp4': 'm4a', // iOS sometimes sends this for audio
    'audio/mp4a-latm': 'm4a', // Another iOS format
    'audio/x-wav': 'wav',
    '': 'm4a' // For cases when iOS doesn't provide a MIME type
  };

  // Default to m4a for unknown types on iOS, webm otherwise
  const ext = mimeToExt[mimeType];
  if (!ext) {
    console.log(`⚠️ Unknown MIME type: ${mimeType}, attempting to infer format`);
    // If it contains "mp4" anywhere in the string, it's likely an mp4/m4a
    if (mimeType.includes('mp4')) return 'm4a';
    // Default to webm
    return 'webm';
  }
  return ext;
}

// Initialize OpenAI with error handling
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export async function POST(request: NextRequest) {
  console.log('🎤 Starting new transcription request...');

  try {
    // Validate OpenAI API key
    if (!process.env.OPENAI_API_KEY) {
      console.error('❌ OpenAI API key is missing');
      return NextResponse.json(
        { error: 'Server configuration error.' },
        { status: 500 }
      );
    }

    // Log request details for debugging
    const headers = Object.fromEntries(request.headers.entries());
    console.log('Request headers:', {
      ...headers,
      'content-type': request.headers.get('content-type')
    });

    const formData = await request.formData();
    const audioFile = formData.get('audio') as File;

    if (!audioFile) {
      console.error('❌ No audio file received in request');
      return NextResponse.json(
        { error: 'No audio file received.' },
        { status: 400 }
      );
    }

    // Enhanced file logging with detailed device information
    const userAgent = request.headers.get('user-agent') || 'unknown';
    const isIOS = /iPhone|iPad|iPod/.test(userAgent);
    
    const fileDetails = {
      name: audioFile.name || 'unnamed',
      size: audioFile.size,
      type: audioFile.type || (isIOS ? 'audio/mp4' : 'audio/webm'), // Default based on device
      lastModified: new Date(audioFile.lastModified).toISOString(),
      userAgent,
      isIOS
    };
    
    console.log('📦 Received audio file:', fileDetails);

    // Validate file size and type
    if (audioFile.size === 0) {
      console.error('❌ Empty audio file received');
      return NextResponse.json(
        { error: 'Audio file is empty.', details: fileDetails },
        { status: 400 }
      );
    }

    if (audioFile.size > 25 * 1024 * 1024) { // 25MB limit
      console.error('❌ File too large:', audioFile.size);
      return NextResponse.json(
        { error: 'Audio file too large (max 25MB).', details: fileDetails },
        { status: 400 }
      );
    }

    try {
      console.log('🎯 Starting transcription...');
      
      // Convert File to Blob with explicit type handling
      const arrayBuffer = await audioFile.arrayBuffer();
      
      // Validate minimum file size (36 bytes is too small for valid audio)
      if (arrayBuffer.byteLength < 1024) { // Minimum 1KB
        throw new Error('Audio file is too small to be valid');
      }

      // Determine MIME type based on file extension, content, and device
      let mimeType = audioFile.type || 'audio/webm';
      
      // For iOS devices, default to audio/mp4 if not specified
      if (isIOS && (!audioFile.type || audioFile.type === '')) {
        mimeType = 'audio/mp4';
        console.log('📱 iOS device detected, defaulting to audio/mp4');
      }
      
      // Override based on filename extension
      if (audioFile.name) {
        if (audioFile.name.endsWith('.webm')) {
          mimeType = 'audio/webm';
        } else if (audioFile.name.endsWith('.m4a') || audioFile.name.endsWith('.mp4')) {
          mimeType = 'audio/mp4';
        } else if (audioFile.name.endsWith('.mp3')) {
          mimeType = 'audio/mpeg';
        } else if (audioFile.name.endsWith('.wav')) {
          mimeType = 'audio/wav';
        } else if (isIOS && !audioFile.type) {
          // For iOS with no extension, assume m4a
          mimeType = 'audio/mp4';
        }
      }
      
      // Create a temporary file path
      const tempDir = tmpdir();
      const fileExtension = getFileExtension(mimeType);
      const tempPath = join(tempDir, `audio-${Date.now()}.${fileExtension}`);
      
      // Write the buffer to a temporary file
      await writeFile(tempPath, Buffer.from(arrayBuffer));
      
      // Log file details before sending to OpenAI
      console.log('Prepared file for OpenAI:', {
        path: tempPath,
        type: mimeType,
        extension: fileExtension,
        size: arrayBuffer.byteLength,
        isIOS
      });

      // Send the file from disk to OpenAI
      const transcription = await openai.audio.transcriptions.create({
        file: await import('fs').then(fs => fs.createReadStream(tempPath)),
        model: 'whisper-1',
        response_format: 'json',
        temperature: 0.3,
        language: 'en'
      });

      // Clean up temp file
      await import('fs/promises').then(fs => fs.unlink(tempPath).catch(() => {}));

      if (!transcription.text) {
        throw new Error('No transcription text received from OpenAI');
      }

      console.log('✅ Transcription successful:', {
        text: transcription.text,
        fileDetails
      });
      
      return NextResponse.json({ 
        transcription: transcription.text,
        fileDetails
      });
    } catch (error: any) {
      // Enhanced error logging
      console.error('❌ Transcription error:', {
        message: error.message,
        stack: error.stack,
        details: error,
        fileDetails,
        openaiError: error.response?.data || error.response || null
      });

      // More specific error messages
      let errorMessage = 'Error during transcription';
      let statusCode = 500;

      if (error.message.includes('API key')) {
        errorMessage = 'OpenAI API key error';
      } else if (error.message.includes('format') || error.message.includes('codec')) {
        errorMessage = 'Unsupported audio format';
        statusCode = 400;
      } else if (error.message.includes('empty file')) {
        errorMessage = 'Audio file is empty or corrupted';
        statusCode = 400;
      } else if (error.response?.status === 413) {
        errorMessage = 'File too large for processing';
        statusCode = 413;
      }

      return NextResponse.json(
        { 
          error: errorMessage, 
          details: error.message,
          fileDetails,
          openaiError: error.response?.data || null,
          stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
        },
        { status: statusCode }
      );
    }
  } catch (error: any) {
    console.error('❌ Request handling error:', {
      message: error.message,
      stack: error.stack,
      details: error
    });
    return NextResponse.json(
      { 
        error: 'Error processing request', 
        details: error.message,
        stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
      },
      { status: 500 }
    );
  }
} 