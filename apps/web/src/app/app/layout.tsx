import React from 'react';
import { PortalLayout } from '../../components/portal/PortalLayout';

export default function ClientPortalLayout({ children }: { children: React.ReactNode }) {
  return <PortalLayout>{children}</PortalLayout>;
}
