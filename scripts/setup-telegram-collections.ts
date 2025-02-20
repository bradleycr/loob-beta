import { getCollection } from '../lib/astraDB';

async function setupTelegramCollections() {
  console.log('Setting up Telegram collections...\n');

  try {
    // Create telegram_links collection
    console.log('Creating telegram_links collection...');
    const telegramLinks = await getCollection('telegram_links');
    
    // Test the collection by inserting and then removing a test document
    await telegramLinks.insertOne({
      _id: 'test',
      telegramUserId: 'test',
      createdAt: new Date().toISOString()
    });
    
    await telegramLinks.deleteOne({ _id: 'test' });
    console.log('✅ telegram_links collection created and tested');

    console.log('\n✅ All Telegram collections set up successfully!');
  } catch (error) {
    console.error('Error setting up collections:', error);
    process.exit(1);
  }
}

setupTelegramCollections(); 