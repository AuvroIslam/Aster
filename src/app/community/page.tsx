import type { Metadata } from 'next';
import { CommunityBoard } from '@/components/community/board';

export const metadata: Metadata = {
  title: 'Community | Aster',
  description: 'Questions and discussion for blind and visually impaired people. Readable, searchable and postable by voice.',
};

export default function CommunityPage() {
  return <CommunityBoard />;
}
