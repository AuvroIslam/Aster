/**
 * Demo data for the careers portal.
 *
 * Every employer and partner NGO here is a placeholder — the listings are
 * shaped like real Bangladeshi postings (salaries in taka, real cities, the
 * support a blind applicant actually needs to know about) so the flow can be
 * judged honestly, but no real organisation is named or implied. The page
 * says so on screen.
 */

export type PathId = 'support' | 'tech' | 'teaching' | 'media' | 'care' | 'office';
export type WorkMode = 'Remote' | 'Hybrid' | 'On-site';
export type JobType = 'Full-time' | 'Part-time' | 'Internship' | 'Contract';

export interface Job {
  id: string;
  title: string;
  org: string;
  /** The NGO that vetted the employer and supports the applicant. */
  partner: string;
  location: string;
  mode: WorkMode;
  type: JobType;
  salary: string;
  postedDays: number;
  deadline: string;
  paths: PathId[];
  summary: string;
  about: string;
  support: string[];
  requirements: string[];
  languages: string;
}

export const PARTNERS = [
  {
    name: 'Pothchola Inclusion Network',
    focus: 'Vets employers, runs mock interviews, and follows up for the first three months.',
  },
  {
    name: 'Shikor Disability Alliance',
    focus: 'Screen-reader and mobility training before a candidate starts work.',
  },
  {
    name: 'Ujjal Skills Foundation',
    focus: 'Short courses in computer skills, spoken English, and customer service.',
  },
];

export const JOBS: Job[] = [
  {
    id: 'j1',
    title: 'Customer Support Agent (Bangla and English)',
    org: 'Meghna Contact Centre Ltd.',
    partner: 'Pothchola Inclusion Network',
    location: 'Dhaka (Banani)',
    mode: 'Hybrid',
    type: 'Full-time',
    salary: '৳22,000 to ৳28,000 a month',
    postedDays: 2,
    deadline: '15 October 2026',
    paths: ['support'],
    summary: 'Answer customer calls for a mobile-services client. Work is done by voice and keyboard.',
    about:
      'You will take inbound calls, solve account and billing questions, and log each call in a CRM that has been tested with NVDA. Three days in the office, two from home after the first month.',
    support: [
      'NVDA installed and configured on your work computer',
      'Paid two-week screen-reader onboarding with a trainer',
      'Shift schedule shared as an accessible document, not an image',
      'Transport allowance for office days',
    ],
    requirements: [
      'HSC or equivalent',
      'Clear spoken Bangla; conversational English',
      'Comfortable typing without looking (25+ words per minute)',
    ],
    languages: 'Bangla, English',
  },
  {
    id: 'j2',
    title: 'Accessibility Tester (Web and Mobile)',
    org: 'Brightpath Software',
    partner: 'Shikor Disability Alliance',
    location: 'Anywhere in Bangladesh',
    mode: 'Remote',
    type: 'Full-time',
    salary: '৳35,000 to ৳50,000 a month',
    postedDays: 4,
    deadline: '30 October 2026',
    paths: ['tech'],
    summary: 'Test apps and websites with a screen reader and report what breaks for blind users.',
    about:
      'Daily screen-reader users are the best accessibility testers there are. You will test client apps with NVDA and TalkBack, write clear bug reports, and join calls with developers to explain the problems.',
    support: [
      'Fully remote, laptop and internet allowance provided',
      'Paid training in WCAG, the accessibility standard used worldwide',
      'All internal tools already checked with screen readers',
    ],
    requirements: [
      'Daily screen-reader user (NVDA, JAWS or TalkBack)',
      'Written English good enough for bug reports',
      'Degree not required; a short practical test replaces it',
    ],
    languages: 'English, Bangla',
  },
  {
    id: 'j3',
    title: 'Braille and Bangla Teacher',
    org: 'Aloghor Resource Centre',
    partner: 'Ujjal Skills Foundation',
    location: 'Chattogram',
    mode: 'On-site',
    type: 'Full-time',
    salary: '৳18,000 to ৳24,000 a month',
    postedDays: 6,
    deadline: '10 October 2026',
    paths: ['teaching'],
    summary: 'Teach Bangla braille and reading to visually impaired children aged 6 to 14.',
    about:
      'Small classes of up to eight students. You will teach braille reading and writing, prepare lessons with the resource teacher, and meet parents once a month.',
    support: [
      'Braille embosser and Perkins brailler available on site',
      'Accommodation support for teachers from outside Chattogram',
      'Mentoring by a senior blind teacher for the first term',
    ],
    requirements: [
      'Bachelor’s degree in any subject (final-year students may apply)',
      'Fluent in Bangla braille',
      'Patience with young learners',
    ],
    languages: 'Bangla',
  },
  {
    id: 'j4',
    title: 'Audio Transcriber (Bangla)',
    org: 'Kotha Media Lab',
    partner: 'Pothchola Inclusion Network',
    location: 'Anywhere in Bangladesh',
    mode: 'Remote',
    type: 'Part-time',
    salary: '৳12,000 to ৳18,000 a month',
    postedDays: 1,
    deadline: '5 November 2026',
    paths: ['media', 'office'],
    summary: 'Turn Bangla interviews and podcasts into accurate written transcripts.',
    about:
      'Flexible hours, around 20 per week. Good listening is the whole job, and many of our best transcribers are blind. Files arrive by email; you return them as plain text.',
    support: [
      'Choose your own hours',
      'Keyboard-only audio player with speed control',
      'Paid per finished hour of audio, with a guaranteed monthly minimum',
    ],
    requirements: ['Excellent Bangla spelling', 'Own computer or smartphone with a keyboard', 'Reliable internet'],
    languages: 'Bangla',
  },
  {
    id: 'j5',
    title: 'Helpline Counsellor (Trainee)',
    org: 'Shanti Helpline Trust',
    partner: 'Shikor Disability Alliance',
    location: 'Dhaka (Mohammadpur)',
    mode: 'On-site',
    type: 'Full-time',
    salary: '৳25,000 to ৳32,000 a month',
    postedDays: 9,
    deadline: '20 October 2026',
    paths: ['care', 'support'],
    summary: 'Listen to and support callers on an emotional-wellbeing helpline, after full training.',
    about:
      'A three-month paid training programme, then supervised shifts. Every call is supported by a clinical supervisor. You are a trained listener, not a replacement for a doctor.',
    support: [
      'Paid training, including a course in basic counselling skills',
      'Case notes system tested with screen readers',
      'Weekly group supervision and wellbeing support for staff',
    ],
    requirements: [
      'Bachelor’s degree, preferably in psychology or social work',
      'Calm, patient listener',
      'Willing to work some evening shifts',
    ],
    languages: 'Bangla, English',
  },
  {
    id: 'j6',
    title: 'Junior Data Entry Operator',
    org: 'Karnaphuli Logistics',
    partner: 'Ujjal Skills Foundation',
    location: 'Narayanganj',
    mode: 'On-site',
    type: 'Full-time',
    salary: '৳16,000 to ৳20,000 a month',
    postedDays: 3,
    deadline: '12 October 2026',
    paths: ['office'],
    summary: 'Keep shipment records up to date in spreadsheets, using a screen reader.',
    about:
      'Enter and check shipment details in Excel and a web system. The team has worked with a blind colleague before and has set up keyboard shortcuts for every screen.',
    support: [
      'Screen reader and Excel training on the job',
      'Quiet desk and a headset',
      'Office pickup point on the main road',
    ],
    requirements: ['SSC or equivalent', 'Basic Excel (or willingness to learn)', 'Accurate typing'],
    languages: 'Bangla',
  },
  {
    id: 'j7',
    title: 'Assistive Technology Trainer',
    org: 'Include BD Collective',
    partner: 'Shikor Disability Alliance',
    location: 'Sylhet and Rajshahi',
    mode: 'On-site',
    type: 'Contract',
    salary: '৳30,000 a month (12-month contract)',
    postedDays: 12,
    deadline: '8 October 2026',
    paths: ['teaching', 'tech'],
    summary: 'Teach other blind and low-vision people to use smartphones, screen readers and the internet.',
    about:
      'Run small group courses at partner schools and training centres. You will travel between two districts; travel and stay are paid for.',
    support: [
      'Travel costs and accommodation paid',
      'A sighted co-trainer for every course',
      'Ready-made course materials in braille and audio',
    ],
    requirements: [
      'Confident with NVDA and TalkBack',
      'Experience teaching or helping others is a plus',
      'HSC or above',
    ],
    languages: 'Bangla',
  },
  {
    id: 'j8',
    title: 'Radio Presenter Trainee',
    org: 'Tistapar Community Radio',
    partner: 'Pothchola Inclusion Network',
    location: 'Rangpur',
    mode: 'On-site',
    type: 'Internship',
    salary: '৳8,000 a month stipend (6 months)',
    postedDays: 5,
    deadline: '25 October 2026',
    paths: ['media'],
    summary: 'Learn to present and produce a weekly programme for a local community radio station.',
    about:
      'A six-month paid internship. You will co-host a weekly show on education and disability rights, learn audio editing by keyboard, and interview guests.',
    support: [
      'Studio desk with tactile markers',
      'Audio editing software that works with a screen reader',
      'Chance of a permanent presenter role',
    ],
    requirements: ['Clear speaking voice', 'Curiosity about your community', 'Any education level'],
    languages: 'Bangla',
  },
  {
    id: 'j9',
    title: 'Therapeutic Massage Assistant',
    org: 'Arogya Wellness Centre',
    partner: 'Ujjal Skills Foundation',
    location: 'Dhaka (Dhanmondi)',
    mode: 'On-site',
    type: 'Full-time',
    salary: '৳20,000 to ৳26,000 a month, plus service bonus',
    postedDays: 7,
    deadline: '18 October 2026',
    paths: ['care'],
    summary: 'Provide therapeutic massage after a funded certification course.',
    about:
      'Complete a funded eight-week course, then work alongside a licensed physiotherapist. Separate spaces and female therapists for female clients.',
    support: [
      'Course fees paid by the partner NGO',
      'Tactile layout of every treatment room',
      'Fixed working hours, 6 days a week',
    ],
    requirements: ['SSC or equivalent', 'Good physical health', 'Friendly with clients'],
    languages: 'Bangla',
  },
  {
    id: 'j10',
    title: 'Junior Web Developer',
    org: 'Codebari Studio',
    partner: 'Shikor Disability Alliance',
    location: 'Anywhere in Bangladesh',
    mode: 'Remote',
    type: 'Full-time',
    salary: '৳30,000 to ৳45,000 a month',
    postedDays: 10,
    deadline: '2 November 2026',
    paths: ['tech'],
    summary: 'Build websites in HTML, CSS and JavaScript with a small remote team.',
    about:
      'Our lead developer uses a screen reader, so the whole workflow (code editor, code review, chat) already works with one. You will build and fix client websites.',
    support: [
      'VS Code with screen reader settings pre-configured',
      'Pair programming with a blind senior developer',
      'Flexible hours and fully remote',
    ],
    requirements: [
      'Basic HTML, CSS and JavaScript (a small project is enough)',
      'Comfortable with a screen reader',
      'Willing to learn Git',
    ],
    languages: 'English, Bangla',
  },
  {
    id: 'j11',
    title: 'Bangla Content Writer',
    org: 'Kotha Media Lab',
    partner: 'Pothchola Inclusion Network',
    location: 'Anywhere in Bangladesh',
    mode: 'Remote',
    type: 'Part-time',
    salary: '৳15,000 a month',
    postedDays: 14,
    deadline: '28 October 2026',
    paths: ['media'],
    summary: 'Write short articles and social posts in Bangla for education websites.',
    about:
      'Four to five short pieces a week on study tips, careers and technology. Editing feedback is given as text comments, never as marks on a picture.',
    support: ['Topics sent a week ahead', 'Work from home', 'Editor available on call'],
    requirements: ['Strong written Bangla', 'A sample of your writing', 'Meet weekly deadlines'],
    languages: 'Bangla',
  },
  {
    id: 'j12',
    title: 'Bank Call Centre Officer',
    org: 'Shapla Finance PLC',
    partner: 'Ujjal Skills Foundation',
    location: 'Dhaka (Motijheel)',
    mode: 'On-site',
    type: 'Full-time',
    salary: '৳28,000 to ৳35,000 a month',
    postedDays: 8,
    deadline: '22 October 2026',
    paths: ['support', 'office'],
    summary: 'Help customers with accounts and mobile banking over the phone.',
    about:
      'Answer customer questions about accounts, cards and mobile banking. The bank has reserved roles for candidates with disabilities in this intake.',
    support: [
      'JAWS licence and training provided',
      'Accessible internal knowledge base',
      'Office transport from main pickup points',
    ],
    requirements: ['Bachelor’s degree in any subject', 'Clear spoken Bangla and English', 'Basic computer skills'],
    languages: 'Bangla, English',
  },
];

export interface CareerPath {
  id: PathId;
  title: string;
  titleBn: string;
  why: string;
  skills: string[];
  firstStep: string;
}

export const PATHS: CareerPath[] = [
  {
    id: 'support',
    title: 'Customer and phone support',
    titleBn: 'গ্রাহক ও ফোন সাপোর্ট',
    why: 'The work happens by voice and keyboard, and demand is steady in banks, telecoms and online shops.',
    skills: ['Clear spoken Bangla and English', 'Fast touch typing', 'Staying calm with upset callers'],
    firstStep: 'Practise touch typing to 25 words a minute and record yourself answering three common customer questions.',
  },
  {
    id: 'tech',
    title: 'Software and accessibility testing',
    titleBn: 'সফটওয়্যার ও অ্যাক্সেসিবিলিটি টেস্টিং',
    why: 'A daily screen-reader user notices accessibility problems that sighted testers miss. It pays well and is often remote.',
    skills: ['Advanced screen-reader use', 'Written English for reports', 'Basic HTML for developers'],
    firstStep: 'Test five websites you use with NVDA and write down, in plain words, one thing that blocked you on each.',
  },
  {
    id: 'teaching',
    title: 'Teaching and training',
    titleBn: 'শিক্ষকতা ও প্রশিক্ষণ',
    why: 'Blind teachers are role models for blind students, and schools and NGOs are actively looking for them.',
    skills: ['Braille', 'Explaining step by step', 'Patience'],
    firstStep: 'Offer to tutor one younger student for a month, and keep notes on what worked.',
  },
  {
    id: 'media',
    title: 'Writing, audio and radio',
    titleBn: 'লেখা, অডিও ও রেডিও',
    why: 'Listening and speaking are the core skills. Much of the work can be done from home.',
    skills: ['Strong Bangla', 'Good listening', 'Audio editing with a keyboard'],
    firstStep: 'Write or record one short piece a week for a month and share it here in the community for feedback.',
  },
  {
    id: 'care',
    title: 'Counselling and wellbeing',
    titleBn: 'কাউন্সেলিং ও সুস্থতা',
    why: 'Careful listening and empathy matter more than sight, and there is always formal training and supervision.',
    skills: ['Listening without judging', 'Keeping things confidential', 'Taking care of yourself too'],
    firstStep: 'Look for a short basic counselling or peer-support course, and volunteer a few hours a week.',
  },
  {
    id: 'office',
    title: 'Office and data work',
    titleBn: 'অফিস ও ডেটা কাজ',
    why: 'Spreadsheets and forms are fully usable with a screen reader once you know the shortcuts.',
    skills: ['Excel with a screen reader', 'Accuracy', 'Email'],
    firstStep: 'Learn ten Excel keyboard shortcuts with NVDA and build a small budget sheet for your family.',
  },
];

export interface GuideQuestion {
  question: string;
  questionBn: string;
  options: { label: string; labelBn: string; paths: PathId[]; remote?: boolean }[];
}

/** Three questions — enough to narrow six paths to two without feeling like a test. */
export const GUIDE: GuideQuestion[] = [
  {
    question: 'What do you enjoy most?',
    questionBn: 'আপনি সবচেয়ে বেশি কী করতে ভালোবাসেন?',
    options: [
      { label: 'Talking with people and helping them', labelBn: 'মানুষের সাথে কথা বলা ও সাহায্য করা', paths: ['support', 'care'] },
      { label: 'Working with computers', labelBn: 'কম্পিউটার নিয়ে কাজ', paths: ['tech', 'office'] },
      { label: 'Explaining things to others', labelBn: 'অন্যদের কিছু বুঝিয়ে বলা', paths: ['teaching', 'care'] },
      { label: 'Writing, speaking or music', labelBn: 'লেখা, কথা বলা বা গান', paths: ['media', 'teaching'] },
    ],
  },
  {
    question: 'How comfortable are you with a screen reader?',
    questionBn: 'স্ক্রিন রিডার ব্যবহারে আপনি কতটা স্বচ্ছন্দ?',
    options: [
      { label: 'Just starting out', labelBn: 'সবে শুরু করেছি', paths: ['support', 'care', 'teaching', 'media'] },
      { label: 'I use one every day', labelBn: 'প্রতিদিন ব্যবহার করি', paths: ['office', 'support', 'media'] },
      { label: 'Advanced: keyboard shortcuts for everything', labelBn: 'দক্ষ: সব কাজ কিবোর্ডে করি', paths: ['tech', 'office'] },
    ],
  },
  {
    question: 'Where would you like to work?',
    questionBn: 'আপনি কোথায় কাজ করতে চান?',
    options: [
      { label: 'From home', labelBn: 'বাসা থেকে', paths: ['tech', 'media'], remote: true },
      { label: 'In an office near home', labelBn: 'বাসার কাছে অফিসে', paths: ['support', 'office', 'teaching', 'care'], remote: false },
      { label: 'Either is fine', labelBn: 'যেকোনোটাই চলবে', paths: [] },
    ],
  },
];

/** Which paths the guide's answers point to, strongest first. */
export function recommend(answers: number[]) {
  const score = new Map<PathId, number>();
  let remote: boolean | undefined;
  answers.forEach((choice, q) => {
    const option = GUIDE[q]?.options[choice];
    if (!option) return;
    // The first question — what they enjoy — counts double.
    option.paths.forEach((p) => score.set(p, (score.get(p) ?? 0) + (q === 0 ? 2 : 1)));
    if (option.remote !== undefined) remote = option.remote;
  });
  const paths = PATHS.filter((p) => score.has(p.id))
    .sort((a, b) => (score.get(b.id) ?? 0) - (score.get(a.id) ?? 0))
    .slice(0, 2);
  const jobs = JOBS.filter((job) => job.paths.some((p) => paths.some((path) => path.id === p)))
    .filter((job) => remote === undefined || (remote ? job.mode === 'Remote' : job.mode !== 'Remote'))
    .slice(0, 4);
  return { paths, jobs };
}
