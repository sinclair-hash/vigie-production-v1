const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const KEYWORDS = ['kilang', 'pekerja', 'gaji', 'overtime', 'passport'];

function simulateAITriage(text) {
  const foundKeywords = KEYWORDS.filter(k => text.toLowerCase().includes(k));
  
  if (foundKeywords.length === 0) {
    return { score: 0.1, category: "Unrelated", summary: "No relevant labor keywords found." };
  } else if (foundKeywords.length === 1) {
    return { score: 0.4, category: "Low Relevance", summary: `Mentions ${foundKeywords[0]} but lacks context.` };
  } else {
    return { score: 0.85, category: "Labor Violation Risk", summary: `High risk post mentioning multiple indicators: ${foundKeywords.join(', ')}.` };
  }
}

async function insertMockData(nodeId) {
  console.log(`Starting mock scanner since Telegram was blocked by timeout...`);

  const mockMessages = [
    { text: "Pekerja kilang di Johor mengadu tiada bayaran overtime bulan lepas.", timestamp: new Date().toISOString() },
    { text: "Passport ditahan oleh majikan, kami tidak boleh pulang.", timestamp: new Date().toISOString() },
    { text: "Selamat pagi semua, hari ini cuaca baik.", timestamp: new Date().toISOString() }
  ];

  console.log(`Evaluating ${mockMessages.length} mock messages`);
  
  for (const msg of mockMessages) {
    const containsKeyword = KEYWORDS.some(keyword => msg.text.toLowerCase().includes(keyword));
    
    if (containsKeyword) {
      const triage = simulateAITriage(msg.text);
      if (triage.score >= 0.35) {
        console.log(`\nFound relevant message! Score: ${triage.score}`);
        
        await prisma.osintSignal.create({
          data: {
            nodeId: nodeId,
            platform: 'TELEGRAM',
            sourceUrl: 'https://t.me/s/mock_channel',
            contentRaw: msg.text,
            contentSummary: triage.summary,
            language: 'ms',
            aiTriageScore: triage.score,
            status: 'PENDING_REVIEW', // Hardcoded enforcement
            capturedAt: new Date(msg.timestamp)
          }
        });
        console.log('Saved to database with PENDING_REVIEW status.');
      } else {
        console.log(`Message matched keywords but failed AI threshold (${triage.score}). Discarding.`);
      }
    }
  }
}

async function runProcess() {
  const node = await prisma.node.findFirst({
    where: { nodeCode: 'NODE-JHR-001' }
  });
  
  if (!node) {
    console.error('Test node NOT found. Ensure you run seed.js first.');
    process.exit(1);
  }
  
  await insertMockData(node.id);
  
  console.log('Mock Scraping process complete.');
  await prisma.$disconnect();
}

runProcess();
