import { notFound } from 'next/navigation';
import { OWNER_DRAFT_ACTIVATION_ENABLED } from '../../lib/featureFlags';
import ContinueRegistration from './ContinueRegistration';

export default async function ContinueRegistrationPage({ searchParams }: { searchParams: Promise<{ folio?: string }> }) {
  if (!OWNER_DRAFT_ACTIVATION_ENABLED) notFound();
  const { folio } = await searchParams;
  if (typeof folio !== 'string' || !/^YJG-\d{4}-[2-9A-HJ-NP-Z]{10}$/.test(folio)) notFound();
  return <ContinueRegistration folio={folio} />;
}
