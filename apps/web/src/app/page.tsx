import React from 'react';
import { api } from '../services/api';
import { TalkNexKineticHome } from '../components/home/TalkNexKineticHome';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [plans, demoAvailability] = await Promise.all([
    api.getPricingPlans(),
    api.getDemoAvailability()
  ]);

  return <TalkNexKineticHome initialPlans={plans} demoAvailability={demoAvailability} />;
}
