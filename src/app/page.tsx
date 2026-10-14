import { SiteNav } from '@/components/site-nav';
import { Hero } from '@/components/landing/hero';
import { Features, HowItWorks } from '@/components/landing/features';
import { Demo } from '@/components/landing/demo';
import { Shortcuts } from '@/components/landing/shortcuts';
import { TutorSection, StudySection, Privacy, SiteFooter } from '@/components/landing/tutor-section';

export default function Home() {
  return (
    <>
      <SiteNav />
      <main id="main" className="grain overflow-x-clip">
        <Hero />
        <Shortcuts />
        <Features />
        <HowItWorks />
        <Demo />
        <TutorSection />
        <StudySection />
        <Privacy />
      </main>
      <SiteFooter />
    </>
  );
}
