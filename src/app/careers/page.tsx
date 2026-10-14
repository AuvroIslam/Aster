import type { Metadata } from 'next';
import { CareersPortal } from '@/components/careers/portal';

export const metadata: Metadata = {
  title: 'Careers | Aster',
  description: 'Career guidance and screen-reader-friendly jobs for blind and low-vision people, with partner NGOs.',
};

export default function CareersPage() {
  return <CareersPortal />;
}
