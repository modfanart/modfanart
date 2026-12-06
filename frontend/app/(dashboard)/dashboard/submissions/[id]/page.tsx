import type { Metadata } from 'next';
import SubmissionDetailPageContent from './submission-detail-page';
import { notFound, redirect } from 'next/navigation';

interface SubmissionPageProps {
  params: Promise<{ id: string }>;
}

export const metadata: Metadata = {
  title: 'Submission Details',
  description: 'View and manage your fan art submission details',
};

export default async function SubmissionPage({ params }: SubmissionPageProps) {
  const { id } = await params;

  if (id === 'new') {
    // Was redirect('/dashboard/submissions/new') - this same route, so it
    // looped until the browser gave up (ERR_TOO_MANY_REDIRECTS).
    redirect(`/dashboard/artworks/new`);
    return null;
  }

  if (!id) {
    return notFound();
  }

  return <SubmissionDetailPageContent id={id} />;
}