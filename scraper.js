const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const KEYWORDS = ['kilang', 'pekerja', 'gaji', 'overtime', 'passport'];

/**
 * Mock AI Triage using Claude Simulation
 * Document 5.2 specified returning { score: float, category: string, summary: string }
 */
function simulateAITriage(text) {
  // Simple heuristic mock for MVP testing
  const foundKeywords = KEYWORDS.filter(k => text.toLowerCase().includes(k));
  
  if (foundKeywords.length === 0) {
    return { score: 0.1, category: "Unrelated", summary: "No relevant labor keywords found." };
  } else if (foundKeywords.length === 1) {
    return { score: 0.4, category: "Low Relevance", summary: `Mentions ${foundKeywords[0]} but lacks context.` };
  } else {
    return { score: 0.85, category: "Labor Violation Risk", summary: `High risk post mentioning multiple indicators: ${foundKeywords.join(', ')}.` };
  }
}

/**
 * Playwright scraper for public Telegram URLs (t.me/s/...)
 */
async function scrapeTelegram(channelName, nodeId) {
  console.log(`Starting scraper for channel t.me/s/${channelName}`);
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  
  try {
    const url = `https://t.me/s/${channelName}`;
    console.log(`Navigating to ${url}`);
    
    // Add resilience: wait until domcontentloaded or handle timeouts gracefully
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(e => {
      console.log(`Navigation timeout or error, proceeding to evaluate anyway: ${e.message}`);
    });
    
    // Wait for message elements to load
    await page.waitForSelector('.tgme_widget_message_wrap', { timeout: 15000 }).catch(() => console.log('No messages found or timeout.'));
    
    // Extract message text and date
    const messages = await page.$$eval('.tgme_widget_message_wrap', elements => {
      return elements.map(el => {
        const textElement = el.querySelector('.tgme_widget_message_text');
        const dateElement = el.querySelector('time');
        
        return {
          text: textElement ? textElement.innerText : '',
          timestamp: dateElement ? dateElement.getAttribute('datetime') : new Date().toISOString()
        };
      });
    });

    console.log(`Extracted ${messages.length} messages from ${channelName}`);
    
    for (const msg of messages) {
      if (!msg.text) continue;
      
      const containsKeyword = KEYWORDS.some(keyword => msg.text.toLowerCase().includes(keyword));
      
      if (containsKeyword) {
        // Run simulated AI triage
        const triage = simulateAITriage(msg.text);
        
        // Threshold check per Document 5.2 (Only ingest >= 0.35)
        if (triage.score >= 0.35) {
          console.log(`\nFound relevant message! Score: ${triage.score}`);
          
          // HARD STOP: status = PENDING_REVIEW strictly enforced
          await prisma.osintSignal.create({
            data: {
              nodeId: nodeId,
              platform: 'TELEGRAM',
              sourceUrl: url,
              contentRaw: msg.text,
              contentSummary: triage.summary,
              language: 'ms', // Mocked language identification for MVP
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
    
  } catch (error) {
    console.error(`Error scraping ${channelName}:`, error);
  } finally {
    await browser.close();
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
  
  // We will scrape a dummy channel representing a local group
  // For safety and availability during testing without real targets, 
  // 'telegram' or 'durov' limits the keywords but proves execution. 
  // You can change 'johor_update' to a real public channel if you wish.
  await scrapeTelegram('johor_update', node.id);
  
  console.log('Scraping process complete.');
  await prisma.$disconnect();
}

runProcess();
