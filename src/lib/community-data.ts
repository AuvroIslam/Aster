/**
 * Seed posts for the community.
 *
 * Written the way members of a Bangladeshi blind students' group actually
 * write — half in Bangla, half in English, practical and personal. Names are
 * invented. Replies share experience rather than claiming facts about specific
 * shops or offices, because a wrong address costs a blind person a wasted trip.
 */

export type CategoryId = 'relationships' | 'careers' | 'education' | 'technology' | 'daily' | 'mobility';

export const CATEGORIES: { id: CategoryId; label: string; labelBn: string; keywords: string[] }[] = [
  { id: 'relationships', label: 'Relationships', labelBn: 'সম্পর্ক', keywords: ['relationship', 'marriage', 'marry', 'family', 'love', 'বিয়ে', 'সম্পর্ক', 'পরিবার', 'ভালোবাসা'] },
  { id: 'careers', label: 'Careers', labelBn: 'ক্যারিয়ার', keywords: ['career', 'job', 'work', 'bcs', 'interview', 'চাকরি', 'ক্যারিয়ার', 'কাজ'] },
  { id: 'education', label: 'Education', labelBn: 'পড়াশোনা', keywords: ['study', 'exam', 'school', 'university', 'scribe', 'braille', 'book', 'পড়াশোনা', 'পরীক্ষা', 'বই', 'ব্রেইল', 'শ্রুতিলেখক'] },
  { id: 'technology', label: 'Technology', labelBn: 'প্রযুক্তি', keywords: ['phone', 'nvda', 'talkback', 'screen reader', 'computer', 'app', 'coding', 'ফোন', 'কম্পিউটার', 'স্ক্রিন রিডার', 'অ্যাপ'] },
  { id: 'daily', label: 'Daily life', labelBn: 'দৈনন্দিন', keywords: ['buy', 'shop', 'cook', 'money', 'where', 'কোথায়', 'কিনতে', 'রান্না', 'টাকা'] },
  { id: 'mobility', label: 'Getting around', labelBn: 'চলাফেরা', keywords: ['cane', 'road', 'bus', 'travel', 'alone', 'ছড়ি', 'রাস্তা', 'বাস', 'একা', 'যাতায়াত'] },
];

export interface Comment {
  id: string;
  author: string;
  body: string;
  /** Minutes before "now" for seed data; a real timestamp for new comments. */
  at: number;
  helpful: number;
  mine?: boolean;
}

export interface Post {
  id: string;
  title: string;
  body: string;
  author: string;
  category: CategoryId;
  at: number;
  helpful: number;
  comments: Comment[];
  mine?: boolean;
}

const HOUR = 60;
const DAY = 24 * HOUR;

/**
 * Seed timestamps are stored as "minutes ago" and turned into real times when
 * the page loads, so the feed always looks alive rather than frozen on the
 * day it was written.
 */
export const SEED_POSTS: Post[] = [
  {
    id: 'p1',
    title: 'As a blind person, what do you think about marriage? Would you marry a blind or a sighted person?',
    body: 'My family has started talking about marriage. Some relatives say I should marry a sighted person “so someone can take care of you”. I don’t want to be taken care of. I want a partner. For those of you who are married, or thinking about it, what did you decide and why?',
    author: 'Nusrat J.',
    category: 'relationships',
    at: 3 * HOUR,
    helpful: 41,
    comments: [
      {
        id: 'c1',
        author: 'Rafiq H.',
        body: 'Married eight years, my wife is also blind. People said two blind people cannot run a house. We cook, we pay bills, we raised a daughter. What matters is whether you respect each other, not who can see.',
        at: 2 * HOUR,
        helpful: 33,
      },
      {
        id: 'c2',
        author: 'Tania A.',
        body: 'আমার স্বামী দেখতে পান। সুবিধা আছে, কিন্তু প্রথমে উনি সব কাজ নিজে করে দিতে চাইতেন। বলতে হয়েছে যে আমি নিজের কাজ নিজে করতে চাই। যাকেই বিয়ে করুন, এই কথাটা শুরুতেই পরিষ্কার করে নেবেন।',
        at: 2 * HOUR,
        helpful: 27,
      },
      {
        id: 'c3',
        author: 'Anonymous',
        body: 'Honest answer: I worry a sighted partner would eventually see me as a burden. Is that fear just in my head?',
        at: 90,
        helpful: 12,
      },
      {
        id: 'c4',
        author: 'Rafiq H.',
        body: 'It is a real fear and a common one. The right person does not make you feel that way. Talk about it openly before marriage, not after.',
        at: 70,
        helpful: 18,
      },
    ],
  },
  {
    id: 'p2',
    title: 'What is your career goal? Do you think blindness will be a barrier?',
    body: 'I am in my second year of English at a public university. I want to be a lecturer, but every time I say it, someone asks how I will check exam scripts. What are your goals, and what barriers have you actually faced, not the ones people warned you about?',
    author: 'Mahin R.',
    category: 'careers',
    at: 7 * HOUR,
    helpful: 36,
    comments: [
      {
        id: 'c5',
        author: 'Sadia K.',
        body: 'I work as an accessibility tester for a software company, fully remote. The barrier was never the work itself, it was getting the first interview. Once they saw me test their app, the questions stopped.',
        at: 6 * HOUR,
        helpful: 29,
      },
      {
        id: 'c6',
        author: 'Imran B.',
        body: 'শিক্ষক হতে চাই। খাতা দেখার জন্য সহকারী রাখা যায়, আর এখন অনেকে টাইপ করে উত্তর জমা দেয়, সেটা স্ক্রিন রিডারে পড়া যায়। বাধা আছে, তবে সমাধানও আছে।',
        at: 5 * HOUR,
        helpful: 21,
      },
      {
        id: 'c7',
        author: 'Farhana T.',
        body: 'Blindness is not the barrier, other people’s assumptions are. Build one skill you can demonstrate in five minutes. That answers the question before they ask it.',
        at: 4 * HOUR,
        helpful: 24,
      },
    ],
  },
  {
    id: 'p3',
    title: 'Where can I find a braille board (slate and stylus) in Dhaka?',
    body: 'My old slate broke and I have exams next month. Where do people in Dhaka buy a slate and stylus, or a braille writer? Second-hand is fine.',
    author: 'Sabbir M.',
    category: 'daily',
    at: 1 * DAY,
    helpful: 19,
    comments: [
      {
        id: 'c8',
        author: 'Rumana S.',
        body: 'Ask the resource teacher at your school or any integrated school for the blind. They usually know who sells slates and styluses, and sometimes have spares.',
        at: 22 * HOUR,
        helpful: 14,
      },
      {
        id: 'c9',
        author: 'Tanvir A.',
        body: 'আমি একটা পুরনো Perkins ব্রেইলার বিক্রি করব, ভালো অবস্থায় আছে। মিরপুরে থাকি। কমেন্টে জানালে যোগাযোগ করব।',
        at: 20 * HOUR,
        helpful: 9,
      },
      {
        id: 'c10',
        author: 'Anonymous',
        body: 'Organisations working with blind people sometimes distribute slates free before exams. Worth calling a few before you buy.',
        at: 18 * HOUR,
        helpful: 11,
      },
    ],
  },
  {
    id: 'p4',
    title: 'NVDA তে বাংলা পড়ার জন্য কোন ভয়েস সবচেয়ে ভালো?',
    body: 'eSpeak এর বাংলা খুব যান্ত্রিক শোনায়, দ্রুত পড়লে কিছু বোঝা যায় না। আপনারা কোন ভয়েস ব্যবহার করেন?',
    author: 'Arif H.',
    category: 'technology',
    at: 2 * DAY,
    helpful: 24,
    comments: [
      {
        id: 'c11',
        author: 'Sadia K.',
        body: 'ওয়েবসাইট পড়ার জন্য আমি Microsoft Edge এর Read Aloud ব্যবহার করি। Nabanita আর Pradeep ভয়েস অনেক স্বাভাবিক। NVDA তে eSpeak রাখি কারণ দ্রুত পড়তে ওটাই ভালো।',
        at: 2 * DAY - 3 * HOUR,
        helpful: 17,
      },
      {
        id: 'c12',
        author: 'Mahin R.',
        body: 'Same here. Edge natural voices for long reading, eSpeak for speed. You get used to eSpeak after a month, honestly.',
        at: 2 * DAY - 5 * HOUR,
        helpful: 8,
      },
    ],
  },
  {
    id: 'p5',
    title: 'How do you use mobile banking safely with TalkBack?',
    body: 'I want to send money myself instead of asking my brother every time. I’m scared of typing my PIN in public with TalkBack reading it out. How do you do it?',
    author: 'Mitu D.',
    category: 'technology',
    at: 3 * DAY,
    helpful: 31,
    comments: [
      {
        id: 'c13',
        author: 'Farhana T.',
        body: 'Always use earphones. TalkBack speaks only into them. And never let anyone “help” by holding your phone while you enter the PIN.',
        at: 3 * DAY - 2 * HOUR,
        helpful: 26,
      },
      {
        id: 'c14',
        author: 'Rafiq H.',
        body: 'Practise the whole flow at home with a small amount first. After two or three times you will know every screen by heart.',
        at: 3 * DAY - 4 * HOUR,
        helpful: 15,
      },
      {
        id: 'c15',
        author: 'Anonymous',
        body: 'কেউ ফোন করে PIN বা OTP চাইলে কখনো দেবেন না, যত বিশ্বাসযোগ্যই শোনাক। আমার সাথে একবার এমন হয়েছিল।',
        at: 3 * DAY - 6 * HOUR,
        helpful: 22,
      },
    ],
  },
  {
    id: 'p6',
    title: 'University admission test: how did you arrange a scribe?',
    body: 'Admission season is coming. For those who already went through it: how early did you apply for a scribe, and what documents did they ask for?',
    author: 'Rakib U.',
    category: 'education',
    at: 4 * DAY,
    helpful: 28,
    comments: [
      {
        id: 'c16',
        author: 'Imran B.',
        body: 'Read the admission circular carefully. The rules for writers are usually in it, and they differ by university. Apply as early as the circular allows and keep copies of everything.',
        at: 4 * DAY - HOUR,
        helpful: 20,
      },
      {
        id: 'c17',
        author: 'Rumana S.',
        body: 'শ্রুতিলেখকের সাথে আগে কয়েকবার প্র্যাকটিস করুন। কীভাবে বলবেন, কীভাবে ভুল ঠিক করাবেন, এগুলো আগে থেকে ঠিক করা থাকলে পরীক্ষার হলে সময় বাঁচে।',
        at: 4 * DAY - 3 * HOUR,
        helpful: 16,
      },
    ],
  },
  {
    id: 'p7',
    title: 'পরিবার একা বাইরে যেতে দেয় না। কীভাবে বোঝাবো?',
    body: 'আমার বয়স ২০। বাবা-মা ভয় পান, তাই কোথাও একা যেতে দেন না। আমি সাদা ছড়ি নিয়ে চলা শিখতে চাই। আপনারা পরিবারকে কীভাবে রাজি করিয়েছেন?',
    author: 'Anonymous',
    category: 'mobility',
    at: 5 * DAY,
    helpful: 34,
    comments: [
      {
        id: 'c18',
        author: 'Tania A.',
        body: 'ছোট থেকে শুরু করুন। প্রথমে বাসার সামনের দোকান, তারপর মসজিদ বা বাজার। প্রতিবার ফিরে এসে বাবা-মাকে বলুন কী হলো। ধীরে ধীরে ওনাদের ভয় কমবে।',
        at: 5 * DAY - 2 * HOUR,
        helpful: 25,
      },
      {
        id: 'c19',
        author: 'Tanvir A.',
        body: 'An orientation and mobility trainer helped me a lot. My parents trusted a trainer more than they trusted me at first. Ask a school for the blind if they know one.',
        at: 5 * DAY - 5 * HOUR,
        helpful: 18,
      },
    ],
  },
  {
    id: 'p8',
    title: 'Learning to code as a blind student: where do I start?',
    body: 'I study accounting but I’m interested in programming. Is it realistic to learn with a screen reader? Which language is easiest to hear?',
    author: 'Shakil N.',
    category: 'technology',
    at: 6 * DAY,
    helpful: 22,
    comments: [
      {
        id: 'c20',
        author: 'Sadia K.',
        body: 'Very realistic. Python is a good start because it reads almost like English. VS Code works well with NVDA once you turn on its screen reader mode.',
        at: 6 * DAY - HOUR,
        helpful: 19,
      },
      {
        id: 'c21',
        author: 'Mahin R.',
        body: 'Set NVDA to announce indentation as tones. Took me a week to get used to and now I can’t live without it.',
        at: 6 * DAY - 4 * HOUR,
        helpful: 13,
      },
    ],
  },
  {
    id: 'p9',
    title: 'Low vision here. How do you read the whiteboard in class?',
    body: 'I can see large text up close but the board is a blur from the second row. Teachers forget to read out what they write.',
    author: 'Priya S.',
    category: 'education',
    at: 8 * DAY,
    helpful: 17,
    comments: [
      {
        id: 'c22',
        author: 'Farhana T.',
        body: 'I take a photo of the board with my phone and zoom in. Ask the teacher at the start of term. Most say yes when you explain why.',
        at: 8 * DAY - 2 * HOUR,
        helpful: 14,
      },
      {
        id: 'c23',
        author: 'Rakib U.',
        body: 'For YouTube lectures, Aster describes what’s on screen. Doesn’t fix the classroom, but it helps with revision.',
        at: 8 * DAY - 3 * HOUR,
        helpful: 6,
      },
    ],
  },
  {
    id: 'p10',
    title: 'সাদা ছড়ি নিয়ে রাস্তা পার হওয়ার অভিজ্ঞতা কেমন?',
    body: 'ঢাকায় রাস্তা পার হওয়া আমার সবচেয়ে বড় ভয়। কেউ কি কোনো কৌশল শেয়ার করবেন?',
    author: 'Sabbir M.',
    category: 'mobility',
    at: 10 * DAY,
    helpful: 20,
    comments: [
      {
        id: 'c24',
        author: 'Rafiq H.',
        body: 'ছড়ি উঁচু করে ধরুন যাতে গাড়ির চালক দেখতে পান। আর কাছের কাউকে জিজ্ঞেস করতে লজ্জা পাবেন না। বেশিরভাগ মানুষ খুশি হয়েই সাহায্য করে।',
        at: 10 * DAY - 2 * HOUR,
        helpful: 15,
      },
    ],
  },
  {
    id: 'p11',
    title: 'Good Bangla audiobooks for exam preparation?',
    body: 'Looking for Bangla audiobooks or recorded lectures for HSC-level subjects. Physics and chemistry especially.',
    author: 'Mitu D.',
    category: 'education',
    at: 12 * DAY,
    helpful: 12,
    comments: [
      {
        id: 'c25',
        author: 'Imran B.',
        body: 'Many teachers post full chapters on YouTube in Bangla. With Aster you can hear the diagrams described too, and it has a Bangla physics lesson ready to try.',
        at: 12 * DAY - HOUR,
        helpful: 9,
      },
    ],
  },
  {
    id: 'p12',
    title: 'Anyone preparing for BCS? How is the exam arranged for visually impaired candidates?',
    body: 'Planning to sit for BCS next year. Would love to hear from anyone who has done it: scribe, extra time, the viva.',
    author: 'Shakil N.',
    category: 'careers',
    at: 14 * DAY,
    helpful: 25,
    comments: [
      {
        id: 'c26',
        author: 'Anonymous',
        body: 'Check the latest circular for the rules on scribes and extra time, and state your disability clearly in the application, because arrangements depend on it.',
        at: 14 * DAY - 3 * HOUR,
        helpful: 17,
      },
      {
        id: 'c27',
        author: 'Rumana S.',
        body: 'ভাইভাতে আত্মবিশ্বাস সবচেয়ে জরুরি। কীভাবে কাজ করবেন, কোন সফটওয়্যার আর কোন পদ্ধতিতে, সেটা পরিষ্কারভাবে বলতে পারলে বোর্ড অনেক সহজ হয়।',
        at: 14 * DAY - 6 * HOUR,
        helpful: 13,
      },
    ],
  },
];

/** Guesses a category from what someone said, for posts made by voice. */
export function guessCategory(text: string): CategoryId {
  const lower = text.toLowerCase();
  let best: CategoryId = 'daily';
  let hits = 0;
  for (const category of CATEGORIES) {
    // "Daily life" words ("where", "buy") turn up in every kind of question,
    // so they count for less than a specific word like "cane" or "exam".
    const weight = category.id === 'daily' ? 0.5 : 1;
    const count = category.keywords.filter((k) => lower.includes(k)).length * weight;
    if (count > hits || (count > 0 && count === hits && best === 'daily')) {
      hits = count;
      best = category.id;
    }
  }
  return best;
}
