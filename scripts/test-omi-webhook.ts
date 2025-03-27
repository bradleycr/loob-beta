import nodeFetch from 'node-fetch';

const TEST_UID = 'x0RI5hXOPiURkMhwqevp1isqKLo1';

const testMemory = {
  id: 0,
  created_at: "2024-03-27T23:59:45.910559+00:00",
  started_at: "2024-03-27T22:34:43.384323+00:00",
  finished_at: "2024-03-27T22:35:43.384323+00:00",
  transcript_segments: [
    {
      text: "This is a test memory from Omi.",
      speaker: "SPEAKER_00",
      speakerId: 0,
      is_user: false,
      start: 0.0,
      end: 3.5
    },
    {
      text: "Testing the webhook integration.",
      speaker: "SPEAKER_01",
      speakerId: 1,
      is_user: true,
      start: 3.5,
      end: 6.0
    }
  ],
  photos: [],
  structured: {
    title: "Test Webhook Integration",
    overview: "Testing the Omi webhook integration with Loob",
    emoji: "🧪",
    category: "test",
    action_items: [
      {
        description: "Verify webhook functionality",
        completed: false
      }
    ],
    events: []
  },
  apps_response: [
    {
      app_id: "test-app",
      content: "Test webhook response"
    }
  ],
  discarded: false
};

async function testWebhook() {
  try {
    console.log('Sending test webhook request...');
    console.log('Memory payload:', JSON.stringify(testMemory, null, 2));
    
    const response = await nodeFetch(`https://www.loob.club/api/omi-webhook?uid=${TEST_UID}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(testMemory),
    });

    const data = await response.json();
    console.log('Response:', JSON.stringify(data, null, 2));
  } catch (error) {
    console.error('Error testing webhook:', error);
  }
}

testWebhook(); 