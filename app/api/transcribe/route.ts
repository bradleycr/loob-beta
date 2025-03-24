import OpenAI from 'openai';
import { NextRequest, NextResponse } from 'next/server';
import { writeFile } from 'fs/promises';
import { join } from 'path';
import { tmpdir } from 'os';
import { v4 as uuidv4 } from 'uuid';
import { getFileExtension } from './fileUtils';
import fs from 'fs';
import os from 'os';
import path from 'path';

// Constants
const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25MB - OpenAI API limit
const OPENAI_TIMEOUT = 60000; // Increase to 60 seconds timeout for OpenAI API call
const DEFAULT_MODEL = 'whisper-1'; // Use original whisper model for reliability

// Environment variable to control which model to use
const USE_ORIGINAL_WHISPER = process.env.USE_ORIGINAL_WHISPER === 'true';

// Helper to get file extension from MIME type
function selectWhisperModel(fileSize: number, isIOS: boolean, isMobileDevice: boolean, preferredModel?: string): string {
  // If user specified a model and it's valid, use that
  if (preferredModel) {
    const validModels = ['whisper-1', 'gpt-4o-mini-transcribe', 'gpt-4o-transcribe'];
    if (validModels.includes(preferredModel)) {
      console.log(`Using user-specified model: ${preferredModel}`);
      return preferredModel;
    }
  }
  
  // Default to whisper-1 for compatibility if we're not sure about GPT-4o support
  // GPT-4o models are newer and may not be available in all regions/deployments
  if (USE_ORIGINAL_WHISPER) {
    console.log('Using original whisper-1 model based on environment setting');
    return 'whisper-1';
  }

  // For larger files, use the original whisper-1 which handles longer audio well
  if (fileSize > 15 * 1024 * 1024) {
    console.log('Using whisper-1 for large file');
    return 'whisper-1';
  } 
  
  // Special handling for iOS - iOS has had issues with some models
  if (isIOS) {
    console.log('Using whisper-1 for iOS device');
    return 'whisper-1'; // More reliable on iOS
  }
  
  // Try to use the newer models for better quality when available
  try {
    // Check if we have the OPENAI_API_VERSION environment variable
    // GPT-4o models require API version 2023-05-15 or later
    const apiVersion = process.env.OPENAI_API_VERSION || '';
    const versionParts = apiVersion.split('-').map(Number);
    
    // If we have a valid version that supports GPT-4o models
    if (versionParts.length === 3 && 
        ((versionParts[0] >= 2023 && versionParts[1] >= 5 && versionParts[2] >= 15) || 
         versionParts[0] > 2023)) {
      
      if (isMobileDevice) {
        console.log('Using gpt-4o-mini-transcribe for mobile device');
        return 'gpt-4o-mini-transcribe'; // Faster, more efficient for mobile
      } else {
        console.log('Using gpt-4o-transcribe for desktop device');
        return 'gpt-4o-transcribe'; // Best quality for desktop
      }
    }
  } catch (e) {
    console.warn('Error checking API version, falling back to whisper-1:', e);
  }
  
  // Fallback to the original Whisper model for maximum compatibility
  console.log('Using whisper-1 as fallback for maximum compatibility');
  return 'whisper-1';
}

export async function POST(req: NextRequest) {
  console.log('🎤 Starting new transcription request...');
  
  // Track processing time for debugging
  const startTime = Date.now();
  
  try {
    // Get OpenAI API key
    const openAIKey = process.env.OPENAI_API_KEY;
    if (!openAIKey) {
      console.error('❌ OpenAI API key is not configured');
      return NextResponse.json({ error: 'OpenAI API key is not configured' }, { status: 500 });
    }
    
    // Parse form data
    const formData = await req.formData();
    const audioFile = formData.get('audio') as File;
    
    // Get session metadata
    const sessionId = formData.get('sessionId') as string || `session-${Date.now()}`;
    const deviceInfo = formData.get('deviceInfo') as string || 'unknown';
    const mimeType = formData.get('mimeType') as string || '';
    const fileSize = formData.get('fileSize') as string || '0';
    
    // Handle user agent detection
    const userAgent = req.headers.get('user-agent') || 'unknown';
    const isIOS = /iPhone|iPad|iPod/.test(userAgent);
    const isMobileDevice = /Mobile|Android|webOS/.test(userAgent);
    
    if (!audioFile) {
      console.error('❌ No audio file received');
      return NextResponse.json({ error: 'No audio file received' }, { status: 400 });
    }
    
    // If file is empty or too small
    if (audioFile.size < 100) {
      console.error('❌ File is empty or too small:', audioFile.size, 'bytes');
      return NextResponse.json({ error: 'The audio file is empty or too small to process' }, { status: 400 });
    }
    
    // Log file details
    console.log('📦 Received audio file:', {
      name: audioFile.name,
      size: audioFile.size,
      type: audioFile.type || (mimeType || 'unknown'),
      lastModified: new Date(audioFile.lastModified).toISOString(),
      userAgent,
      isIOS, 
      isMobileDevice,
      sessionId,
      deviceInfo,
      clientProvidedMimeType: mimeType || 'none'
    });
    
    // Check file size
    if (audioFile.size > MAX_FILE_SIZE) {
      console.error(`❌ File too large: ${audioFile.size} bytes`);
      return NextResponse.json({ 
        error: `File too large. Maximum size is ${MAX_FILE_SIZE / (1024 * 1024)}MB.`
      }, { status: 413 });
    }
    
    // Enhance file extension detection with better format detection
    let fileType = audioFile.type || mimeType || '';
    
    // For empty or unknown types, try to detect from file name
    if (!fileType || fileType === 'application/octet-stream') {
      if (audioFile.name) {
        const nameParts = audioFile.name.split('.');
        if (nameParts.length > 1) {
          const ext = nameParts.pop()?.toLowerCase();
          if (ext === 'webm') fileType = 'audio/webm';
          else if (ext === 'm4a') fileType = 'audio/mp4';
          else if (ext === 'mp3') fileType = 'audio/mpeg';
          else if (ext === 'wav') fileType = 'audio/wav';
          else if (ext === 'ogg') fileType = 'audio/ogg';
          
          console.log(`Inferred file type ${fileType} from filename extension`);
        }
      }
    }
    
    // Still no type? Use device info to determine
    if (!fileType || fileType === 'application/octet-stream') {
      if (isIOS) {
        fileType = 'audio/mp4';
        console.log('Defaulting to audio/mp4 for iOS device with unknown type');
      } else if (isMobileDevice) {
        fileType = 'audio/webm';
        console.log('Defaulting to audio/webm for mobile device with unknown type');
      } else {
        fileType = 'audio/webm';
        console.log('Defaulting to audio/webm for unknown type');
      }
    }
    
    // Get file extension from determined type
    let extension = getFileExtension(fileType);
    const tempFilePath = path.join(os.tmpdir(), `${uuidv4()}.${extension}`);
    
    // Write file to disk
    try {
      const buffer = Buffer.from(await audioFile.arrayBuffer());
      
      // Sanity check the buffer
      if (buffer.length === 0) {
        console.error('❌ Empty buffer received');
        return NextResponse.json({ error: 'Empty audio file' }, { status: 400 });
      }
      
      fs.writeFileSync(tempFilePath, buffer);
      
      // Verify the file was written
      const statsAfterWrite = fs.statSync(tempFilePath);
      if (statsAfterWrite.size === 0) {
        console.error('❌ File was written but is empty');
        return NextResponse.json({ error: 'Failed to process audio file (empty file)' }, { status: 500 });
      }
      
      console.log(`✅ File written to disk: ${tempFilePath} (${statsAfterWrite.size} bytes)`);
    } catch (writeError) {
      console.error('❌ Failed to write file:', writeError);
      return NextResponse.json({ 
        error: 'Failed to process audio file',
        details: writeError instanceof Error ? writeError.message : 'Unknown error'
      }, { status: 500 });
    }
    
    console.log('🎯 Starting transcription...');
    
    // Select whisper model
    const whisperModel = selectWhisperModel(
      audioFile.size, 
      isIOS, 
      isMobileDevice
    );
    
    // Log file preparation details
    console.log('Prepared file for OpenAI:', {
      path: tempFilePath,
      type: fileType,
      extension,
      size: audioFile.size,
      sizeInMB: (audioFile.size / (1024 * 1024)).toFixed(2) + ' MB',
      isIOS,
      isMobileDevice,
      model: whisperModel,
      sessionId
    });
    
    try {
      // Calculate a timeout based on file size
      // Base timeout is 60 seconds + 15 second per MB
      const fileTimeoutMs = Math.min(
        180000, // Cap at 3 minutes max
        OPENAI_TIMEOUT + ((audioFile.size / (1024 * 1024)) * 15000)
      );
      
      // Ensure the timeout is an integer
      const timeoutInteger = Math.floor(fileTimeoutMs);
      
      console.log(`Setting OpenAI request timeout to ${Math.round(fileTimeoutMs/1000)} seconds`);
      
      // Create an OpenAI API client
      const openai = new OpenAI({
        apiKey: openAIKey,
        timeout: OPENAI_TIMEOUT,
        maxRetries: 2
      });
      
      // Basic transcription options
      const transcriptionOptions: any = {
        model: whisperModel,
        file: fs.createReadStream(tempFilePath),
        response_format: 'json'
      };
      
      // For mobile devices, explicitly set content format
      if (isMobileDevice) {
        try {
          // Ensure file has proper format hint for Whisper
          const isMP3 = fileType.includes('mp3');
          const isM4A = fileType.includes('m4a') || fileType.includes('mp4');
          const isWAV = fileType.includes('wav');
          const isWEBM = fileType.includes('webm');
          
          // Add specific format hints for Whisper API
          if (isMP3) transcriptionOptions.content_type = 'audio/mp3';
          else if (isM4A || isIOS) transcriptionOptions.content_type = 'audio/mp4';
          else if (isWAV) transcriptionOptions.content_type = 'audio/wav';
          else if (isWEBM) transcriptionOptions.content_type = 'audio/webm';
          
          console.log(`Adding content_type hint for Whisper API: ${transcriptionOptions.content_type}`);
        } catch (e) {
          console.warn('Error adding content type hint:', e);
        }
      }
      
      try {
        // Direct API call, relying on the client's built-in timeout mechanism
        const response = await openai.audio.transcriptions.create(transcriptionOptions);
        const transcription = response.text;
        
        // Clean up temp file
        try {
          fs.unlinkSync(tempFilePath);
          console.log('✅ Temp file cleaned up');
        } catch (e) {
          console.warn('Failed to clean up temp file:', e);
        }
        
        // Calculate processing time
        const processingTime = Date.now() - startTime;
        console.log(`✅ Transcription successful in ${processingTime/1000}s: ${transcription.substring(0, 50)}...`);
        
        return NextResponse.json({ 
          transcription,
          meta: {
            processingTimeMs: processingTime,
            model: whisperModel,
            fileSize: audioFile.size
          }
        });
      } catch (error: any) {
        // Clean up temp file on error
        try {
          if (fs.existsSync(tempFilePath)) {
            fs.unlinkSync(tempFilePath);
            console.log('✅ Temp file cleaned up after error');
          }
        } catch (e) {
          // Ignore cleanup errors
          console.warn('Failed to clean up temp file after error:', e);
        }
        
        console.error('❌ Transcription error:', error);
        
        // Special handling for OpenAI quota errors
        if (error.message?.includes('quota') || 
            error.message?.includes('429') || 
            (error.response?.status === 429) ||
            (error.code === 'insufficient_quota')) {
          
          console.error('OpenAI API quota has been exceeded');
          
          return NextResponse.json({
            error: 'The transcription service is currently unavailable due to usage limits. Please try typing your message instead.',
            details: 'OpenAI API quota exceeded. Please check billing details.',
            isQuotaError: true
          }, { status: 429 });
        }
        
        // Handle OpenAI API errors
        if (error.response) {
          // OpenAI API error
          return NextResponse.json({
            error: `OpenAI API error: ${error.response.status} - ${error.response.data?.error?.message || 'Unknown error'}`,
            details: error.response.data
          }, { status: error.response.status || 500 });
        } else if (error.message && error.message.includes('timed out')) {
          // Timeout error
          return NextResponse.json({ 
            error: 'Transcription request timed out. Please try with a shorter audio clip.',
            details: error.message
          }, { status: 408 });
        } else {
          // Generic error
          return NextResponse.json({ 
            error: `Transcription failed: ${error.message || 'Unknown error'}`,
            details: {
              message: error.message,
              fileDetails: {
                name: audioFile.name,
                size: audioFile.size,
                type: audioFile.type || 'unknown',
                mimeType: mimeType || 'not provided',
                extension,
                lastModified: new Date(audioFile.lastModified).toISOString(),
                userAgent,
                isIOS,
                isMobileDevice,
                sessionId
              },
              openaiError: error.response?.data || null
            }
          }, { status: 500 });
        }
      }
    } catch (error: any) {
      console.error('❌ Server error:', error);
      return NextResponse.json({ 
        error: `Server error: ${error.message || 'Unknown error'}` 
      }, { status: 500 });
    }
  } catch (error: any) {
    console.error('❌ Server error:', error);
    return NextResponse.json({ 
      error: `Server error: ${error.message || 'Unknown error'}` 
    }, { status: 500 });
  }
} 