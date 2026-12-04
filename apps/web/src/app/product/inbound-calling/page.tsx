import React from 'react';
import { CmsProductDetailView } from '../../../components/shared/CmsProductDetailView';

export const dynamic = 'force-dynamic';

export default async function InboundCallingPage() {
  return <CmsProductDetailView slug="product-inbound-calling" />;
}
