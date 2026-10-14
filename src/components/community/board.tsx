'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppHeader } from '@/components/app-links';
import {
  ArrowIcon,
  ChatIcon,
  HeartIcon,
  PeopleIcon,
  SearchIcon,
  SparkIcon,
  SpeakerIcon,
} from '@/components/icons';
import { useVoice, useVoiceCommands } from '@/components/voice/voice-provider';
import { cleanArg, normalize, pickIndex } from '@/components/voice/match';
import {
  CATEGORIES,
  SEED_POSTS,
  guessCategory,
  type CategoryId,
  type Comment,
  type Post,
} from '@/lib/community-data';
import { timeAgo, useStored } from '@/lib/use-stored';
import { cn } from '@/lib/utils';
import { isBangla, pick, useVoiceLang } from '@/lib/voice-lang';

/** What this browser has added on top of the seed posts. */
interface Local {
  posts: Post[];
  comments: Record<string, Comment[]>;
  liked: string[];
  name: string;
}

const EMPTY: Local = { posts: [], comments: {}, liked: [], name: '' };
const PAGE = 5;

interface Composer {
  title: string;
  body: string;
  category: CategoryId;
}

const EMPTY_COMPOSER: Composer = { title: '', body: '', category: 'daily' };

export function CommunityBoard() {
  const lang = useVoiceLang();
  const t = (en: string, bn: string) => pick(lang, en, bn);
  const { say } = useVoice();

  const [local, setLocal, ready] = useStored<Local>('aster-community-v1', EMPTY);
  const [category, setCategory] = useState<CategoryId | 'all'>('all');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [composer, setComposer] = useState<Composer>(EMPTY_COMPOSER);
  /** True once a voice-made post has been read back and is waiting for "publish". */
  const [pending, setPending] = useState(false);
  const [reply, setReply] = useState('');
  const readFrom = useRef(0);
  const threadRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);

  // Seed posts carry "minutes ago"; anchor them to when the page opened.
  const [openedAt, setOpenedAt] = useState(0);
  useEffect(() => setOpenedAt(Date.now()), []);

  const all = useMemo(() => {
    const seed = SEED_POSTS.map((p) => ({
      ...p,
      at: openedAt - p.at * 60_000,
      comments: p.comments.map((c) => ({ ...c, at: openedAt - c.at * 60_000 })),
    }));
    return [...local.posts, ...seed]
      .map((p) => ({
        ...p,
        comments: [...p.comments, ...(local.comments[p.id] ?? [])],
        helpful: p.helpful + (local.liked.includes(p.id) ? 1 : 0),
      }))
      .sort((a, b) => b.at - a.at);
  }, [local, openedAt]);

  const posts = useMemo(() => {
    const q = normalize(query);
    return all.filter((p) => {
      if (category !== 'all' && p.category !== category) return false;
      if (!q) return true;
      return normalize([p.title, p.body, ...p.comments.map((c) => c.body)].join(' ')).includes(q);
    });
  }, [all, category, query]);

  const open = all.find((p) => p.id === openId) ?? null;
  const author = local.name.trim() || 'Anonymous';
  const categoryLabel = (id: CategoryId) => {
    const c = CATEGORIES.find((x) => x.id === id)!;
    return t(c.label, c.labelBn);
  };

  function openPost(post: Post) {
    setOpenId(post.id);
    setReply('');
    requestAnimationFrame(() => threadRef.current?.focus());
  }

  function addComment(postId: string, body: string) {
    const comment: Comment = {
      id: `c-${Date.now()}`,
      author,
      body: body.trim(),
      at: Date.now(),
      helpful: 0,
      mine: true,
    };
    setLocal((prev) => ({
      ...prev,
      comments: { ...prev.comments, [postId]: [...(prev.comments[postId] ?? []), comment] },
    }));
  }

  function publish(): string {
    const title = composer.title.trim() || composer.body.trim().split(/(?<=[.?!।])\s/)[0]?.slice(0, 140);
    if (!title) {
      return t('Your post is empty. Say post, then your question.', 'পোস্ট খালি। "পোস্ট" বলে তারপর আপনার প্রশ্ন বলুন।');
    }
    const post: Post = {
      id: `p-${Date.now()}`,
      title,
      body: composer.body.trim() === title ? '' : composer.body.trim(),
      author,
      category: composer.category,
      at: Date.now(),
      helpful: 0,
      comments: [],
      mine: true,
    };
    setLocal((prev) => ({ ...prev, posts: [post, ...prev.posts] }));
    setComposer(EMPTY_COMPOSER);
    setPending(false);
    setCategory('all');
    setQuery('');
    setOpenId(post.id);
    return t(
      `Posted in ${categoryLabel(post.category)} as ${author}. Replies will appear here.`,
      `${categoryLabel(post.category)} বিভাগে ${author} নামে পোস্ট হয়েছে।`
    );
  }

  function toggleLike(id: string) {
    setLocal((prev) => ({
      ...prev,
      liked: prev.liked.includes(id) ? prev.liked.filter((x) => x !== id) : [...prev.liked, id],
    }));
  }

  /* --- What Aster reads aloud ------------------------------------------- */

  function readList(from: number) {
    readFrom.current = from;
    if (!posts.length) return t('No posts match. Say all posts to clear the search.', 'কোনো পোস্ট মেলেনি। "সব পোস্ট" বলুন।');
    const slice = posts.slice(from, from + PAGE);
    const intro = from === 0 ? t(`${posts.length} ${posts.length === 1 ? 'post' : 'posts'}. `, `${posts.length}টি পোস্ট। `) : '';
    const items = slice
      .map((p, i) =>
        t(
          `Post ${from + i + 1}. ${p.title} By ${p.author}, ${p.comments.length} replies.`,
          `পোস্ট ${from + i + 1}। ${p.title} ${p.author}, ${p.comments.length}টি উত্তর।`
        )
      )
      .join(' ');
    const more =
      from + PAGE < posts.length
        ? t(' Say more for the next ones, or open post and a number.', ' পরেরগুলো শুনতে "আরও" বলুন, অথবা "পোস্ট" আর নম্বর বলুন।')
        : t(' Say open post and a number.', ' "পোস্ট" আর নম্বর বলে খুলুন।');
    return intro + items + more;
  }

  function readPost(post: Post) {
    return `${post.title} ${t(
      `Posted by ${post.author}, ${timeAgo(post.at)}, in ${categoryLabel(post.category)}.`,
      `${post.author}, ${timeAgo(post.at, 'bn')}, ${categoryLabel(post.category)} বিভাগে।`
    )} ${post.body} ${t(
      `${post.comments.length} replies. Say read comments, or comment and then your reply.`,
      `${post.comments.length}টি উত্তর। শুনতে "মন্তব্য পড়ো" বলুন, উত্তর দিতে "মন্তব্য" বলে আপনার কথা বলুন।`
    )}`;
  }

  function readComments(post: Post) {
    if (!post.comments.length)
      return t('No replies yet. Say comment and your reply to be the first.', 'এখনো কোনো উত্তর নেই। "মন্তব্য" বলে প্রথম উত্তর দিন।');
    return post.comments
      .map((c, i) => `${i + 1}. ${c.author}: ${c.body}`)
      .join(' ');
  }

  const needOpen = () =>
    t('Open a post first. Say open post and a number.', 'আগে একটা পোস্ট খুলুন। "পোস্ট" আর নম্বর বলুন।');

  /** "post my question" — a number opens a post; words start a new one. */
  function draftFromVoice(text: string) {
    setComposer({ title: '', body: text, category: guessCategory(text) });
    setPending(true);
    requestAnimationFrame(() => composerRef.current?.focus());
    return t(
      `Your post: ${text}. Category: ${categoryLabel(guessCategory(text))}. Say publish to post it as ${author}, or cancel.`,
      `আপনার পোস্ট: ${text}। বিভাগ: ${categoryLabel(guessCategory(text))}। পোস্ট করতে "প্রকাশ করো" বলুন, বাতিল করতে "বাতিল"।`
    );
  }

  useVoiceCommands({
    name: 'community',
    commands: [
      {
        id: 'read-posts',
        phrases: ['read', 'read posts', 'list posts', 'posts', 'latest posts', 'what are people saying', 'পোস্টগুলো পড়ো', 'পোস্টগুলো', 'পড়ো', 'সব পোস্ট পড়ো'],
        help: { en: 'Read posts: hear the latest questions', bn: 'পোস্টগুলো পড়ো: নতুন প্রশ্নগুলো শোনো' },
        run: () => (open ? readPost(open) : readList(0)),
      },
      {
        id: 'more',
        phrases: ['more', 'next ones', 'more posts', 'আরও', 'আরো'],
        run: () =>
          readFrom.current + PAGE < posts.length ? readList(readFrom.current + PAGE) : t('That was the last post.', 'এটাই শেষ পোস্ট।'),
      },
      {
        id: 'open-post',
        phrases: ['open post', 'post number', 'read post', 'post', 'open number', 'পোস্ট নম্বর', 'পোস্ট খোলো', 'পোস্ট'],
        takesArg: true,
        help: { en: 'Open post 2: open and hear a post', bn: 'পোস্ট ২: একটা পোস্ট খোলো' },
        run: (arg) => {
          const index = pickIndex(arg, posts.length);
          if (index !== null) {
            openPost(posts[index]);
            return readPost(posts[index]);
          }
          // Words rather than a number: they want to post, not open.
          if (arg.split(' ').length >= 3) return draftFromVoice(arg);
          return readList(0);
        },
      },
      {
        id: 'new-post',
        phrases: ['new post', 'ask the community', 'write a post', 'post a question', 'create a post', 'i want to ask', 'নতুন পোস্ট', 'পোস্ট করতে চাই', 'প্রশ্ন করতে চাই'],
        takesArg: true,
        help: { en: 'New post …: ask the community', bn: 'নতুন পোস্ট …: কমিউনিটিকে প্রশ্ন' },
        run: (arg) => {
          if (arg) return draftFromVoice(arg);
          setOpenId(null);
          requestAnimationFrame(() => composerRef.current?.focus());
          return t('Say new post, followed by your question.', '"নতুন পোস্ট" বলে তারপর আপনার প্রশ্ন বলুন।');
        },
      },
      {
        id: 'publish',
        phrases: ['publish', 'post it', 'confirm', 'yes publish', 'প্রকাশ করো', 'প্রকাশ', 'পাবলিশ', 'হ্যাঁ পোস্ট করো'],
        help: { en: 'Publish: post what you drafted', bn: 'প্রকাশ করো: খসড়া পোস্ট করো' },
        run: () => publish(),
      },
      {
        id: 'details',
        phrases: ['details', 'add details', 'more details', 'বিস্তারিত'],
        takesArg: true,
        run: (arg) => {
          if (!arg) return t('Say details, then the text to add.', '"বিস্তারিত" বলে তারপর লেখাটা বলুন।');
          setComposer((c) => ({ ...c, body: c.body ? `${c.body} ${arg}` : arg }));
          setPending(true);
          return t('Added. Say publish when ready.', 'যোগ হয়েছে। তৈরি হলে "প্রকাশ করো" বলুন।');
        },
      },
      {
        id: 'cancel',
        phrases: ['cancel', 'discard', 'বাতিল'],
        run: () => {
          setComposer(EMPTY_COMPOSER);
          setPending(false);
          return t('Draft discarded.', 'খসড়া বাতিল।');
        },
      },
      {
        id: 'read-comments',
        phrases: ['read comments', 'comments', 'replies', 'read replies', 'মন্তব্য পড়ো', 'কমেন্ট পড়ো', 'উত্তরগুলো', 'মন্তব্যগুলো'],
        help: { en: 'Read comments: hear the replies', bn: 'মন্তব্য পড়ো: উত্তরগুলো শোনো' },
        run: () => (open ? readComments(open) : needOpen()),
      },
      {
        id: 'comment',
        phrases: ['comment', 'reply', 'add comment', 'my reply', 'মন্তব্য', 'কমেন্ট', 'উত্তর দাও', 'উত্তর'],
        takesArg: true,
        help: { en: 'Comment …: reply to the open post', bn: 'মন্তব্য …: খোলা পোস্টে উত্তর' },
        run: (arg) => {
          if (!open) return needOpen();
          if (!arg) return t('Say comment, then your reply.', '"মন্তব্য" বলে তারপর আপনার উত্তর বলুন।');
          addComment(open.id, arg);
          return t(`Replied as ${author}: ${arg}. Say undo to remove it.`, `${author} নামে উত্তর দেওয়া হয়েছে: ${arg}। মুছতে "আনডু" বলুন।`);
        },
      },
      {
        id: 'undo',
        phrases: ['undo', 'delete my comment', 'remove it', 'আনডু', 'মুছে দাও', 'মুছো'],
        run: () => {
          const postId = open?.id;
          const mine = postId ? local.comments[postId] ?? [] : [];
          if (postId && mine.length) {
            setLocal((prev) => ({
              ...prev,
              comments: { ...prev.comments, [postId]: (prev.comments[postId] ?? []).slice(0, -1) },
            }));
            return t('Your last reply was removed.', 'আপনার শেষ উত্তর মুছে ফেলা হয়েছে।');
          }
          if (open?.mine) {
            setLocal((prev) => ({ ...prev, posts: prev.posts.filter((p) => p.id !== open.id) }));
            setOpenId(null);
            return t('Your post was removed.', 'আপনার পোস্ট মুছে ফেলা হয়েছে।');
          }
          return t('There is nothing of yours to remove here.', 'এখানে মোছার মতো আপনার কিছু নেই।');
        },
      },
      {
        id: 'helpful',
        phrases: ['helpful', 'like', 'like this', 'this is helpful', 'লাইক', 'ভালো লেগেছে', 'উপকারী'],
        help: { en: 'Helpful: mark the open post helpful', bn: 'লাইক: পোস্টটি উপকারী' },
        run: () => {
          if (!open) return needOpen();
          const had = local.liked.includes(open.id);
          toggleLike(open.id);
          return had ? t('Removed your helpful mark.', 'লাইক সরানো হয়েছে।') : t('Marked helpful.', 'লাইক দেওয়া হয়েছে।');
        },
      },
      {
        id: 'next-post',
        phrases: ['next post', 'next', 'পরের পোস্ট', 'পরেরটা'],
        run: () => {
          const i = open ? posts.findIndex((p) => p.id === open.id) : -1;
          const next = posts[i + 1];
          if (!next) return t('That was the last post.', 'এটাই শেষ পোস্ট।');
          openPost(next);
          return readPost(next);
        },
      },
      {
        id: 'previous-post',
        phrases: ['previous post', 'previous', 'আগের পোস্ট', 'আগেরটা'],
        run: () => {
          const i = open ? posts.findIndex((p) => p.id === open.id) : 0;
          const prev = posts[i - 1];
          if (!prev) return t('This is the first post.', 'এটাই প্রথম পোস্ট।');
          openPost(prev);
          return readPost(prev);
        },
      },
      {
        id: 'back-to-posts',
        phrases: ['back to posts', 'all posts', 'close post', 'back to list', 'সব পোস্ট', 'তালিকায় ফিরে যাও', 'পোস্ট বন্ধ'],
        help: { en: 'All posts: back to the list', bn: 'সব পোস্ট: তালিকায় ফিরে যাও' },
        run: () => {
          setOpenId(null);
          setQuery('');
          setCategory('all');
          return t(`${all.length} ${all.length === 1 ? 'post' : 'posts'}. Say read posts to hear them.`, `${all.length}টি পোস্ট। শুনতে "পোস্টগুলো পড়ো" বলুন।`);
        },
      },
      {
        id: 'search',
        phrases: ['search', 'search for', 'find', 'look for', 'সার্চ', 'খোঁজো', 'খুঁজো', 'খুঁজে দাও'],
        takesArg: true,
        help: { en: 'Search braille: search posts and replies', bn: 'সার্চ ব্রেইল: পোস্ট খোঁজো' },
        run: (rawArg) => {
          const arg = cleanArg(rawArg);
          if (!arg) return t('Say search, then what to look for.', '"সার্চ" বলে তারপর যা খুঁজতে চান বলুন।');
          setOpenId(null);
          setCategory('all');
          setQuery(arg);
          const q = normalize(arg);
          const found = all.filter((p) =>
            normalize([p.title, p.body, ...p.comments.map((c) => c.body)].join(' ')).includes(q)
          );
          readFrom.current = 0;
          return found.length
            ? t(
                `${found.length} ${found.length === 1 ? 'post mentions' : 'posts mention'} ${arg}. ${found.slice(0, 3).map((p, i) => `Post ${i + 1}. ${p.title}`).join(' ')}`,
                `${arg} নিয়ে ${found.length}টি পোস্ট। ${found.slice(0, 3).map((p, i) => `পোস্ট ${i + 1}। ${p.title}`).join(' ')}`
              )
            : t(`Nothing mentions ${arg} yet. Say new post and ask it yourself.`, `${arg} নিয়ে এখনো কিছু নেই। "নতুন পোস্ট" বলে নিজেই জিজ্ঞেস করুন।`);
        },
      },
      {
        id: 'category',
        phrases: ['category', 'topic', 'বিভাগ', 'বিষয়'],
        takesArg: true,
        help: { en: 'Category careers: filter by topic', bn: 'বিভাগ ক্যারিয়ার: বিষয় অনুযায়ী দেখাও' },
        run: (arg) => {
          const text = normalize(arg);
          const found = CATEGORIES.find(
            (c) =>
              text.includes(c.label.toLowerCase()) ||
              text.includes(normalize(c.labelBn)) ||
              c.keywords.some((k) => text.includes(normalize(k)))
          );
          if (!found) {
            return t(
              `Categories: ${CATEGORIES.map((c) => c.label).join(', ')}.`,
              `বিভাগ: ${CATEGORIES.map((c) => c.labelBn).join(', ')}।`
            );
          }
          setOpenId(null);
          setCategory(found.id);
          const count = all.filter((p) => p.category === found.id).length;
          readFrom.current = 0;
          return t(`${count} ${count === 1 ? 'post' : 'posts'} in ${found.label}. Say read posts.`, `${found.labelBn} বিভাগে ${count}টি পোস্ট। "পোস্টগুলো পড়ো" বলুন।`);
        },
      },
      {
        id: 'set-name',
        phrases: ['my name is', 'call me', 'post as', 'আমার নাম'],
        takesArg: true,
        run: (arg) => {
          if (!arg) return;
          const name = arg.replace(/\b\w/g, (c) => c.toUpperCase());
          setLocal((prev) => ({ ...prev, name }));
          return t(`You will post as ${name}.`, `আপনি ${name} নামে পোস্ট করবেন।`);
        },
      },
      {
        id: 'anonymous',
        phrases: ['anonymous', 'anonymously', 'hide my name', 'বেনামে', 'নাম ছাড়া'],
        run: () => {
          setLocal((prev) => ({ ...prev, name: '' }));
          return t('You will post anonymously.', 'আপনি বেনামে পোস্ট করবেন।');
        },
      },
    ],
  });

  const totalReplies = all.reduce((sum, p) => sum + p.comments.length, 0);

  return (
    <div className="min-h-dvh">
      <AppHeader>
        <span className="hidden text-sm text-ink-faint sm:block">Community</span>
      </AppHeader>

      <main id="main" className="grain mx-auto max-w-[1400px] space-y-5 p-4 pb-32">
        <motion.section
          initial={{ opacity: 0, y: 24, filter: 'blur(10px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="panel relative overflow-hidden rounded-panel px-6 py-10 sm:px-10 sm:py-14"
        >
          <div
            aria-hidden
            className="animate-drift pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-bloom/[0.06] blur-3xl"
          />
          <p className="label-micro">Community · বাংলা ও English</p>
          <h1 className="headline mt-5 max-w-3xl text-4xl sm:text-5xl">
            Ask the people
            <br />
            who’ve been there.
          </h1>
          <p className="mt-5 max-w-2xl text-[17px] leading-relaxed text-ink-soft">
            Marriage, careers, exams, getting around Dhaka with a cane. The questions nobody else
            can answer, answered by blind and low-vision people who have lived them. Read, search,
            post and reply by voice.
          </p>
          <dl className="mt-8 grid max-w-xl grid-cols-3 gap-3">
            {[
              { label: 'Discussions', value: ready ? all.length : SEED_POSTS.length },
              { label: 'Replies', value: ready ? totalReplies : '' },
              { label: 'Topics', value: CATEGORIES.length },
            ].map((stat) => (
              <div key={stat.label} className="rounded-card border border-line bg-surface-raised px-4 py-3">
                <dt className="text-xs text-ink-faint">{stat.label}</dt>
                <dd className="mt-1 text-2xl font-semibold tracking-tight">{stat.value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-6 text-sm text-ink-faint">
            Press <kbd className="rounded bg-white/[0.08] px-1.5 py-0.5 font-mono text-xs text-ink">V</kbd>{' '}
            and say “read posts”, “open post two”, “comment …”, or “new post …”.
          </p>
        </motion.section>

        {/* Topics run across the top, so the discussions get the full width. */}
        <nav className="panel rounded-panel px-3 py-3" aria-label="Topics">
          <ul className="flex flex-wrap gap-1.5">
            {[{ id: 'all' as const, label: 'All discussions', labelBn: 'সব আলোচনা' }, ...CATEGORIES].map((c) => {
              const count = c.id === 'all' ? all.length : all.filter((p) => p.category === c.id).length;
              return (
                <li key={c.id}>
                  <button
                    onClick={() => {
                      setCategory(c.id);
                      setOpenId(null);
                    }}
                    aria-pressed={category === c.id}
                    className={cn(
                      'flex items-center gap-2 whitespace-nowrap rounded-full border px-4 py-2 text-sm transition-colors',
                      category === c.id
                        ? 'border-ink bg-ink text-ground'
                        : 'border-line text-ink-soft hover:border-line-strong hover:text-ink'
                    )}
                  >
                    {c.label}
                    <span className={cn('font-mono text-[11px]', category === c.id ? 'text-ground/70' : 'text-ink-faint')}>
                      {ready ? count : ''}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0">
            <AnimatePresence mode="wait">
              {open ? (
                <Thread
                  key={open.id}
                  post={open}
                  threadRef={threadRef}
                  liked={local.liked.includes(open.id)}
                  author={author}
                  reply={reply}
                  setReply={setReply}
                  categoryLabel={categoryLabel(open.category)}
                  onBack={() => setOpenId(null)}
                  onLike={() => toggleLike(open.id)}
                  onListen={() => void say(`${readPost(open)} ${readComments(open)}`)}
                  onReply={() => {
                    if (!reply.trim()) return;
                    addComment(open.id, reply);
                    setReply('');
                  }}
                />
              ) : (
                <motion.section
                  key="feed"
                  initial={{ opacity: 0, y: 14, filter: 'blur(8px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, y: -14, filter: 'blur(8px)' }}
                  transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                  className="panel rounded-panel"
                  aria-labelledby="feed-heading"
                >
                  <header className="space-y-4 border-b border-line p-5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h2 id="feed-heading" className="text-lg font-medium tracking-tight">
                        {category === 'all' ? 'Latest discussions' : categoryLabel(category)}
                      </h2>
                      <p className="text-sm text-ink-faint" aria-live="polite">
                        {ready ? `${posts.length} ${posts.length === 1 ? 'post' : 'posts'}` : ''}
                      </p>
                    </div>
                    <label className="flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2.5 focus-within:border-ink">
                      <SearchIcon className="h-4 w-4 shrink-0 text-ink-faint" />
                      <span className="sr-only">Search the community</span>
                      <input
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Search questions and replies… / খুঁজুন…"
                        className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-ink-faint"
                      />
                    </label>
                  </header>

                  {!ready ? (
                    <div className="space-y-3 p-5" aria-hidden>
                      {[0, 1, 2].map((i) => (
                        <div key={i} className="animate-pulse-soft h-20 rounded-card bg-white/[0.03]" />
                      ))}
                    </div>
                  ) : (
                    <ol className="divide-y divide-line" aria-label="Posts">
                      {posts.map((post, i) => (
                        <motion.li
                          key={post.id}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.4, delay: Math.min(i * 0.04, 0.3) }}
                        >
                          <button onClick={() => openPost(post)} className="group flex w-full gap-4 px-5 py-4 text-left transition-colors hover:bg-white/[0.03]">
                            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line font-mono text-xs text-ink-faint" aria-hidden>
                              {i + 1}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="label-micro">{categoryLabel(post.category)}</span>
                              <span className={cn('mt-1.5 block font-medium leading-snug', isBangla(post.title) && 'text-[17px]')} lang={isBangla(post.title) ? 'bn' : undefined}>
                                {post.title}
                              </span>
                              {post.body && (
                                <span className="mt-1.5 line-clamp-2 block text-sm leading-relaxed text-ink-soft" lang={isBangla(post.body) ? 'bn' : undefined}>
                                  {post.body}
                                </span>
                              )}
                              <span className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-faint">
                                <span>
                                  {post.author}
                                  {post.mine && ' (you)'} · {timeAgo(post.at)}
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <ChatIcon className="h-3.5 w-3.5" />
                                  {post.comments.length} {post.comments.length === 1 ? 'reply' : 'replies'}
                                </span>
                                <span className={cn('inline-flex items-center gap-1', local.liked.includes(post.id) && 'text-bloom')}>
                                  <HeartIcon className="h-3.5 w-3.5" />
                                  {post.helpful} helpful
                                </span>
                              </span>
                            </span>
                            <ArrowIcon className="mt-1 h-4 w-4 shrink-0 text-ink-ghost transition-colors group-hover:text-ink" />
                          </button>
                        </motion.li>
                      ))}
                      {posts.length === 0 && (
                        <li className="px-5 py-14 text-center">
                          <p className="text-sm text-ink-soft">Nothing here yet.</p>
                          <p className="mt-1 text-sm text-ink-faint">Ask it yourself. Someone has the answer.</p>
                        </li>
                      )}
                    </ol>
                  )}
                </motion.section>
              )}
            </AnimatePresence>
          </div>

          <div className="min-w-0 xl:sticky xl:top-20 xl:max-h-[calc(100dvh-6rem)] xl:self-start xl:overflow-y-auto xl:pb-20">
            <section className={cn('panel rounded-panel p-5 transition-colors', pending && 'border-bloom/50')} aria-labelledby="compose-heading">
              <h2 id="compose-heading" className="flex items-center gap-2 text-lg font-medium tracking-tight">
                <SparkIcon className="h-5 w-5 text-bloom" />
                Ask the community
              </h2>
              <p className="mt-1 text-sm text-ink-faint">
                Or press V and say “new post”, then your question.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void say(publish());
                }}
                className="mt-4 space-y-3"
              >
                <div>
                  <label htmlFor="post-title" className="mb-1.5 block text-xs text-ink-soft">
                    Question
                  </label>
                  <input
                    id="post-title"
                    value={composer.title}
                    onChange={(e) => setComposer((c) => ({ ...c, title: e.target.value }))}
                    placeholder="What do you want to ask?"
                    maxLength={160}
                    className="w-full rounded-card border border-line bg-surface px-4 py-3 text-sm outline-none transition-colors placeholder:text-ink-faint focus:border-ink"
                  />
                </div>
                <div>
                  <label htmlFor="post-body" className="mb-1.5 block text-xs text-ink-soft">
                    Details <span className="text-ink-faint">(optional)</span>
                  </label>
                  <textarea
                    id="post-body"
                    ref={composerRef}
                    rows={4}
                    value={composer.body}
                    onChange={(e) => setComposer((c) => ({ ...c, body: e.target.value }))}
                    className="w-full resize-y rounded-card border border-line bg-surface px-4 py-3 text-sm outline-none transition-colors placeholder:text-ink-faint focus:border-ink"
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="post-category" className="mb-1.5 block text-xs text-ink-soft">
                      Topic
                    </label>
                    <select
                      id="post-category"
                      value={composer.category}
                      onChange={(e) => setComposer((c) => ({ ...c, category: e.target.value as CategoryId }))}
                      className="w-full rounded-card border border-line bg-surface px-3 py-3 text-sm outline-none focus:border-ink"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="post-name" className="mb-1.5 block text-xs text-ink-soft">
                      Post as <span className="text-ink-faint">(blank = anonymous)</span>
                    </label>
                    <input
                      id="post-name"
                      value={local.name}
                      onChange={(e) => setLocal((prev) => ({ ...prev, name: e.target.value }))}
                      placeholder="Anonymous"
                      className="w-full rounded-card border border-line bg-surface px-4 py-3 text-sm outline-none transition-colors placeholder:text-ink-faint focus:border-ink"
                    />
                  </div>
                </div>
                {pending && (
                  <p className="text-sm text-bloom" aria-live="polite">
                    Draft ready. Say “publish”, or press Post.
                  </p>
                )}
                <button
                  type="submit"
                  disabled={!composer.title.trim() && !composer.body.trim()}
                  className="w-full rounded-full bg-ink py-3 text-sm font-medium text-ground disabled:opacity-40"
                >
                  Post
                </button>
              </form>
              <p className="mt-4 border-t border-line pt-4 text-xs leading-relaxed text-ink-faint">
                Be kind. Share experience, not medical or legal advice. Posts in this demo are saved
                in your browser only.
              </p>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}

function Thread({
  post,
  threadRef,
  liked,
  author,
  reply,
  setReply,
  categoryLabel,
  onBack,
  onLike,
  onListen,
  onReply,
}: {
  post: Post;
  threadRef: React.RefObject<HTMLDivElement | null>;
  liked: boolean;
  author: string;
  reply: string;
  setReply: (value: string) => void;
  categoryLabel: string;
  onBack: () => void;
  onLike: () => void;
  onListen: () => void;
  onReply: () => void;
}) {
  return (
    <motion.article
      ref={threadRef}
      tabIndex={-1}
      initial={{ opacity: 0, y: 14, filter: 'blur(8px)' }}
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      exit={{ opacity: 0, y: -14, filter: 'blur(8px)' }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="panel rounded-panel outline-none"
      aria-labelledby="thread-title"
    >
      <header className="border-b border-line p-5 sm:p-6">
        <button onClick={onBack} className="inline-flex items-center gap-1.5 text-sm text-ink-faint transition-colors hover:text-ink">
          <ArrowIcon className="h-3.5 w-3.5 rotate-180" />
          All discussions
        </button>
        <p className="label-micro mt-5">{categoryLabel}</p>
        <h2
          id="thread-title"
          lang={isBangla(post.title) ? 'bn' : undefined}
          className="mt-2 text-2xl font-semibold leading-snug tracking-tight"
        >
          {post.title}
        </h2>
        <p className="mt-2 text-sm text-ink-faint">
          {post.author}
          {post.mine && ' (you)'} · {timeAgo(post.at)}
        </p>
        {post.body && (
          <p lang={isBangla(post.body) ? 'bn' : undefined} className="mt-5 text-[16px] leading-relaxed text-ink-soft">
            {post.body}
          </p>
        )}
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            onClick={onLike}
            aria-pressed={liked}
            className={cn(
              'inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm transition-colors',
              liked ? 'border-bloom/60 text-bloom' : 'border-line text-ink-soft hover:border-line-strong hover:text-ink'
            )}
          >
            <HeartIcon className="h-4 w-4" fill={liked ? 'currentColor' : 'none'} />
            {post.helpful} helpful
          </button>
          <button onClick={onListen} className="inline-flex items-center gap-2 rounded-full border border-line px-4 py-2 text-sm text-ink-soft transition-colors hover:border-line-strong hover:text-ink">
            <SpeakerIcon className="h-4 w-4" />
            Listen to the thread
          </button>
        </div>
      </header>

      <section aria-labelledby="replies-heading" className="p-5 sm:p-6">
        <h3 id="replies-heading" className="flex items-center gap-2 text-sm font-medium">
          <PeopleIcon className="h-4 w-4 text-ink-faint" />
          {post.comments.length} {post.comments.length === 1 ? 'reply' : 'replies'}
        </h3>
        <ol className="mt-4 space-y-3">
          {post.comments.map((comment, i) => (
            <motion.li
              key={comment.id}
              layout
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: Math.min(i * 0.04, 0.3) }}
              className={cn('rounded-card border bg-surface-raised p-4', comment.mine ? 'border-bloom/30' : 'border-line')}
            >
              <p className="flex flex-wrap items-center gap-x-2 text-xs text-ink-faint">
                <span className="font-medium text-ink">{comment.author}</span>
                {comment.mine && <span className="text-bloom">you</span>}
                <span>· {timeAgo(comment.at)}</span>
                {comment.helpful > 0 && <span className="ml-auto">{comment.helpful} found this helpful</span>}
              </p>
              <p lang={isBangla(comment.body) ? 'bn' : undefined} className="mt-2 text-[15px] leading-relaxed text-ink-soft">
                {comment.body}
              </p>
            </motion.li>
          ))}
        </ol>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onReply();
          }}
          className="mt-5 space-y-2"
        >
          <label htmlFor="reply" className="block text-xs text-ink-soft">
            Reply as {author}
          </label>
          <textarea
            id="reply"
            rows={3}
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            placeholder="Share what worked for you… / আপনার অভিজ্ঞতা লিখুন…"
            className="w-full resize-y rounded-card border border-line bg-surface px-4 py-3 text-sm outline-none transition-colors placeholder:text-ink-faint focus:border-ink"
          />
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-ink-faint">Or press V and say “comment”, then your reply.</p>
            <button type="submit" disabled={!reply.trim()} className="shrink-0 rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-ground disabled:opacity-40">
              Reply
            </button>
          </div>
        </form>
      </section>
    </motion.article>
  );
}
