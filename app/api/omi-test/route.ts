import { NextResponse } from 'next/server';
import { astraDb } from '@/lib/astraDB';
import OpenAI from "openai";

// Initialize OpenAI
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

/**
 * Test endpoint to verify Omi integration setup
 */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get('userId');
    
    if (!userId) {
      return NextResponse.json({ 
        success: false, 
        error: 'User ID is required' 
      }, { status: 400 });
    }

    // Test 1: Check if user exists
    const usersCollection = await astraDb.collection("usersandloobricates");
    const user = await usersCollection.findOne({ 
      _id: userId,
      dataType: 'userAccount'
    });

    if (!user) {
      return NextResponse.json({ 
        success: false, 
        error: 'User not found' 
      }, { status: 404 });
    }

    // Test 2: Check OpenAI connection
    let openaiTest = false;
    try {
      const testCompletion = await openai.chat.completions.create({
        model: "gpt-3.5-turbo",
        messages: [{ role: "user", content: "Test message" }],
        max_tokens: 5
      });
      openaiTest = true;
    } catch (error) {
      console.error('OpenAI test failed:', error);
    }

    // Test 3: Check embeddings
    let embeddingsTest = false;
    try {
      const embeddingResponse = await openai.embeddings.create({
        model: "text-embedding-3-small",
        input: "Test embedding"
      });
      embeddingsTest = true;
    } catch (error) {
      console.error('Embeddings test failed:', error);
    }

    // Test 4: Check messages collection
    let messagesTest = false;
    try {
      const messagesCollection = await astraDb.collection("messages");
      await messagesCollection.findOne({ userId });
      messagesTest = true;
    } catch (error) {
      console.error('Messages collection test failed:', error);
    }

    // Test 5: Check Omi devices
    const omiDevices = user.omiDevices || [];
    const hasOmiDevices = omiDevices.length > 0;

    // Test 6: Check recent memories
    let recentMemories = [];
    if (messagesTest) {
      const messagesCollection = await astraDb.collection("messages");
      recentMemories = await messagesCollection.find({
        userId,
        type: "omi_memory"
      })
      .sort({ createdAt: -1 })
      .limit(5)
      .toArray();
    }

    // Return comprehensive test results
    return NextResponse.json({
      success: true,
      tests: {
        userExists: true,
        openaiConnection: openaiTest,
        embeddings: embeddingsTest,
        messagesCollection: messagesTest,
        hasOmiDevices
      },
      user: {
        id: user._id,
        omiDevices,
        hasActiveCompanion: !!user.activeCompanion
      },
      recentMemories: recentMemories.map(m => ({
        id: m._id,
        title: m.analysis?.title,
        createdAt: m.createdAt,
        hasEmbedding: !!m.$vector,
        hasAnalysis: !!m.analysis
      }))
    });
  } catch (error) {
    console.error('Error running Omi integration tests:', error);
    return NextResponse.json(
      { 
        success: false,
        error: 'Failed to run integration tests' 
      },
      { status: 500 }
    );
  }
}

/**
 * Test endpoint to simulate an Omi memory
 */
export async function POST(req: Request) {
  try {
    const { userId, testMemory } = await req.json();
    
    if (!userId) {
      return NextResponse.json({ 
        success: false, 
        error: 'User ID is required' 
      }, { status: 400 });
    }

    // Verify user exists
    const usersCollection = await astraDb.collection("usersandloobricates");
    const user = await usersCollection.findOne({ 
      _id: userId,
      dataType: 'userAccount'
    });

    if (!user) {
      return NextResponse.json({ 
        success: false, 
        error: 'User not found' 
      }, { status: 404 });
    }

    // Create a test memory
    const testMemoryData = {
      device_id: "test-device-id",
      id: "test-memory-" + Date.now(),
      created_at: new Date().toISOString(),
      started_at: new Date(Date.now() - 5 * 60 * 1000).toISOString(), // 5 minutes ago
      finished_at: new Date().toISOString(),
      transcript_segments: [
        { 
          text: testMemory || "This is a test memory from the Omi integration test.",
          speaker: "Test User"
        }
      ]
    };

    // Process the memory using the webhook logic
    const messagesCollection = await astraDb.collection("messages");
    
    // Get embedding
    const embeddingResponse = await openai.embeddings.create({
      model: "text-embedding-3-small",
      input: testMemoryData.transcript_segments[0].text
    });

    // Analyze content
    const analysisCompletion = await openai.chat.completions.create({
      model: "gpt-3.5-turbo",
      messages: [
        {
          role: "system",
          content: `You are an AI that analyzes text and extracts key information.
          Extract the following from the text:
          1. A short title that summarizes the content
          2. A list of topics mentioned
          3. The overall mood or sentiment
          4. Any action items or tasks mentioned
          
          Format your response as JSON with the following structure:
          {
            "title": "Short title",
            "topics": ["topic1", "topic2"],
            "mood": "overall mood",
            "actionItems": ["action item 1", "action item 2"]
          }`
        },
        {
          role: "user",
          content: testMemoryData.transcript_segments[0].text
        }
      ],
      temperature: 0.5,
    });

    const analysisText = analysisCompletion.choices[0].message.content || '{}';
    const analysis = JSON.parse(analysisText);

    // Create the message document
    const messageDocument = {
      _id: "test-" + Date.now(),
      userId,
      sessionId: userId,
      role: "user",
      content: testMemoryData.transcript_segments[0].text,
      length: testMemoryData.transcript_segments[0].text.length,
      createdAt: new Date(testMemoryData.created_at).toISOString(),
      type: "omi_memory",
      pseudonym: "Test User",
      $vector: embeddingResponse.data[0].embedding,
      analysis: {
        title: analysis.title || "Test Memory",
        mood: analysis.mood || null,
        topics: analysis.topics || [],
        actionItems: analysis.actionItems || [],
        sentiment: null,
        emoji: "🧪"
      },
      metadata: {
        source: "test",
        version: "1.0",
        hasEmbedding: true,
        linkedToUser: userId,
        formatVersion: "v2",
        hasSpeakers: true,
        omiDeviceId: "test-device-id",
        originalData: testMemoryData
      }
    };

    // Save to database
    await messagesCollection.insertOne(messageDocument);

    return NextResponse.json({
      success: true,
      message: "Test memory created successfully",
      memory: messageDocument
    });
  } catch (error) {
    console.error('Error creating test memory:', error);
    return NextResponse.json(
      { 
        success: false,
        error: 'Failed to create test memory' 
      },
      { status: 500 }
    );
  }
} 