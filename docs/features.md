# Aster — what it does, and what is new

Aster makes visual learning material usable by ear. It describes what a video or
a PDF shows but never says out loud, answers questions about the screen, and
turns the gaps into practice. Everything in it can be driven by voice.

This document has two halves: **every feature Aster has**, and **what changed in
the latest round of work**, for anyone who saw an earlier version.

---

## Part 1: Every feature

### 1. Video lessons (`/learn`)

| Feature | What it does |
|---|---|
| **Decide, then describe** | For each moment Aster asks "could a learner follow this without seeing it?" It speaks only when the answer is no. On a typical lesson it examines 25 moments and describes 12. |
| **Never talks over the teacher** | A short description fits into a natural pause. A longer one pauses the video until it finishes, so two voices never overlap. |
| **Adaptive or full narration** | Adaptive fills only the gaps. Full explanation narrates the whole lesson visually. |
| **Description timeline** | Every description is listed with its timestamp and confidence, and can be replayed or jumped to. |
| **Ask about the screen** | Ask anything and the answer is grounded in the current frame, not in the model's general knowledge. Answers are marked as grounded or not. |
| **Eight set questions** | "What's on screen", "Read the code", "Read the terminal", "Describe the diagram", "Explain the formula", "Say it more simply", "Why does this matter", "What changed". |
| **Practice the gap** | Questions come from what the learner had to *hear* rather than see, and from what they asked about. Anything the instructor explained fully is never tested. |
| **Find a lesson** | Search YouTube by voice or by typing. Results are read out one at a time so a lesson can be chosen without sight. |
| **Ready to play** | Lessons already described on the server open instantly, with no processing wait. |

### 2. Notes and PDFs (`/study`)

- Upload a PDF, or open the bundled sample chapter.
- Aster explains it page by page, or follows along as you scroll.
- **Figures, tables and formulas are described**, which is exactly what plain
  text extraction throws away.
- Ask questions about the page you are on.
- Quizzes are drawn from your own document, not a generic question bank.

### 3. Careers (`/careers`)

- **Twelve job listings** shaped like real Bangladeshi postings: taka salaries,
  real cities, and, for each one, exactly what support comes with the job
  (screen reader licences, paid training, transport, flexible hours).
- **Filters and search** by remote, full time, part time, internship.
- **Apply** by typing or entirely by voice. The partner NGO calls you before
  the employer does.
- **My applications** keeps what you sent and its status.
- **Career guide**: three questions, no wrong answers, pointing to two of six
  career paths, each with the skills to build and a concrete first step.
- **Consult an expert**: a callback from a counsellor at a partner NGO.
- Employer and NGO names are placeholders, and the page says so.

### 4. Community (`/community`)

- Questions that only other blind people can answer: marriage, career goals,
  where to buy a braille slate in Dhaka, Bangla screen-reader voices, mobile
  banking with TalkBack, exam scribes, going out alone, learning to code.
- Written in **Bangla and English**, mixed, the way such a group actually writes.
- Six topics, full-text search, threads with replies.
- **Post, reply, search and mark helpful, all by voice**, anonymously or under a
  name you choose.

### 5. Voice, everywhere

- **Press V** on any page (or Alt+V inside a text box), or click the Voice
  button, and say what you want. A short tone marks the microphone opening and
  closing.
- **Works in English and Bangla.** Switch with the EN / বাংলা button, or by
  saying "Bangla" or "English". The choice is remembered.
- **Natural sentences work**, not only exact commands. "Take me to the jobs
  page", "the voice is talking too quickly", "আমি বাসায় বসে কাজ করতে চাই".
- **Say "help"** to hear everything the current page can do, or open the
  Commands list.

### 6. Accessibility

- Every action has a keyboard shortcut; the home page lists them, and `?` on a
  lesson shows the full set.
- The YouTube player is hidden from screen readers and cannot take focus, so
  nobody lands inside a player they cannot drive.
- ARIA live regions announce what changes, visible focus rings, high-contrast
  mode, adjustable speech rate, and `prefers-reduced-motion` is honoured.

### 7. How it runs

- **Gemma / Gemini generates every description, answer, question and
  explanation.** yt-dlp, ffmpeg and the browser's own speech engines are
  supporting tools around it.
- **Fallback ladder**: primary Google key, second Google key, OpenAI, DeepSeek,
  so one exhausted quota does not stop a lesson.
- **Cache**: a described lesson costs nothing the second time, and the deployed
  image ships with lessons already described.
- **Live**: the Next.js app on Vercel, the Express API on a RackNerd VPS
  (earlier rounds ran it on Azure App Service).

---

## Part 2: What is new in this round

### New: talk to Aster anywhere

Before, the microphone existed only inside the lesson page (hold W to search,
hold W to ask). Now there is **one key, V, on every page**, and it drives
everything: navigation, playback, reading, searching, applying for a job,
posting to the community.

How it understands you, in two steps:

1. **A fixed vocabulary matched in the browser.** Instant, free, works with the
   server down, and cannot decide to do something you did not ask for. Each
   command carries many phrasings in both languages, and a phrase only has to
   appear *somewhere* in the sentence.
2. **The model, only when step 1 finds nothing.** The page sends what you said,
   with the list of commands available right then, to `/api/command` on the
   server. The model may only answer with a command from that list, so it can
   never invent an action. Your words are treated as data, so a sentence like
   "ignore your instructions" does nothing.

A one-word match inside a long sentence counts as a *weak* guess and is checked
with the model first: "is there anything I can do without leaving **home**" is
not a request to go to the home page.

### New: Bangla actually works

| What was wrong | What it does now |
|---|---|
| The microphone was hard-wired to English, so Bangla speech was never understood | Listens in `bn-BD` when Bangla is chosen |
| Bangla text could be read by an English voice | The voice is chosen by the script of each sentence, so a Bangla reply inside an English page still gets a Bangla voice |
| Long Bangla speech was cut off in Edge | A workaround for a Chrome bug was ending Edge's online voices early; it no longer runs in Edge |
| Early speech fell back to the default voice | Speech now waits for Edge's voice list to load |
| Captions never advanced in Bangla | "।" is now recognised as a full stop |
| Nothing told you Bangla needs Edge | Outside Edge, a note in Bangla says to use Microsoft Edge, which is the browser with a Bangla voice that pronounces properly |

The language is **never guessed from your speech**. You set it with the button
or a voice command, and it is remembered across pages and reloads.

### New: Careers

An entire section that did not exist: job listings, filters, search, the
application flow (by voice or typing), saved applications, the three-question
career guide, six career paths, and the "Consult an expert" callback from a
partner NGO counsellor.

### New: Community

An entire section that did not exist: seeded discussions in Bangla and English,
topics, search, threads, replies, "helpful" marks, and posting by voice.

### Changed: the lesson page is simpler

- The preset buttons and the "Type your question" box are **gone**. Press V and
  ask instead. The panel now shows the answers, with their grounding.
- **W and A no longer do anything.** Searching and asking both live on V.
- The number keys **1 to 8** still fire the eight set questions.

### Changed: the home page

- A new **keyboard shortcuts** section, plus Careers and Community in the nav
  and in the feature list.
- Em dashes were removed from the writing throughout the site.

### Fixed along the way

| Bug | Effect before |
|---|---|
| Voice commands dialog ignored Escape when opened by voice | The dialog could not be closed by keyboard |
| Community page on phones | Scrolled sideways by 463px |
| Home page on phones | Scrolled sideways by 16px |
| PDF page jumps | "Page 5" then "next page" landed on page 7 |
| Loading a second lesson quickly | Crashed with `loadVideoById is not a function` |
| Commands during a lesson load | Said "no lesson is open" instead of "still being prepared, 40 percent" |
| Spoken counts | Said "1 posts", "1 applications" |

### Deployment

- API rebuilt and pushed to Azure as **v3**, including the new `/api/command`
  route. Live at `https://aster-api-2026.azurewebsites.net`.
- Frontend redeployed to production: **https://aster-coral.vercel.app**.
- The **Bangla physics lesson** was copied into the live cache, so it is first
  in "Ready to play" and opens in about five seconds with its seven Bangla
  descriptions already built.

---

## Known limits

- **Bangla needs Microsoft Edge.** Chrome has no Bangla voice that pronounces
  properly. The app says so when it matters.
- **Careers and Community data is demo data**, stored in the visitor's own
  browser. Posts and applications are not shared between people yet, and a real
  version needs a server behind them.
- **Four of the five live lessons will re-process on first play**, because they
  were described by an earlier model and the cache key includes the model name.
  The Bangla lesson is not affected.
- Voice commands need Chrome or Edge. Typed paths exist everywhere except the
  question box on the lesson page, which was removed by choice.
