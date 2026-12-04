import React from 'react';
import { CmsProductDetailView } from '../../../components/shared/CmsProductDetailView';

export const dynamic = 'force-dynamic';

export default async function OutboundCallingPage() {
  return <CmsProductDetailView slug="product-outbound-calling" />;
}
