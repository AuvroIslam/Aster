'use client';

import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { UploadZone } from './upload';
import { Reader } from './reader';
import { PageReader } from './pages';
import { useDoc } from './use-doc';
import { AsterMark } from '@/components/icons';
import { AppLinks } from '@/components/app-links';
import { useVoiceCommands } from '@/components/voice/voice-provider';
import { studyDoc as sampleDoc } from '@/lib/fixtures';
import { pick, useVoiceLang } from '@/lib/voice-lang';

export function StudySurface() {
  const loader = useDoc();
  const [useSample, setUseSample] = useState(false);
  const lang = useVoiceLang();

  const doc = loader.doc ?? (useSample ? sampleDoc : null);

  useVoiceCommands({
    name: 'study',
    commands: [
      {
        id: 'upload',
        phrases: ['upload', 'open file', 'choose file', 'upload pdf', 'আপলোড', 'ফাইল খোলো', 'ফাইল দাও'],
        help: { en: 'Upload: choose a PDF', bn: 'আপলোড: পিডিএফ বেছে নিন' },
        run: () => {
          const input = document.querySelector<HTMLInputElement>('input[type="file"]');
          if (!input) {
            return pick(lang, 'Say new document first.', 'আগে "নতুন ডকুমেন্ট" বলুন।');
          }
          // The keypress that opened the microphone still counts as the
          // learner's own action, so the browser allows the file picker.
          input.click();
          return pick(lang, 'Choose a PDF file.', 'একটা পিডিএফ ফাইল বেছে নিন।');
        },
      },
      {
        id: 'sample',
        phrases: ['sample', 'sample chapter', 'example', 'demo', 'নমুনা', 'উদাহরণ', 'স্যাম্পল'],
        help: { en: 'Sample: open the sample chapter', bn: 'নমুনা: নমুনা অধ্যায় খোলো' },
        run: () => {
          setUseSample(true);
          return pick(lang, 'Opening the sample chapter.', 'নমুনা অধ্যায় খুলছি।');
        },
      },
      {
        id: 'new-document',
        phrases: ['new document', 'close document', 'another document', 'নতুন ডকুমেন্ট', 'অন্য ফাইল'],
        help: { en: 'New document', bn: 'নতুন ডকুমেন্ট' },
        run: () => {
          loader.clear();
          setUseSample(false);
        },
      },
    ],
  });

  return (
    <div className="min-h-dvh">
      <header className="panel sticky top-0 z-30 border-x-0 border-t-0">
        <div className="mx-auto flex max-w-[1500px] items-center gap-3 px-4 py-3">
          <Link href="/" className="flex items-center gap-2 font-medium">
            <AsterMark className="h-5 w-5" />
            <span className="tracking-tight">Aster</span>
          </Link>
          <span className="ml-2 hidden text-sm text-ink-faint sm:block">Notes and PDFs</span>

          <div className="ml-auto flex items-center gap-2">
            {doc && (
              <button
                onClick={() => {
                  loader.clear();
                  setUseSample(false);
                }}
                className="rounded-full border border-line px-3 py-1.5 text-xs transition-colors hover:border-line-strong"
              >
                New document
              </button>
            )}
            <AppLinks />
          </div>
        </div>
      </header>

      <main id="main">
        <AnimatePresence mode="wait">
          {doc ? (
            <motion.div
              key="reader"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5 }}
            >
              {/*
                A real document is read page by page with Aster explaining as
                it goes. The fixture chapter has no server behind it, so it
                keeps the older reader with its own canned Q&A and quiz.
              */}
              {loader.doc ? <PageReader doc={doc} /> : <Reader doc={doc} />}
            </motion.div>
          ) : (
            <motion.div
              key="upload"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="px-4 py-20"
            >
              <UploadZone
                phase={loader.phase}
                error={loader.error}
                onUpload={loader.upload}
                onSample={() => setUseSample(true)}
                onOpen={loader.open}
                onRetry={loader.clear}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
