import OpenAI from 'openai';

interface ParsedResource {
  title: string;
  description: string;
  offeringType: 'venue' | 'gear' | 'talent';
  tags: string[];
}

const PARSE_PROMPT = `You are a helpful assistant that extracts structured information about resources from user descriptions.
Your task is to parse the input and extract information for the Loobrary.
You MUST respond with ONLY a valid JSON object in this exact format:

{
  "title": "brief, clear title extracted from description",
  "description": "cleaned up, well-formatted description",
  "offeringType": "venue" | "gear" | "talent",
  "tags": ["tag1", "tag2"]
}

Guidelines:
- If the input is unclear, intelligently interpret the most likely resource type
- Clean up and format the description to be clear and professional
- Extract a concise title from the description if none is explicitly stated
- Limit to 5 most relevant tags
- Choose the most appropriate offeringType based on context
- Format as valid JSON only, no other text or explanation

Example input: "I have a microphone and some speakers"
Example response: {"title":"Audio Equipment Set","description":"Professional microphone and speaker system available for use.","offeringType":"gear","tags":["audio","microphone","speakers"]}`;

export async function parseResourceDescription(
  transcription: string
): Promise<ParsedResource> {
  if (!transcription || typeof transcription !== 'string') {
    console.error('Invalid transcription input:', transcription);
    return createDefaultResource('Invalid input');
  }

  try {
    // Clean up transcription
    const cleanedTranscription = transcription.trim();
    if (cleanedTranscription.length === 0) {
      return createDefaultResource('Empty transcription');
    }

    // Log the request for debugging
    console.log('Parsing resource description:', {
      transcriptionLength: cleanedTranscription.length,
      preview: cleanedTranscription.substring(0, 100) + '...'
    });

    // Use the existing chat API
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messages: [
          { role: 'system', content: PARSE_PROMPT },
          { role: 'user', content: cleanedTranscription }
        ]
      })
    });

    if (!response.ok) {
      console.error('Parse API error:', {
        status: response.status,
        statusText: response.statusText
      });
      throw new Error('Failed to parse resource description');
    }

    const result = await response.json();
    let jsonStr = result.content || result.choices?.[0]?.message?.content || '';

    // Log the raw response for debugging
    console.log('Parse API response:', {
      hasContent: !!result.content,
      hasChoices: !!result.choices,
      responseLength: jsonStr.length
    });

    // More robust JSON extraction
    const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      console.warn('No JSON found in response:', jsonStr);
      return createDefaultResource(cleanedTranscription);
    }

    try {
      const parsedResult = JSON.parse(jsonMatch[0]) as ParsedResource;
      const validatedResource = validateAndCleanResource(parsedResult, cleanedTranscription);

      // Log the final parsed resource
      console.log('Successfully parsed resource:', {
        title: validatedResource.title,
        offeringType: validatedResource.offeringType,
        descriptionLength: validatedResource.description.length,
        numTags: validatedResource.tags.length
      });

      return validatedResource;
    } catch (parseError) {
      console.error('Error parsing JSON:', parseError, 'Raw response:', jsonStr);
      return createDefaultResource(cleanedTranscription);
    }
  } catch (error) {
    console.error('Error in parseResourceDescription:', error);
    return createDefaultResource(transcription);
  }
}

function validateAndCleanResource(
  resource: Partial<ParsedResource>, 
  fallbackText: string
): ParsedResource {
  // Ensure title is not too long
  const title = resource.title?.trim() || createDefaultTitle(fallbackText);
  const cleanedTitle = title.length > 100 ? title.substring(0, 97) + '...' : title;

  // Ensure description is not empty
  const description = resource.description?.trim() || fallbackText;

  // Validate offering type
  const offeringType = ['venue', 'gear', 'talent'].includes(resource.offeringType || '') 
    ? resource.offeringType as 'venue' | 'gear' | 'talent'
    : inferOfferingType(fallbackText);

  // Clean and validate tags
  const tags = (resource.tags || [])
    .filter(tag => typeof tag === 'string' && tag.trim())
    .map(tag => tag.trim().toLowerCase())
    .filter((tag, index, self) => self.indexOf(tag) === index) // Remove duplicates
    .slice(0, 5);

  return {
    title: cleanedTitle,
    description,
    offeringType,
    tags
  };
}

function createDefaultTitle(text: string): string {
  return text
    .split(' ')
    .slice(0, 5)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
    .trim();
}

function createDefaultResource(text: string): ParsedResource {
  return {
    title: createDefaultTitle(text),
    description: text,
    offeringType: inferOfferingType(text),
    tags: []
  };
}

export function inferOfferingType(text: string): 'venue' | 'gear' | 'talent' {
  const lowerText = text.toLowerCase();
  
  // More comprehensive keyword matching for better inference
  const venueKeywords = /(space|room|venue|location|place|area|studio|stage|hall|theater|club|cafe|restaurant|gallery|warehouse)/i;
  const gearKeywords = /(equipment|gear|device|tool|instrument|mic|camera|console|mixer|amp|amplifier|speaker|light|software|hardware|computer|laptop|machine)/i;
  const talentKeywords = /(skill|talent|artist|performer|musician|expert|service|teach|consult|design|create|produce|engineer|mix|master|record|photograph|video|edit)/i;
  
  // Count matches for each category for better accuracy
  let scores = {
    venue: (text.match(venueKeywords) || []).length,
    gear: (text.match(gearKeywords) || []).length,
    talent: (text.match(talentKeywords) || []).length
  };

  // Return the category with highest score, defaulting to venue if no clear match
  const maxScore = Math.max(scores.venue, scores.gear, scores.talent);
  if (maxScore === 0) return 'venue';
  
  if (scores.venue === maxScore) return 'venue';
  if (scores.gear === maxScore) return 'gear';
  return 'talent';
} 