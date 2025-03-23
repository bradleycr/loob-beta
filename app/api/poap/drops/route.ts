import { NextRequest, NextResponse } from 'next/server';
import { getPOAPEvents } from '@/lib/supabase/client';
import { poapService } from '@/lib/services/poapService';
import fs from 'fs';
import path from 'path';

/**
 * GET /api/poap/drops
 * Returns a list of available POAP drops
 */
export async function GET(req: NextRequest) {
  try {
    // First try to get drops from the database
    const dbEvents = await getPOAPEvents();
    
    // Then try to get drops from the config directory
    const configDrops: Array<{ id: string; name: string }> = [];
    
    try {
      const configDir = path.join(process.cwd(), 'config');
      if (fs.existsSync(configDir)) {
        const files = fs.readdirSync(configDir);
        
        for (const file of files) {
          if (file.endsWith('-poap.json')) {
            try {
              const filePath = path.join(configDir, file);
              const fileContent = fs.readFileSync(filePath, 'utf8');
              const config = JSON.parse(fileContent);
              
              if (config.eventId && config.name) {
                configDrops.push({
                  id: config.eventId,
                  name: config.name
                });
              }
            } catch (error) {
              console.error(`Error reading config file ${file}:`, error);
            }
          }
        }
      }
    } catch (error) {
      console.error('Error reading config directory:', error);
    }
    
    // Combine drops from database and config files, removing duplicates
    const allDrops = [...dbEvents];
    
    // Add config drops that don't exist in the database
    for (const configDrop of configDrops) {
      if (!allDrops.some(drop => drop.id === configDrop.id)) {
        allDrops.push(configDrop);
      }
    }
    
    // If we have no drops, add a mock drop for development
    if (allDrops.length === 0 && (process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test')) {
      allDrops.push({
        id: 'mock-event-id',
        name: 'Mock POAP Event'
      });
    }
    
    return NextResponse.json({
      success: true,
      data: {
        drops: allDrops
      }
    });
  } catch (error) {
    console.error('Error fetching POAP drops:', error);
    return NextResponse.json({
      success: false,
      message: 'Failed to fetch POAP drops'
    }, { status: 500 });
  }
} 