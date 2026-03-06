const express = require('express');
const { PrismaClient } = require('@prisma/client');
require('dotenv').config();

const app = express();
const prisma = new PrismaClient();
const port = 3000;

app.get('/health', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'DATABASE_READY', message: 'Connected to Railway PostgreSQL' });
  } catch (error) {
    console.error('Database connection error:', error);
    res.status(500).json({ status: 'ERROR', message: error.message });
  }
});

/**
 * Analyst View: GET pending OSINT signals
 * Document 6.3: Returns all OsintSignals with status = PENDING_REVIEW
 */
app.get('/analyst/signals/queue', async (req, res) => {
  try {
    const signals = await prisma.osintSignal.findMany({
      where: {
        status: 'PENDING_REVIEW'
      },
      orderBy: {
        capturedAt: 'asc'
      },
      include: {
        node: {
          select: { name: true, cluster: { select: { code: true } } }
        }
      }
    });
    
    res.json({ count: signals.length, signals });
  } catch (error) {
    console.error('Error fetching analyst queue:', error);
    res.status(500).json({ error: 'Failed to fetch analyst queue' });
  }
});

app.listen(port, () => {
  console.log(`Server listening on port ${port}`);
  prisma.$connect()
    .then(() => {
      console.log('DATABASE_READY');
      console.log('Connected to Prisma successfully');
    })
    .catch((err) => {
      console.error('Failed to connect to the database:', err);
    });
});
