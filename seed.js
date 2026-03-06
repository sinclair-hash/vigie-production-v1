const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  console.log('Seeding initial Cluster and Node...');
  
  const cluster = await prisma.cluster.upsert({
    where: { code: 'JHR-PPE' },
    update: {},
    create: {
      code: 'JHR-PPE',
      name: 'Johor PPE Cluster',
      region: 'JOHOR, MALAYSIA',
      lat: 1.4927,
      lng: 103.7414,
    },
  });

  const node = await prisma.node.upsert({
    where: { nodeCode: 'NODE-JHR-001' },
    update: {},
    create: {
      nodeCode: 'NODE-JHR-001',
      name: 'Kilang Sarung Tangan Alpha',
      lat: 1.5032,
      lng: 103.7298,
      clusterId: cluster.id,
      tier: 'TIER_1',
      status: 'MONITORING',
      sii: 65,
      siiDelta: 0,
      declaredActivity: 'Glove Manufacturing',
      footprintSqm: 15000,
      employeeEstimate: 1200,
    },
  });

  console.log('Seed check completed:', { clusterCode: cluster.code, nodeCode: node.nodeCode });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
