'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppHeader } from '@/components/app-links';
import {
  ArrowIcon,
  BriefcaseIcon,
  CheckIcon,
  PeopleIcon,
  PinIcon,
  SearchIcon,
  SparkIcon,
  SpeakerIcon,
  TargetIcon,
} from '@/components/icons';
import { useVoice, useVoiceCommands } from '@/components/voice/voice-provider';
import { cleanArg, normalize, parseNumber, pickIndex } from '@/components/voice/match';
import { GUIDE, JOBS, PARTNERS, PATHS, recommend, type Job, type PathId } from '@/lib/careers-data';
import { timeAgo, useStored } from '@/lib/use-stored';
import { cn } from '@/lib/utils';
import { pick, useVoiceLang } from '@/lib/voice-lang';

type Tab = 'jobs' | 'guide' | 'applications';
type Filter = 'All' | 'Remote' | 'Full-time' | 'Part-time' | 'Internship';

const FILTERS: Filter[] = ['All', 'Remote', 'Full-time', 'Part-time', 'Internship'];
const PAGE = 5;

interface Application {
  id: string;
  jobId: string;
  name: string;
  phone: string;
  email: string;
  note: string;
  interview: string;
  submittedAt: number;
}

interface Draft {
  name: string;
  phone: string;
  email: string;
  note: string;
  interview: string;
}

const EMPTY_DRAFT: Draft = { name: '', phone: '', email: '', note: '', interview: 'Phone call' };
const INTERVIEWS = ['Phone call', 'Video call', 'In person'];

/** "zero one seven one one…" arrives as digits already; strip the rest. */
const spokenPhone = (arg: string) => normalize(arg).replace(/[^\d+]/g, '');
/** "rahim at gmail dot com" → "rahim@gmail.com". */
const spokenEmail = (arg: string) =>
  normalize(arg)
    .replace(/\s+(at|অ্যাট|এট)\s+/g, '@')
    .replace(/\s+(dot|ডট)\s+/g, '.')
    .replace(/\s+/g, '');

const validPhone = (phone: string) => /^(\+?88)?01[3-9]\d{8}$/.test(phone);

function jobSpeech(job: Job, n: number, lang: 'en' | 'bn') {
  return pick(
    lang,
    `Job ${n}. ${job.title}, at ${job.org}. ${job.location}, ${job.mode}, ${job.type}. ${job.salary}.`,
    `চাকরি ${n}। ${job.title}, ${job.org}। ${job.location}, ${job.mode}, ${job.type}। বেতন ${job.salary}।`
  );
}

export function CareersPortal() {
  const lang = useVoiceLang();
  const t = (en: string, bn: string) => pick(lang, en, bn);
  const { say } = useVoice();

  const [tab, setTab] = useState<Tab>('jobs');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('All');
  const [pathFilter, setPathFilter] = useState<PathId | null>(null);
  const [selectedId, setSelectedId] = useState<string>(JOBS[0].id);
  const [applying, setApplying] = useState(false);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [formError, setFormError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  /** The "consult an expert" panel in the career guide. */
  const [expertOpen, setExpertOpen] = useState(false);
  const [expertPhone, setExpertPhone] = useState('');
  const [expertError, setExpertError] = useState<string | null>(null);
  const [expertRequest, setExpertRequest] = useStored<{ phone: string; at: number } | null>(
    'aster-expert-request',
    null
  );
  const [applications, setApplications, ready] = useStored<Application[]>('aster-applications', []);
  const readFrom = useRef(0);
  const detailRef = useRef<HTMLDivElement>(null);

  const jobs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return JOBS.filter((job) => {
      if (filter === 'Remote' && job.mode !== 'Remote') return false;
      if (filter !== 'All' && filter !== 'Remote' && job.type !== filter) return false;
      if (pathFilter && !job.paths.includes(pathFilter)) return false;
      if (!q) return true;
      return [job.title, job.org, job.location, job.summary, job.languages]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [query, filter, pathFilter]);

  const selected = JOBS.find((job) => job.id === selectedId) ?? JOBS[0];
  const appliedTo = (jobId: string) => applications.some((a) => a.jobId === jobId);
  const guideDone = answers.length >= GUIDE.length;
  const result = useMemo(() => (guideDone ? recommend(answers) : null), [guideDone, answers]);

  function open(job: Job) {
    setSelectedId(job.id);
    setApplying(false);
    setFormError(null);
    requestAnimationFrame(() => detailRef.current?.focus({ preventScroll: false }));
  }

  function startApplying(job: Job) {
    open(job);
    setApplying(true);
  }

  function submit(): string {
    const phone = draft.phone.replace(/[\s-]/g, '');
    if (!draft.name.trim()) {
      const message = t('Please add your name. Say "name" and then your name.', 'আপনার নাম দিন। "নাম" বলে তারপর আপনার নাম বলুন।');
      setFormError(message);
      return message;
    }
    if (!validPhone(phone)) {
      const message = t(
        'Please add an 11-digit mobile number starting with 01. Say "phone" and then the number.',
        '০১ দিয়ে শুরু ১১ সংখ্যার মোবাইল নম্বর দিন। "ফোন" বলে তারপর নম্বর বলুন।'
      );
      setFormError(message);
      return message;
    }
    setApplications((prev) => [
      { id: `a-${Date.now()}`, jobId: selected.id, ...draft, phone, submittedAt: Date.now() },
      ...prev,
    ]);
    setApplying(false);
    setFormError(null);
    setDraft((d) => ({ ...EMPTY_DRAFT, name: d.name, phone: d.phone, email: d.email }));
    return t(
      `Application sent to ${selected.org}. ${selected.partner} will call you on ${phone} within five working days to help you prepare.`,
      `${selected.org}-এ আবেদন পাঠানো হয়েছে। ${selected.partner} পাঁচ কর্মদিবসের মধ্যে ${phone} নম্বরে ফোন করে প্রস্তুতিতে সাহায্য করবে।`
    );
  }

  /** Asks the partner NGO's counsellor to call. Returns what Aster says back. */
  function requestExpert(): string {
    const digits = expertPhone.replace(/[^\d+]/g, '');
    if (!validPhone(digits)) {
      const message = t(
        'Add an 11-digit mobile number starting with 01.',
        '০১ দিয়ে শুরু ১১ সংখ্যার মোবাইল নম্বর দিন।'
      );
      setExpertError(message);
      return message;
    }
    setExpertRequest({ phone: digits, at: Date.now() });
    setExpertError(null);
    return t(
      `Request sent. A career counsellor from ${PARTNERS[0].name} will call you on ${digits} within two working days. The call is free.`,
      `অনুরোধ পাঠানো হয়েছে। ${PARTNERS[0].name} এর একজন কাউন্সেলর দুই কর্মদিবসের মধ্যে ${digits} নম্বরে ফোন করবেন। কলটি বিনামূল্যে।`
    );
  }

  function readList(from: number) {
    readFrom.current = from;
    if (jobs.length === 0) return t('No jobs match. Say all jobs to clear the filters.', 'কোনো চাকরি মেলেনি। ফিল্টার মুছতে "সব চাকরি" বলুন।');
    const slice = jobs.slice(from, from + PAGE);
    const intro = from === 0 ? t(`${jobs.length} jobs. `, `${jobs.length}টি চাকরি। `) : '';
    const items = slice.map((job, i) => jobSpeech(job, from + i + 1, lang)).join(' ');
    const more = from + PAGE < jobs.length
      ? t(' Say more to hear the next ones, or job and a number to open one.', ' পরেরগুলো শুনতে "আরও" বলুন, অথবা "চাকরি" আর নম্বর বলে একটা খুলুন।')
      : t(' Say job and a number to open one.', ' "চাকরি" আর নম্বর বলে একটা খুলুন।');
    return intro + items + more;
  }

  function readJob(job: Job) {
    const n = jobs.indexOf(job) + 1 || JOBS.indexOf(job) + 1;
    return `${jobSpeech(job, n, lang)} ${job.summary} ${t(
      `Support offered: ${job.support.slice(0, 2).join('. ')}. Apply by ${job.deadline}. Say details for more, or apply.`,
      `সুবিধা: ${job.support.slice(0, 2).join('। ')}। শেষ তারিখ ${job.deadline}। আরও জানতে "বিস্তারিত" বলুন, আবেদন করতে "আবেদন" বলুন।`
    )}`;
  }

  function readQuestion(step: number) {
    const q = GUIDE[step];
    return `${t(`Question ${step + 1} of ${GUIDE.length}.`, `প্রশ্ন ${step + 1}, মোট ${GUIDE.length}টি।`)} ${t(q.question, q.questionBn)} ${q.options
      .map((o, i) => `${t('Option', 'অপশন')} ${i + 1}: ${t(o.label, o.labelBn)}.`)
      .join(' ')} ${t('Say option and a number.', '"অপশন" আর নম্বর বলুন।')}`;
  }

  function readResult(res: ReturnType<typeof recommend>) {
    return t(
      `Your best matches are ${res.paths.map((p) => p.title).join(' and ')}. ${res.paths[0]?.firstStep ?? ''} I found ${res.jobs.length} jobs that fit. Say read jobs to hear them.`,
      `আপনার জন্য সবচেয়ে উপযুক্ত: ${res.paths.map((p) => p.titleBn).join(' আর ')}। ${res.jobs.length}টি মানানসই চাকরি পেয়েছি। শুনতে "চাকরিগুলো পড়ো" বলুন।`
    );
  }

  function answer(choice: number): string {
    const step = answers.length >= GUIDE.length ? 0 : answers.length;
    const base = answers.length >= GUIDE.length ? [] : answers;
    const options = GUIDE[step].options;
    if (choice < 0 || choice >= options.length) {
      return t(`Say a number between 1 and ${options.length}.`, `১ থেকে ${options.length} এর মধ্যে নম্বর বলুন।`);
    }
    const next = [...base, choice];
    setAnswers(next);
    if (next.length < GUIDE.length) return readQuestion(next.length);
    const res = recommend(next);
    // Point the job list at what the guide found.
    setPathFilter(res.paths[0]?.id ?? null);
    return readResult(res);
  }

  useVoiceCommands({
    name: 'careers',
    commands: [
      {
        id: 'read-jobs',
        phrases: ['jobs', 'read jobs', 'list jobs', 'show jobs', 'what jobs', 'available jobs', 'read the jobs', 'চাকরিগুলো পড়ো', 'চাকরির তালিকা', 'চাকরিগুলো', 'কী চাকরি আছে'],
        help: { en: 'Read jobs: hear the job list', bn: 'চাকরিগুলো পড়ো: চাকরির তালিকা শোনো' },
        run: () => {
          setTab('jobs');
          return readList(0);
        },
      },
      {
        id: 'more',
        phrases: ['more', 'next ones', 'more jobs', 'আরও', 'আরো', 'পরেরগুলো'],
        run: () => (readFrom.current + PAGE < jobs.length ? readList(readFrom.current + PAGE) : t('That was the last one.', 'এটাই শেষ।')),
      },
      {
        id: 'open-job',
        phrases: ['job', 'open job', 'job number', 'read job', 'চাকরি', 'চাকরি নম্বর', 'জব'],
        takesArg: true,
        help: { en: 'Job 3: open and hear job 3', bn: 'চাকরি ৩: ৩ নম্বর চাকরি শোনো' },
        run: (arg) => {
          const index = pickIndex(arg, jobs.length);
          if (index === null) return readList(0);
          setTab('jobs');
          open(jobs[index]);
          return readJob(jobs[index]);
        },
      },
      {
        id: 'details',
        phrases: ['details', 'more details', 'tell me more', 'requirements', 'বিস্তারিত', 'আরও জানাও', 'যোগ্যতা'],
        help: { en: 'Details: everything about the open job', bn: 'বিস্তারিত: খোলা চাকরির সব তথ্য' },
        run: () =>
          `${selected.about} ${t('Support:', 'সুবিধা:')} ${selected.support.join('. ')}. ${t('Requirements:', 'যোগ্যতা:')} ${selected.requirements.join('. ')}. ${t(`Languages: ${selected.languages}. Referred by ${selected.partner}.`, `ভাষা: ${selected.languages}। সহায়তায় ${selected.partner}।`)}`,
      },
      {
        id: 'apply',
        phrases: ['apply', 'apply for', 'apply to job', 'i want to apply', 'আবেদন', 'এপ্লাই', 'আবেদন করব'],
        takesArg: true,
        help: { en: 'Apply: apply for the open job', bn: 'আবেদন: খোলা চাকরিতে আবেদন' },
        run: (arg) => {
          const index = arg ? pickIndex(arg, jobs.length) : null;
          const job = index !== null ? jobs[index] : selected;
          setTab('jobs');
          startApplying(job);
          return t(
            `Applying for ${job.title}. Say name, then your name. Then phone, then your mobile number. You can also say email, note, and interview by phone, video or in person. Say submit when ready.`,
            `${job.title} পদে আবেদন। "নাম" বলে আপনার নাম বলুন। তারপর "ফোন" বলে মোবাইল নম্বর। চাইলে "ইমেইল" আর "নোট" বলতে পারেন। শেষে "জমা দাও" বলুন।`
          );
        },
      },
      {
        id: 'form-name',
        phrases: ['my name is', 'name', 'আমার নাম', 'নাম'],
        takesArg: true,
        run: (arg) => {
          if (!applying) return t('Say apply first.', 'আগে "আবেদন" বলুন।');
          const name = arg.replace(/\b\w/g, (c) => c.toUpperCase());
          setDraft((d) => ({ ...d, name }));
          return t(`Name: ${name}.`, `নাম: ${name}।`);
        },
      },
      {
        id: 'form-phone',
        phrases: ['phone', 'mobile', 'phone number', 'my number is', 'ফোন', 'মোবাইল', 'নম্বর'],
        takesArg: true,
        run: (arg) => {
          const phone = spokenPhone(arg);
          // The expert panel is on top when it is open, so it takes the number.
          if (expertOpen) {
            setExpertPhone(phone);
            return t(
              `Phone: ${phone.split('').join(' ')}. Say request to ask for the call.`,
              `ফোন: ${phone.split('').join(' ')}। কল চাইতে "রিকোয়েস্ট" বলুন।`
            );
          }
          if (!applying) return t('Say apply first.', 'আগে "আবেদন" বলুন।');
          setDraft((d) => ({ ...d, phone }));
          return t(`Phone: ${phone.split('').join(' ')}.`, `ফোন: ${phone.split('').join(' ')}।`);
        },
      },
      {
        id: 'form-email',
        phrases: ['email', 'e-mail', 'mail', 'ইমেইল', 'ইমেল'],
        takesArg: true,
        run: (arg) => {
          if (!applying) return t('Say apply first.', 'আগে "আবেদন" বলুন।');
          const email = spokenEmail(arg);
          setDraft((d) => ({ ...d, email }));
          return t(`Email: ${email}.`, `ইমেইল: ${email}।`);
        },
      },
      {
        id: 'form-note',
        phrases: ['note', 'message', 'about me', 'cover letter', 'নোট', 'বার্তা', 'আমার সম্পর্কে'],
        takesArg: true,
        run: (arg) => {
          if (!applying) return t('Say apply first.', 'আগে "আবেদন" বলুন।');
          setDraft((d) => ({ ...d, note: arg }));
          return t('Note added.', 'নোট যোগ হয়েছে।');
        },
      },
      {
        id: 'form-interview',
        phrases: ['interview', 'interview by', 'ইন্টারভিউ', 'সাক্ষাৎকার'],
        takesArg: true,
        run: (arg) => {
          if (!applying) return t('Say apply first.', 'আগে "আবেদন" বলুন।');
          const text = normalize(arg);
          const interview = /video|ভিডিও/.test(text) ? 'Video call' : /person|office|সরাসরি|অফিস/.test(text) ? 'In person' : 'Phone call';
          setDraft((d) => ({ ...d, interview }));
          return t(`Interview: ${interview}.`, `ইন্টারভিউ: ${interview}।`);
        },
      },
      {
        id: 'form-review',
        phrases: ['review', 'read my application', 'read form', 'যাচাই', 'আবেদন পড়ো'],
        run: () =>
          applying
            ? t(
                `Name ${draft.name || 'missing'}. Phone ${draft.phone || 'missing'}. Email ${draft.email || 'none'}. Interview by ${draft.interview}. Say submit to send.`,
                `নাম ${draft.name || 'নেই'}। ফোন ${draft.phone || 'নেই'}। ইমেইল ${draft.email || 'নেই'}। ইন্টারভিউ ${draft.interview}। পাঠাতে "জমা দাও" বলুন।`
              )
            : t('Say apply first.', 'আগে "আবেদন" বলুন।'),
      },
      {
        id: 'form-submit',
        phrases: ['submit', 'send', 'request', 'request a call', 'send application', 'submit application', 'জমা দাও', 'পাঠাও', 'সাবমিট', 'রিকোয়েস্ট'],
        run: () =>
          expertOpen ? requestExpert() : applying ? submit() : t('Say apply first.', 'আগে "আবেদন" বলুন।'),
      },
      {
        id: 'form-cancel',
        phrases: ['cancel', 'cancel application', 'বাতিল'],
        run: () => {
          setApplying(false);
          return t('Application cancelled.', 'আবেদন বাতিল।');
        },
      },
      ...(
        [
          ['Remote', ['remote', 'remote jobs', 'work from home', 'রিমোট', 'বাসা থেকে']],
          ['Full-time', ['full time', 'ফুল টাইম']],
          ['Part-time', ['part time', 'পার্ট টাইম']],
          ['Internship', ['internship', 'internships', 'ইন্টার্নশিপ']],
          ['All', ['all jobs', 'clear filters', 'show all', 'সব চাকরি', 'সবগুলো']],
        ] as [Filter, string[]][]
      ).map(([f, phrases]) => ({
        id: `filter-${f}`,
        phrases,
        help:
          f === 'Remote'
            ? { en: 'Remote: also full time, part time, internship, all jobs', bn: 'রিমোট: ফুল টাইম, পার্ট টাইম, ইন্টার্নশিপ, সব চাকরি' }
            : undefined,
        run: () => {
          setTab('jobs');
          setFilter(f);
          if (f === 'All') {
            setPathFilter(null);
            setQuery('');
          }
          const count = JOBS.filter((job) =>
            f === 'All' ? true : f === 'Remote' ? job.mode === 'Remote' : job.type === f
          ).length;
          return t(
            `${count} ${f === 'All' ? '' : f.toLowerCase()} jobs. Say read jobs to hear them.`,
            `${count}টি ${f === 'All' ? '' : f} চাকরি। শুনতে "চাকরিগুলো পড়ো" বলুন।`
          );
        },
      })),
      {
        id: 'search-jobs',
        phrases: ['search', 'search jobs', 'find', 'find jobs', 'look for', 'খোঁজো', 'খুঁজো', 'সার্চ', 'চাকরি খোঁজো'],
        takesArg: true,
        help: { en: 'Search teacher: search the jobs', bn: 'সার্চ শিক্ষক: চাকরি খোঁজো' },
        run: (rawArg) => {
          const arg = cleanArg(rawArg);
          setTab('jobs');
          setQuery(arg);
          const q = arg.toLowerCase();
          const found = JOBS.filter((job) =>
            [job.title, job.org, job.location, job.summary].join(' ').toLowerCase().includes(q)
          );
          return found.length
            ? t(`${found.length} ${found.length === 1 ? 'job matches' : 'jobs match'} ${arg}. ${found.slice(0, 3).map((j, i) => `${i + 1}, ${j.title}`).join('. ')}.`, `${arg} এর সাথে ${found.length}টি চাকরি মিলেছে। ${found.slice(0, 3).map((j, i) => `${i + 1}, ${j.title}`).join('। ')}।`)
            : t(`No jobs match ${arg}.`, `${arg} এর সাথে কোনো চাকরি মেলেনি।`);
        },
      },
      {
        id: 'guide',
        phrases: ['guide', 'guide me', 'career guide', 'guidance', 'advice', 'what should i do', 'গাইড', 'পরামর্শ', 'ক্যারিয়ার গাইড', 'কী করব'],
        help: { en: 'Guide me: three questions to find your path', bn: 'গাইড: তিন প্রশ্নে আপনার পথ খুঁজুন' },
        run: () => {
          setTab('guide');
          setAnswers([]);
          return readQuestion(0);
        },
      },
      {
        id: 'option',
        phrases: ['option', 'choose', 'answer', 'অপশন', 'উত্তর'],
        takesArg: true,
        help: { en: 'Option 2: answer a guide question', bn: 'অপশন ২: প্রশ্নের উত্তর' },
        run: (arg) => {
          setTab('guide');
          const n = parseNumber(arg);
          return n === null ? t('Say option and a number.', '"অপশন" আর নম্বর বলুন।') : answer(n - 1);
        },
      },
      {
        id: 'path',
        phrases: ['path', 'career path', 'read path', 'পথ'],
        takesArg: true,
        help: { en: 'Path 2: hear about a career path', bn: 'পথ ২: একটা ক্যারিয়ার পথ শোনো' },
        run: (arg) => {
          const index = pickIndex(arg, PATHS.length);
          if (index === null)
            return t(`There are ${PATHS.length} paths: ${PATHS.map((p, i) => `${i + 1}, ${p.title}`).join('. ')}.`, `${PATHS.length}টি পথ: ${PATHS.map((p, i) => `${i + 1}, ${p.titleBn}`).join('। ')}।`);
          const p = PATHS[index];
          setTab('guide');
          return t(
            `${p.title}. ${p.why} Skills to build: ${p.skills.join(', ')}. First step: ${p.firstStep}`,
            `${p.titleBn}। ${p.why} দরকারি দক্ষতা: ${p.skills.join(', ')}। প্রথম ধাপ: ${p.firstStep}`
          );
        },
      },
      {
        id: 'consult-expert',
        phrases: ['consult', 'consult an expert', 'expert', 'talk to a person', 'talk to someone', 'counsellor', 'বিশেষজ্ঞ', 'পরামর্শ চাই', 'মানুষের সাথে কথা'],
        help: { en: 'Consult an expert: talk to a counsellor', bn: 'বিশেষজ্ঞ: কাউন্সেলরের সাথে কথা বলুন' },
        run: () => {
          setTab('guide');
          setExpertOpen(true);
          return t(
            `A career counsellor from ${PARTNERS[0].name} can call you. Say your mobile number after saying phone, then say request. Or type it in the panel that just opened.`,
            `${PARTNERS[0].name} এর একজন ক্যারিয়ার কাউন্সেলর আপনাকে ফোন করতে পারেন। "ফোন" বলে আপনার নম্বর বলুন, তারপর "রিকোয়েস্ট" বলুন।`
          );
        },
      },
      {
        id: 'my-applications',
        phrases: ['my applications', 'applications', 'applied', 'আমার আবেদন', 'আবেদনগুলো'],
        help: { en: 'My applications: hear what you applied for', bn: 'আমার আবেদন: কোথায় আবেদন করেছেন' },
        run: () => {
          setTab('applications');
          if (!applications.length) return t('You have not applied for anything yet.', 'আপনি এখনো কোথাও আবেদন করেননি।');
          return t(
            `${applications.length} ${applications.length === 1 ? 'application' : 'applications'}. ${applications.map((a) => `${JOBS.find((j) => j.id === a.jobId)?.title}, sent ${timeAgo(a.submittedAt)}, waiting for a call`).join('. ')}.`,
            `${applications.length}টি আবেদন। ${applications.map((a) => `${JOBS.find((j) => j.id === a.jobId)?.title}, ${timeAgo(a.submittedAt, 'bn')}, ফোনের অপেক্ষায়`).join('। ')}।`
          );
        },
      },
    ],
  });

  return (
    <div className="min-h-dvh">
      <AppHeader>
        <span className="hidden text-sm text-ink-faint sm:block">Careers</span>
      </AppHeader>

      <main id="main" className="grain mx-auto max-w-[1400px] space-y-5 p-4 pb-32">
        <Hero
          expertOpen={expertOpen}
          onExpertOpen={setExpertOpen}
          expertPhone={expertPhone}
          onExpertPhone={setExpertPhone}
          expertRequest={ready ? expertRequest : null}
          expertError={expertError}
          onExpertSend={() => void say(requestExpert())}
          onExpertCancel={() => setExpertRequest(null)}
        />

        <div className="panel flex w-full max-w-xl gap-1 rounded-full p-1" role="tablist" aria-label="Careers">
          {(
            [
              { id: 'jobs', label: 'Jobs', icon: BriefcaseIcon },
              { id: 'guide', label: 'Career guide', icon: TargetIcon },
              { id: 'applications', label: 'My applications', icon: CheckIcon },
            ] as const
          ).map((entry) => (
            <button
              key={entry.id}
              role="tab"
              aria-selected={tab === entry.id}
              onClick={() => setTab(entry.id)}
              className={cn(
                'relative flex flex-1 items-center justify-center gap-2 rounded-full px-3 py-2.5 text-sm font-medium transition-colors',
                tab === entry.id ? 'text-ground' : 'text-ink-soft hover:text-ink'
              )}
            >
              {tab === entry.id && (
                <motion.span
                  layoutId="careers-tab"
                  transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                  className="absolute inset-0 rounded-full bg-ink"
                />
              )}
              <span className="relative z-10 flex items-center gap-2">
                <entry.icon className="h-4 w-4" />
                <span className="hidden sm:inline">{entry.label}</span>
                <span className="sm:hidden">{entry.label.split(' ').pop()}</span>
                {entry.id === 'applications' && ready && applications.length > 0 && (
                  <span className={cn('rounded-full px-1.5 text-[11px]', tab === entry.id ? 'bg-ground/20' : 'bg-white/[0.08]')}>
                    {applications.length}
                  </span>
                )}
              </span>
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 14, filter: 'blur(8px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -14, filter: 'blur(8px)' }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            {tab === 'jobs' && (
              <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_480px]">
                <section className="panel rounded-panel" aria-labelledby="jobs-heading">
                  <header className="space-y-4 border-b border-line p-5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h2 id="jobs-heading" className="text-lg font-medium tracking-tight">
                        Open roles
                      </h2>
                      <p className="text-sm text-ink-faint" aria-live="polite">
                        {jobs.length} of {JOBS.length} shown
                      </p>
                    </div>
                    <label className="flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2.5 focus-within:border-ink">
                      <SearchIcon className="h-4 w-4 shrink-0 text-ink-faint" />
                      <span className="sr-only">Search jobs</span>
                      <input
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Search by title, employer or city…"
                        className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-ink-faint"
                      />
                    </label>
                    <div className="flex flex-wrap gap-2" role="group" aria-label="Filter jobs">
                      {FILTERS.map((f) => (
                        <button
                          key={f}
                          onClick={() => setFilter(f)}
                          aria-pressed={filter === f}
                          className={cn(
                            'rounded-full border px-3.5 py-1.5 text-xs transition-colors',
                            filter === f
                              ? 'border-ink bg-ink text-ground'
                              : 'border-line text-ink-soft hover:border-line-strong hover:text-ink'
                          )}
                        >
                          {f}
                        </button>
                      ))}
                      {pathFilter && (
                        <button
                          onClick={() => setPathFilter(null)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-bloom/50 px-3.5 py-1.5 text-xs text-bloom"
                          aria-label={`Showing ${PATHS.find((p) => p.id === pathFilter)?.title}. Clear.`}
                        >
                          {PATHS.find((p) => p.id === pathFilter)?.title} ×
                        </button>
                      )}
                    </div>
                  </header>

                  <ol className="divide-y divide-line" aria-label="Jobs">
                    {jobs.map((job, i) => (
                      <li key={job.id}>
                        <button
                          onClick={() => open(job)}
                          aria-current={selected.id === job.id ? 'true' : undefined}
                          className={cn(
                            'group flex w-full gap-4 px-5 py-4 text-left transition-colors',
                            selected.id === job.id ? 'bg-white/[0.05]' : 'hover:bg-white/[0.03]'
                          )}
                        >
                          <span
                            className={cn(
                              'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border font-mono text-xs',
                              selected.id === job.id ? 'border-ink bg-ink text-ground' : 'border-line text-ink-faint'
                            )}
                            aria-hidden
                          >
                            {i + 1}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                              <span className="font-medium">{job.title}</span>
                              {ready && appliedTo(job.id) && (
                                <span className="inline-flex items-center gap-1 text-xs text-bloom">
                                  <CheckIcon className="h-3 w-3" strokeWidth={2.4} /> Applied
                                </span>
                              )}
                            </span>
                            <span className="mt-0.5 block text-sm text-ink-soft">{job.org}</span>
                            <span className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-faint">
                              <span className="inline-flex items-center gap-1">
                                <PinIcon className="h-3 w-3" />
                                {job.location}
                              </span>
                              <span>{job.mode}</span>
                              <span>{job.type}</span>
                              <span className="text-ink-soft">{job.salary}</span>
                            </span>
                          </span>
                          <ArrowIcon className="mt-1 h-4 w-4 shrink-0 text-ink-ghost transition-colors group-hover:text-ink" />
                        </button>
                      </li>
                    ))}
                    {jobs.length === 0 && (
                      <li className="px-5 py-12 text-center text-sm text-ink-faint">
                        No jobs match. Clear the search or pick another filter.
                      </li>
                    )}
                  </ol>
                </section>

                <div className="xl:sticky xl:top-20 xl:max-h-[calc(100dvh-6rem)] xl:self-start xl:overflow-y-auto xl:pb-20">
                  <JobDetail
                    job={selected}
                    detailRef={detailRef}
                    applied={ready && appliedTo(selected.id)}
                    applying={applying}
                    draft={draft}
                    setDraft={setDraft}
                    error={formError}
                    onApply={() => startApplying(selected)}
                    onCancel={() => setApplying(false)}
                    onSubmit={() => void say(submit())}
                    onListen={() => void say(readJob(selected))}
                  />
                </div>
              </div>
            )}

            {tab === 'guide' && (
              <Guide
                answers={answers}
                result={result}
                onAnswer={(i) => void say(answer(i))}
                onRestart={() => setAnswers([])}
                onShowJobs={(path) => {
                  setPathFilter(path);
                  setFilter('All');
                  setTab('jobs');
                }}
              />
            )}

            {tab === 'applications' && (
              <Applications
                applications={ready ? applications : []}
                onOpen={(jobId) => {
                  const job = JOBS.find((j) => j.id === jobId);
                  if (job) {
                    setTab('jobs');
                    open(job);
                  }
                }}
                onWithdraw={(id) => setApplications((prev) => prev.filter((a) => a.id !== id))}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}

function Hero({
  expertOpen,
  onExpertOpen,
  expertPhone,
  onExpertPhone,
  expertRequest,
  expertError,
  onExpertSend,
  onExpertCancel,
}: {
  expertOpen: boolean;
  onExpertOpen: (open: boolean) => void;
  expertPhone: string;
  onExpertPhone: (value: string) => void;
  expertRequest: { phone: string; at: number } | null;
  expertError: string | null;
  onExpertSend: () => void;
  onExpertCancel: () => void;
}) {
  const openRoles = JOBS.length;
  const remote = JOBS.filter((j) => j.mode === 'Remote').length;
  return (
    <motion.section
      initial={{ opacity: 0, y: 24, filter: 'blur(10px)' }}
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      /* z-20 keeps the counsellor panel above the cards further down the page. */
      className="panel relative z-20 rounded-panel px-6 py-10 sm:px-10 sm:py-14 lg:pr-30"
    >
      {/* The glow is clipped by its own box, so the counsellor panel below can
          still hang past the card's edge. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-panel">
        <div className="animate-drift absolute -right-24 -top-24 h-72 w-72 rounded-full bg-bloom/[0.07] blur-3xl" />
      </div>
      {/*
        Two halves: what this page is, and the way out for someone who reads it
        and still has no idea where to start. The counsellor is not a footnote
        at the end of the guide — it sits beside the headline, in the one colour
        the product otherwise saves for Aster's own voice.
      */}
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-center lg:gap-14">
        <div className="min-w-0">
          <p className="label-micro flex flex-wrap items-center gap-2">
            Careers · with partner NGOs
            <span className="rounded-full border border-line px-2 py-0.5 normal-case tracking-normal text-ink-faint">
              Demo listings
            </span>
          </p>

          <h1 className="headline mt-5 text-4xl sm:text-5xl">
            Work that doesn’t ask
            <br />
            you to see.
          </h1>
          <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-ink-soft">
            Every role here has been checked by a partner NGO for one thing: can a blind or
            low-vision person do this job, with the tools they already use? Each listing says
            exactly what support comes with it.
          </p>

          <dl className="mt-8 grid max-w-xl grid-cols-3 gap-3">
            {[
              { label: 'Open roles', value: openRoles },
              { label: 'Fully remote', value: remote },
              { label: 'Partner NGOs', value: PARTNERS.length },
            ].map((stat) => (
              <div key={stat.label} className="rounded-card border border-line bg-surface-raised px-4 py-3">
                <dt className="text-xs text-ink-faint">{stat.label}</dt>
                <dd className="mt-1 text-2xl font-semibold tracking-tight">{stat.value}</dd>
              </div>
            ))}
          </dl>

          <p className="mt-6 text-sm text-ink-faint">
            Press <kbd className="rounded bg-white/[0.08] px-1.5 py-0.5 font-mono text-xs text-ink">V</kbd>{' '}
            and say “read jobs”, “job three”, “apply”, or “guide me”.
          </p>
        </div>

        <ConsultExpert
          open={expertOpen}
          onOpenChange={onExpertOpen}
          phone={expertPhone}
          onPhone={onExpertPhone}
          request={expertRequest}
          onSend={onExpertSend}
          onCancel={onExpertCancel}
          error={expertError}
        />
      </div>
    </motion.section>
  );
}

function JobDetail({
  job,
  detailRef,
  applied,
  applying,
  draft,
  setDraft,
  error,
  onApply,
  onCancel,
  onSubmit,
  onListen,
}: {
  job: Job;
  detailRef: React.RefObject<HTMLDivElement | null>;
  applied: boolean;
  applying: boolean;
  draft: Draft;
  setDraft: React.Dispatch<React.SetStateAction<Draft>>;
  error: string | null;
  onApply: () => void;
  onCancel: () => void;
  onSubmit: () => void;
  onListen: () => void;
}) {
  const field =
    'w-full rounded-card border border-line bg-surface px-4 py-3 text-sm outline-none transition-colors placeholder:text-ink-faint focus:border-ink';

  return (
    <motion.section
      key={job.id}
      ref={detailRef}
      tabIndex={-1}
      initial={{ opacity: 0, y: 12, filter: 'blur(8px)' }}
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="panel rounded-panel outline-none"
      aria-labelledby="job-title"
    >
      <header className="border-b border-line p-5">
        <p className="label-micro">{job.type} · {job.mode}</p>
        <h2 id="job-title" className="mt-2 text-xl font-semibold tracking-tight">
          {job.title}
        </h2>
        <p className="mt-1 text-sm text-ink-soft">
          {job.org} · {job.location}
        </p>
        <p className="mt-3 text-sm font-medium">{job.salary}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {!applying && (
            <button
              onClick={onApply}
              disabled={applied}
              className="inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-ground disabled:opacity-50"
            >
              {applied ? <CheckIcon className="h-4 w-4" strokeWidth={2.4} /> : <SparkIcon className="h-4 w-4" />}
              {applied ? 'Applied' : 'Apply'}
            </button>
          )}
          <button
            onClick={onListen}
            className="inline-flex items-center gap-2 rounded-full border border-line px-4 py-2.5 text-sm text-ink-soft transition-colors hover:border-line-strong hover:text-ink"
          >
            <SpeakerIcon className="h-4 w-4" />
            Listen
          </button>
        </div>
      </header>

      <AnimatePresence mode="wait" initial={false}>
        {applying ? (
          <motion.form
            key="form"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            onSubmit={(e) => {
              e.preventDefault();
              onSubmit();
            }}
            className="space-y-3 overflow-hidden p-5"
            aria-label={`Apply for ${job.title}`}
          >
            <p className="text-sm text-ink-faint">
              Fill this in by typing, or press <kbd className="rounded bg-white/[0.08] px-1 font-mono text-xs text-ink">V</kbd> and
              say “name …”, “phone …”, then “submit”.
            </p>
            <div>
              <label htmlFor="apply-name" className="mb-1.5 block text-xs text-ink-soft">
                Full name
              </label>
              <input id="apply-name" autoFocus value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} className={field} autoComplete="name" required />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="apply-phone" className="mb-1.5 block text-xs text-ink-soft">
                  Mobile number
                </label>
                <input id="apply-phone" inputMode="tel" placeholder="01XXXXXXXXX" value={draft.phone} onChange={(e) => setDraft((d) => ({ ...d, phone: e.target.value }))} className={field} autoComplete="tel" required />
              </div>
              <div>
                <label htmlFor="apply-email" className="mb-1.5 block text-xs text-ink-soft">
                  Email <span className="text-ink-faint">(optional)</span>
                </label>
                <input id="apply-email" type="email" value={draft.email} onChange={(e) => setDraft((d) => ({ ...d, email: e.target.value }))} className={field} autoComplete="email" />
              </div>
            </div>
            <fieldset>
              <legend className="mb-1.5 text-xs text-ink-soft">Interview preference</legend>
              <div className="flex flex-wrap gap-2">
                {INTERVIEWS.map((option) => (
                  <label
                    key={option}
                    className={cn(
                      'cursor-pointer rounded-full border px-3.5 py-1.5 text-xs transition-colors focus-within:ring-2 focus-within:ring-ink',
                      draft.interview === option ? 'border-ink bg-ink text-ground' : 'border-line text-ink-soft hover:border-line-strong'
                    )}
                  >
                    <input
                      type="radio"
                      name="interview"
                      className="sr-only"
                      checked={draft.interview === option}
                      onChange={() => setDraft((d) => ({ ...d, interview: option }))}
                    />
                    {option}
                  </label>
                ))}
              </div>
            </fieldset>
            <div>
              <label htmlFor="apply-note" className="mb-1.5 block text-xs text-ink-soft">
                About you <span className="text-ink-faint">(optional: skills, the tools you use, any support you need)</span>
              </label>
              <textarea id="apply-note" rows={3} value={draft.note} onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))} className={cn(field, 'resize-y')} />
            </div>
            {error && (
              <p role="alert" className="text-sm text-live">
                {error}
              </p>
            )}
            <p className="text-xs leading-relaxed text-ink-faint">
              Your details go to {job.partner}, who will call you before the employer does. Nothing
              is shared with the employer until you agree on that call.
            </p>
            <div className="flex gap-2 pt-1">
              <button type="submit" className="flex-1 rounded-full bg-ink py-3 text-sm font-medium text-ground">
                Send application
              </button>
              <button type="button" onClick={onCancel} className="rounded-full border border-line px-5 py-3 text-sm text-ink-soft transition-colors hover:text-ink">
                Cancel
              </button>
            </div>
          </motion.form>
        ) : (
          <motion.div key="detail" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-5 p-5">
            <p className="text-sm leading-relaxed text-ink-soft">{job.about}</p>

            <section>
              <h3 className="label-micro">Support that comes with this job</h3>
              <ul className="mt-3 space-y-2">
                {job.support.map((item) => (
                  <li key={item} className="flex gap-2.5 text-sm">
                    <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-bloom" strokeWidth={2} />
                    {item}
                  </li>
                ))}
              </ul>
            </section>

            <section>
              <h3 className="label-micro">What you need</h3>
              <ul className="mt-3 space-y-2">
                {job.requirements.map((item) => (
                  <li key={item} className="flex gap-2.5 text-sm text-ink-soft">
                    <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-ink-faint" aria-hidden />
                    {item}
                  </li>
                ))}
              </ul>
            </section>

            <dl className="grid grid-cols-2 gap-3 border-t border-line pt-4 text-sm">
              <div>
                <dt className="text-xs text-ink-faint">Languages</dt>
                <dd className="mt-0.5">{job.languages}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-faint">Apply by</dt>
                <dd className="mt-0.5">{job.deadline}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-xs text-ink-faint">Supported by</dt>
                <dd className="mt-0.5">{job.partner}</dd>
              </div>
            </dl>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  );
}

function Guide({
  answers,
  result,
  onAnswer,
  onRestart,
  onShowJobs,
}: {
  answers: number[];
  result: ReturnType<typeof recommend> | null;
  onAnswer: (choice: number) => void;
  onRestart: () => void;
  onShowJobs: (path: PathId) => void;
}) {
  const step = Math.min(answers.length, GUIDE.length - 1);
  const question = GUIDE[step];

  return (
    <div className="grid gap-5 xl:grid-cols-[480px_minmax(0,1fr)]">
      <section className="panel rounded-panel p-6" aria-labelledby="guide-heading">
        <p className="label-micro">Find your path</p>
        <h2 id="guide-heading" className="headline mt-3 text-2xl">
          {result ? 'Where you could start.' : 'Three questions. No wrong answers.'}
        </h2>

        {!result ? (
          <>
            <div className="mt-6 flex gap-1.5" aria-hidden>
              {GUIDE.map((_, i) => (
                <span key={i} className={cn('h-[3px] flex-1 rounded-full transition-colors duration-500', i < answers.length ? 'bg-bloom' : i === answers.length ? 'bg-ink' : 'bg-line-strong')} />
              ))}
            </div>
            <fieldset className="mt-6">
              <legend className="text-[17px] font-medium">
                <span className="sr-only">Question {step + 1} of {GUIDE.length}: </span>
                {question.question}
              </legend>
              <div className="mt-4 space-y-2">
                {question.options.map((option, i) => (
                  <motion.button
                    key={option.label}
                    type="button"
                    onClick={() => onAnswer(i)}
                    whileHover={{ x: 3 }}
                    className="flex w-full items-center gap-3 rounded-card border border-line bg-surface-raised px-4 py-3 text-left text-sm transition-colors hover:border-line-strong"
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line font-mono text-[11px] text-ink-faint">
                      {i + 1}
                    </span>
                    {option.label}
                  </motion.button>
                ))}
              </div>
            </fieldset>
            <p className="mt-5 text-xs text-ink-faint">Or press V and say “option” and a number.</p>
          </>
        ) : (
          <div className="mt-6 space-y-4">
            {result.paths.map((path, i) => (
              <div key={path.id} className="rounded-card border border-line bg-surface-raised p-4">
                <p className="label-micro">{i === 0 ? 'Best match' : 'Also a good fit'}</p>
                <p className="mt-2 font-medium">{path.title}</p>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                  <span className="text-ink">First step: </span>
                  {path.firstStep}
                </p>
                <button onClick={() => onShowJobs(path.id)} className="mt-3 inline-flex items-center gap-1.5 text-sm text-bloom">
                  See matching jobs <ArrowIcon className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <button onClick={onRestart} className="rounded-full border border-line px-4 py-2 text-sm text-ink-soft transition-colors hover:text-ink">
              Start again
            </button>
          </div>
        )}

      </section>

      <section aria-labelledby="paths-heading">
        <h2 id="paths-heading" className="sr-only">
          Career paths
        </h2>
        <ol className="grid gap-4 sm:grid-cols-2">
          {PATHS.map((path, i) => {
            const count = JOBS.filter((j) => j.paths.includes(path.id)).length;
            const highlighted = result?.paths.some((p) => p.id === path.id);
            return (
              <motion.li
                key={path.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: i * 0.05 }}
                className={cn('panel flex flex-col rounded-panel p-5 transition-colors', highlighted && 'border-bloom/50')}
              >
                <p className="flex items-center justify-between font-mono text-[11px] text-ink-faint">
                  <span>Path {i + 1}</span>
                  {highlighted && <span className="font-sans text-bloom">Matches you</span>}
                </p>
                <h3 className="mt-2 text-[17px] font-medium tracking-tight">{path.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">{path.why}</p>
                <p className="label-micro mt-4">Skills to build</p>
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {path.skills.map((skill) => (
                    <li key={skill} className="rounded-full bg-white/[0.05] px-2.5 py-1 text-xs text-ink-soft">
                      {skill}
                    </li>
                  ))}
                </ul>
                <button
                  onClick={() => onShowJobs(path.id)}
                  className="mt-auto inline-flex items-center gap-1.5 pt-5 text-sm text-ink-soft transition-colors hover:text-ink"
                >
                  {count} open {count === 1 ? 'role' : 'roles'} <ArrowIcon className="h-3.5 w-3.5" />
                </button>
              </motion.li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}

/**
 * "Talk to someone": a counsellor at a partner NGO, requested in one field.
 *
 * The panel is the one light surface in the product, so it reads as a person
 * stepping in rather than another part of the page. It is a real dialog to a
 * screen reader: focus moves into it, Escape closes it, and the confirmation
 * is announced and spoken.
 */
function ConsultExpert({
  open,
  onOpenChange,
  phone,
  onPhone,
  request,
  onSend,
  onCancel,
  error,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  phone: string;
  onPhone: (value: string) => void;
  request: { phone: string; at: number } | null;
  /** Returns what Aster should say back. */
  onSend: () => void;
  onCancel: () => void;
  error: string | null;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const partner = PARTNERS[0].name;

  useEffect(() => {
    if (!open) return;
    boxRef.current?.querySelector<HTMLElement>('input, button')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      onOpenChange(false);
      buttonRef.current?.focus();
    };
    const onClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!boxRef.current?.contains(target) && !buttonRef.current?.contains(target)) onOpenChange(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onClick);
    };
  }, [open, onOpenChange]);

  return (
    <div className="relative">
      <section
        aria-labelledby="expert-heading"
        className="rounded-panel border border-bloom/25 bg-bloom/[0.04] p-6"
      >
        <h2 id="expert-heading" className="text-center text-2xl font-semibold leading-snug tracking-tight">
          Still not sure what
          <br />
          work suits you?
        </h2>

        <button
          ref={buttonRef}
          type="button"
          onClick={() => onOpenChange(!open)}
          aria-expanded={open}
          aria-haspopup="dialog"
          className="mt-6 flex w-full items-center justify-center gap-2.5 rounded-full bg-bloom px-6 py-4 text-base font-semibold text-ground transition-colors hover:bg-bloom-soft"
        >
          <PeopleIcon className="h-5 w-5" />
          {request ? 'A counsellor is calling you' : 'Consult an expert'}
        </button>
      </section>

      <AnimatePresence>
        {open && (
          <motion.div
            ref={boxRef}
            role="dialog"
            aria-label="Talk to a career counsellor"
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-x-0 top-full z-20 mt-3 rounded-panel bg-ink p-5 text-ground shadow-2xl shadow-black/60"
          >
            {/* The little tail that ties the panel to the button. */}
            <span
              aria-hidden
              className="absolute -top-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 bg-ink"
            />
            <p className="text-[11px] uppercase tracking-[0.18em] text-ground/60">{partner}</p>

            {request ? (
              <>
                <p className="mt-3 text-sm leading-relaxed text-ground/80">
                  Requested {timeAgo(request.at)}. A counsellor will call you on {request.phone}{' '}
                  within two working days. The call is free.
                </p>
                <button
                  type="button"
                  onClick={onCancel}
                  className="mt-4 text-sm font-medium underline underline-offset-4"
                >
                  Cancel the request
                </button>
              </>
            ) : (
              <>
                <p className="mt-2 font-medium">Leave your number and they will call you.</p>
                <label htmlFor="expert-phone" className="mt-4 block text-xs text-ground/70">
                  Your mobile number
                </label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    id="expert-phone"
                    inputMode="tel"
                    placeholder="01XXXXXXXXX"
                    value={phone}
                    onChange={(e) => onPhone(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && onSend()}
                    className="min-w-0 flex-1 rounded-card border border-ground/20 bg-ground/5 px-3 py-2.5 text-sm text-ground outline-none placeholder:text-ground/40 focus:border-ground/60"
                  />
                  <button
                    type="button"
                    onClick={onSend}
                    className="shrink-0 rounded-card bg-ground px-4 py-2.5 text-sm font-medium text-ink"
                  >
                    Request
                  </button>
                </div>
                {error && (
                  <p role="alert" className="mt-2 text-sm text-live">
                    {error}
                  </p>
                )}
                <p className="mt-3 text-xs leading-relaxed text-ground/60">
                  Your number goes to the partner NGO only. Say “consult an expert” to open this by
                  voice.
                </p>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Applications({
  applications,
  onOpen,
  onWithdraw,
}: {
  applications: Application[];
  onOpen: (jobId: string) => void;
  onWithdraw: (id: string) => void;
}) {
  if (applications.length === 0) {
    return (
      <section className="panel grid place-items-center rounded-panel px-8 py-20 text-center">
        <BriefcaseIcon className="h-8 w-8 text-ink-faint" />
        <h2 className="headline mt-5 text-2xl">No applications yet.</h2>
        <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-ink-soft">
          When you apply, the partner NGO calls you first to help you prepare. Your applications and
          their status appear here.
        </p>
      </section>
    );
  }

  return (
    <section className="panel rounded-panel" aria-labelledby="apps-heading">
      <h2 id="apps-heading" className="border-b border-line px-5 py-4 text-lg font-medium tracking-tight">
        My applications
      </h2>
      <ul className="divide-y divide-line">
        {applications.map((application) => {
          const job = JOBS.find((j) => j.id === application.jobId);
          if (!job) return null;
          return (
            <li key={application.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{job.title}</p>
                <p className="mt-0.5 text-sm text-ink-soft">{job.org}</p>
                <p className="mt-2 text-xs text-ink-faint">
                  Sent {timeAgo(application.submittedAt)} · interview by {application.interview.toLowerCase()} · {application.phone}
                </p>
              </div>
              <span className="inline-flex items-center gap-2 rounded-full border border-line px-3 py-1.5 text-xs text-ink-soft">
                <span className="animate-pulse-soft h-1.5 w-1.5 rounded-full bg-bloom" aria-hidden />
                {job.partner} will call you
              </span>
              <div className="flex gap-2">
                <button onClick={() => onOpen(job.id)} className="rounded-full border border-line px-3 py-1.5 text-xs transition-colors hover:border-line-strong">
                  View job
                </button>
                <button onClick={() => onWithdraw(application.id)} className="rounded-full px-3 py-1.5 text-xs text-ink-faint transition-colors hover:text-live">
                  Withdraw
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
