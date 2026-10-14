/**
 * Turning what the learner said into a command.
 *
 * Deliberately not a language model. A fixed vocabulary matched in the browser
 * answers instantly, costs nothing, works with the server down, and can never
 * decide to do something the learner did not ask for — which matters more to
 * someone who cannot see what the page just did than to anyone else.
 *
 * It is still forgiving: each command carries many phrasings in English and
 * Bangla, and a phrase only has to appear *somewhere* in the sentence, so
 * "take me to the jobs page" and "চাকরির পাতায় যাও" both land on careers.
 */

export interface VoiceCommand {
  id: string;
  /** Any of these, in either language, triggers the command. */
  phrases: string[];
  /** When true, whatever follows the phrase is handed to `run`. */
  takesArg?: boolean;
  /** What the help list says this does. */
  help?: { en: string; bn: string };
  /** May return something for Aster to say back. */
  run: (arg: string) => void | string | Promise<void | string>;
}

const BANGLA_DIGITS = '০১২৩৪৫৬৭৮৯';

export function normalize(text: string) {
  // NFC folds the two ways of writing "য়" (and similar) into one, so a phrase
  // typed here matches whichever form the recogniser produces.
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[০-৯]/g, (d) => String(BANGLA_DIGITS.indexOf(d)))
    .replace(/[.,!?।;:"'“”‘’()\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const hasBangla = (text: string) => /[ঀ-৿]/.test(text);

/**
 * Where a phrase occurs, or -1. English phrases must sit on word boundaries so
 * "back" does not fire inside "feedback". Bangla attaches case endings to the
 * word itself ("কমিউনিটিতে"), so Bangla phrases match as plain substrings.
 */
function find(text: string, phrase: string) {
  if (hasBangla(phrase)) return text.indexOf(phrase);
  const padded = ` ${text} `;
  const at = padded.indexOf(` ${phrase} `);
  return at === -1 ? -1 : at;
}

export interface Match {
  command: VoiceCommand;
  arg: string;
  score: number;
  /**
   * True when the only thing that matched was one common word buried in a long
   * sentence — "without leaving home" is not a request to go home. The caller
   * checks these against the model before acting on them.
   */
  weak: boolean;
}

/**
 * Best command for an utterance.
 *
 * Longer phrases beat shorter ones ("next page" beats "next"), and a phrase the
 * sentence *starts* with beats one buried inside it — "comment I found a job"
 * is a comment that mentions jobs, not a request to open the jobs page.
 * `layers` runs from lowest to highest priority, so an open dialog's commands
 * win a tie against the page's, and the page's against the global ones.
 */
export function matchCommand(heard: string, layers: VoiceCommand[][]): Match | null {
  const text = normalize(heard);
  if (!text) return null;

  let best: Match | null = null;
  layers.forEach((commands, layer) => {
    for (const command of commands) {
      for (const raw of command.phrases) {
        const phrase = normalize(raw);
        if (!phrase) continue;
        const at = find(text, phrase);
        if (at === -1) continue;

        const score = phrase.length + (at === 0 ? 10 : 0) + layer * 0.01;
        if (best && best.score >= score) continue;
        const arg = command.takesArg ? text.slice(at + phrase.length).trim() : '';
        const weak =
          at > 0 && phrase.split(' ').length === 1 && text.split(' ').length > 5;
        best = { command, arg, score, weak };
      }
    }
  });
  return best;
}

const WORDS: Record<string, number> = {
  one: 1, first: 1, won: 1,
  two: 2, second: 2,
  three: 3, third: 3,
  four: 4, fourth: 4,
  five: 5, fifth: 5,
  six: 6, sixth: 6,
  seven: 7, seventh: 7,
  eight: 8, eighth: 8,
  nine: 9, ninth: 9,
  ten: 10, tenth: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, sixty: 60,
  last: -1,
  এক: 1, প্রথম: 1,
  দুই: 2, দ্বিতীয়: 2,
  তিন: 3, তৃতীয়: 3,
  চার: 4, চতুর্থ: 4,
  পাঁচ: 5, পঞ্চম: 5,
  ছয়: 6, ষষ্ঠ: 6,
  সাত: 7, সপ্তম: 7,
  আট: 8, অষ্টম: 8,
  নয়: 9, নবম: 9,
  দশ: 10, দশম: 10,
  বিশ: 20, ত্রিশ: 30,
  শেষ: -1,
};

/**
 * The first number in an argument: "3", "three", "third", "তিন", "৩".
 * Returns -1 for "last" / "শেষ", and null when there is no number at all.
 */
export function parseNumber(arg: string): number | null {
  const text = normalize(arg);
  const digits = text.match(/\d+/);
  if (digits) return Number(digits[0]);
  for (const word of text.split(' ')) {
    // Bangla numerals take suffixes ("তিনটা", "দুইয়ে"), so match the stem.
    for (const [raw, value] of Object.entries(WORDS)) {
      const key = raw.normalize('NFC');
      if (word === key || (hasBangla(key) && word.startsWith(key))) return value;
    }
  }
  return null;
}

/**
 * Trims the filler people put between a verb and what they actually want:
 * "find me something about photosynthesis" is a search for "photosynthesis".
 */
export function cleanArg(arg: string) {
  let text = arg.trim();
  const fillers = [
    'me', 'us', 'for', 'about', 'on', 'a', 'an', 'the', 'some', 'any',
    'something', 'anything', 'please', 'jobs', 'job', 'posts', 'post', 'lesson', 'lessons',
    'আমাকে', 'আমার', 'জন্য', 'কিছু', 'একটা', 'নিয়ে', 'সম্পর্কে', 'দাও', 'তো',
  ];
  let changed = true;
  while (changed) {
    changed = false;
    for (const filler of fillers) {
      const prefix = `${filler} `;
      if (text.startsWith(prefix)) {
        text = text.slice(prefix.length).trim();
        changed = true;
      }
    }
  }
  return text || arg.trim();
}

/** Resolves a spoken position against a list length: 1-based, "last" allowed. */
export function pickIndex(arg: string, length: number): number | null {
  const n = parseNumber(arg);
  if (n === null || length === 0) return null;
  const index = n === -1 ? length - 1 : n - 1;
  return index >= 0 && index < length ? index : null;
}
