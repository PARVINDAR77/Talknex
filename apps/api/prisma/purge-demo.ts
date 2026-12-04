import { PrismaClient } from '@prisma/client';
import Redis from 'ioredis';
import {
  DEMO_LEAD_EMAIL_SUFFIX,
  DEMO_ORG_SLUGS,
  DEMO_USER_EMAILS
} from './demo-manifest';

const prisma = new PrismaClient();

async function flushCachePatterns() {
  const host = process.env.REDIS_HOST || '127.0.0.1';
  const port = Number(process.env.REDIS_PORT || 6379);
  const password = process.env.REDIS_PASSWORD || undefined;
  const redis = new Redis({
    host,
    port,
    password,
    maxRetriesPerRequest: 1,
    connectTimeout: 3000,
    lazyConnect: true
  });

  try {
    await redis.connect();
    for (const pattern of ['admin:*', 'portal:*']) {
      let cursor = '0';
      do {
        const [nextCursor, keys] = await redis.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
        cursor = nextCursor;
        if (keys.length > 0) {
          await redis.del(...keys);
        }
      } while (cursor !== '0');
    }
    console.log('✓ Cleared Redis admin:* and portal:* cache keys');
  } catch (err) {
    console.warn(
      '⚠ Redis cache clear skipped (Redis unavailable locally):',
      err instanceof Error ? err.message : String(err)
    );
  } finally {
    redis.disconnect();
  }
}

async function main() {
  const confirmed =
    process.argv.includes('--confirm') || process.env.CONFIRM_PURGE_DEMO === 'YES';

  if (!confirmed) {
    console.error(
      [
        '',
        'SAFETY GUARD: Demo purge aborted because confirmation flag was not supplied.',
        'To wipe all seeded demo workspaces, calls, transactions, demo leads, and demo users',
        'while preserving Super Admin, Pricing Plans, AI/SIP Providers, CMS, and real customers:',
        '',
        '  npm run db:purge-demo -- --confirm',
        '  # or inside Docker:',
        '  CONFIRM_PURGE_DEMO=YES npm run db:purge-demo',
        ''
      ].join('\n')
    );
    process.exit(1);
  }

  console.log('Starting TalkNex Clean-Slate Demo Purge...');

  const demoOrgs = await prisma.organization.findMany({
    where: { slug: { in: [...DEMO_ORG_SLUGS] } },
    select: { id: true, slug: true, name: true }
  });
  const demoOrgIds = demoOrgs.map((o) => o.id);

  const summary = await prisma.$transaction(async (tx) => {
    let deletedCampaigns = 0;
    let deletedOrgs = 0;

    if (demoOrgIds.length > 0) {
      await tx.providerUsageEvent.deleteMany({
        where: { organizationId: { in: demoOrgIds } }
      });

      // Campaign -> VoiceAgent uses onDelete: Restrict, so delete campaigns first
      const campRes = await tx.campaign.deleteMany({
        where: { organizationId: { in: demoOrgIds } }
      });
      deletedCampaigns = campRes.count;

      const orgRes = await tx.organization.deleteMany({
        where: { id: { in: demoOrgIds } }
      });
      deletedOrgs = orgRes.count;
    }

    const deletedUsers = await tx.user.deleteMany({
      where: {
        email: { in: [...DEMO_USER_EMAILS] }
      }
    });

    const deletedDemoBookings = await tx.demoBooking.deleteMany({
      where: { email: { endsWith: DEMO_LEAD_EMAIL_SUFFIX } }
    });

    const deletedContactEnquiries = await tx.contactEnquiry.deleteMany({
      where: { email: { endsWith: DEMO_LEAD_EMAIL_SUFFIX } }
    });

    const deletedNewsletter = await tx.newsletterSubscriber.deleteMany({
      where: { email: { endsWith: DEMO_LEAD_EMAIL_SUFFIX } }
    });

    // Remove demo-tagged audit logs and logs authored by demo users
    const deletedDemoAuditByActor = await tx.auditLog.deleteMany({
      where: {
        OR: [
          { actorEmail: { in: [...DEMO_USER_EMAILS] } },
          {
            payload: {
              path: ['demoSeed'],
              equals: true
            }
          }
        ]
      }
    });

    // If no real customer call records remain, reset UsageMetrics to true 0-0 launch state
    const remainingCalls = await tx.callRecord.count();
    let deletedUsageMetrics = 0;
    if (remainingCalls === 0) {
      const um = await tx.usageMetric.deleteMany({});
      deletedUsageMetrics = um.count;
    }

    return {
      deletedCampaigns,
      deletedOrgs,
      deletedUsers: deletedUsers.count,
      deletedDemoBookings: deletedDemoBookings.count,
      deletedContactEnquiries: deletedContactEnquiries.count,
      deletedNewsletter: deletedNewsletter.count,
      deletedAuditLogs: deletedDemoAuditByActor.count,
      deletedUsageMetrics
    };
  });

  await flushCachePatterns();

  const [
    remainingOrgs,
    remainingCalls,
    remainingTransactions,
    remainingAdmins,
    preservedPlans,
    preservedProviders,
    preservedPosts
  ] = await Promise.all([
    prisma.organization.count(),
    prisma.callRecord.count(),
    prisma.transaction.count(),
    prisma.user.count({ where: { role: { in: ['SUPER_ADMIN', 'ADMIN'] } } }),
    prisma.pricingPlan.count(),
    prisma.aiProvider.count(),
    prisma.blogPost.count()
  ]);

  console.log('\n✓ Demo purge complete:');
  console.log(JSON.stringify(summary, null, 2));
  console.log('\n✓ Remaining database state (ready for clean launch):');
  console.log(
    JSON.stringify(
      {
        organizations: remainingOrgs,
        callRecords: remainingCalls,
        transactions: remainingTransactions,
        adminUsers: remainingAdmins,
        pricingPlansPreserved: preservedPlans,
        aiProvidersPreserved: preservedProviders,
        blogPostsPreserved: preservedPosts
      },
      null,
      2
    )
  );
}

main()
  .catch((err) => {
    console.error('Demo purge failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
