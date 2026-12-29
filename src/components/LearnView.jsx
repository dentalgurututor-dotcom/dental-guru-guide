import { useEffect, useMemo, useState } from 'react';
import { checkRateLimit } from '../utils/appUtils';
import { EmptyState, FdiToothChart, HowItWorksStrip, PaginationBar, ProgressRing, SectionBanner, SkeletonRows } from './UiPrimitives';
import { supabase } from '../supabaseClient';
import { MENTOR_CATEGORIES, ROLE_LABELS, getBannerSrc, todayIsoDate } from '../config';
import {
  ASSISTANT_MODULES,
  CLINICAL_QUIZ_BANK,
  EXAMPLE_MENTOR_QUESTIONS,
} from '../data/contentData';
import {
  IconAward,
  IconBrain,
  IconCheckCircle,
  IconFlame,
  IconGraduationCap,
  IconMessageCircle,
  IconChevronLeft,
  IconChevronRight,
  IconCopy,
  IconPrinter,
  IconRefresh,
  IconSend,
  IconThumbsUp,
  IconTooth,
} from './Icons';

const MOD_PROGRESS_PREFIX = 'dgg_assistant_progress_v3_';
const QUIZ_STREAK_PREFIX = 'dgg_quiz_streak_v3_';
const OPTION_LETTERS = ['A', 'B', 'C', 'D'];
const DIFFICULTY_META = {
  easy: { label: 'Easy', cls: 'diff-easy', note: 'Intern / BDS basics' },
  medium: { label: 'Medium', cls: 'diff-medium', note: 'Associate / private practice' },
  hard: { label: 'Hard', cls: 'diff-hard', note: 'Complex clinical & business' },
};

function seededShuffle(items, seed) {
  const arr = [...items];
  let s = Math.max(1, seed % 2147483647);
  for (let i = arr.length - 1; i > 0; i--) {
    s = (s * 48271) % 2147483647;
    const j = s % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildQuizSet(bank, mode, difficulty, shuffleSeed) {
  const pool =
    difficulty === 'all'
      ? bank
      : bank.filter((q) => (q.difficulty || 'medium') === difficulty);

  const selected =
    mode === 'daily'
      ? seededShuffle(pool, shuffleSeed).slice(0, Math.min(5, pool.length))
      : seededShuffle(pool, shuffleSeed + 17);

  // Shuffle option order per question so correct answers span A, B, C, D every run
  return selected.map((q, qIdx) => {
    const tagged = q.options.map((text, idx) => ({ text, isCorrect: idx === q.ans }));
    const shuffled = seededShuffle(tagged, shuffleSeed * 31 + (qIdx + 1) * 97 + q.id.charCodeAt(0));
    return {
      ...q,
      shuffledOptions: shuffled.map((t) => t.text),
      correctIdx: shuffled.findIndex((t) => t.isCorrect),
    };
  });
}

function makeDailySeed() {
  const today = todayIsoDate();
  let hash = 7;
  for (let i = 0; i < today.length; i++) {
    hash = (hash * 31 + today.charCodeAt(i)) % 9973;
  }
  return hash;
}

export default function LearnView({
  user,
  initialSubTab = 'assistant',
  mentorQuestions,
  loading,
  v2Ready,
  showSamples,
  onToggleSamples,
  onRefreshMentor,
  notify,
}) {
  const [subTab, setSubTab] = useState(initialSubTab || 'assistant');

  useEffect(() => {
    if (initialSubTab) setSubTab(initialSubTab);
  }, [initialSubTab]);

  // --- ASSISTANT TRAINING STATE ---
  const [lang, setLang] = useState('en');
  const [activeModId, setActiveModId] = useState(ASSISTANT_MODULES[0].id);
  const [modAnswers, setModAnswers] = useState({});
  const userScope = user?.id || 'guest';
  const modKey = `${MOD_PROGRESS_PREFIX}${userScope}`;
  const streakKey = `${QUIZ_STREAK_PREFIX}${userScope}`;

  const [completedMods, setCompletedMods] = useState(() => {
    try {
      const saved = localStorage.getItem(modKey);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [showBadgePrint, setShowBadgePrint] = useState(false);

  const activeMod = ASSISTANT_MODULES.find((m) => m.id === activeModId) || ASSISTANT_MODULES[0];

  function checkModuleQuiz(mod) {
    const allRight = mod.quiz.every((q, idx) => modAnswers[`${mod.id}_${idx}`] === q.ans);
    if (!allRight) {
      notify('One or more answers need a second look — review the steps above.', 'error');
      return;
    }
    if (!completedMods.includes(mod.id)) {
      const next = [...completedMods, mod.id];
      setCompletedMods(next);
      try {
        localStorage.setItem(modKey, JSON.stringify(next));
      } catch {}
    }
    notify(`Completed: ${mod.title}`);
  }

  // --- DAILY QUIZ STATE (WITH DIFFICULTY + SHUFFLED OPTIONS) ---
  const [quizMode, setQuizMode] = useState('daily'); // 'daily' | 'all'
  const [quizLayout, setQuizLayout] = useState('focus');
  const [focusIdx, setFocusIdx] = useState(0);
  const [topicFilter, setTopicFilter] = useState('All');
  const [difficulty, setDifficulty] = useState('all'); // 'all' | 'easy' | 'medium' | 'hard'
  const [shuffleSeed, setShuffleSeed] = useState(() => makeDailySeed());
  const [quizPicked, setQuizPicked] = useState({});
  const [streakInfo, setStreakInfo] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(streakKey) || '{"streak":0,"lastDate":"","bestScore":0}');
    } catch {
      return { streak: 0, lastDate: '', bestScore: 0 };
    }
  });

  useEffect(() => {
    try {
      setCompletedMods(JSON.parse(localStorage.getItem(modKey) || '[]'));
    } catch {
      setCompletedMods([]);
    }
    try {
      setStreakInfo(JSON.parse(localStorage.getItem(streakKey) || '{"streak":0,"lastDate":"","bestScore":0}'));
    } catch {
      setStreakInfo({ streak: 0, lastDate: '', bestScore: 0 });
    }
    setModAnswers({});
    setQuizPicked({});
  }, [modKey, streakKey]);

  const quizCounts = useMemo(() => {
    const c = { all: CLINICAL_QUIZ_BANK.length, easy: 0, medium: 0, hard: 0 };
    CLINICAL_QUIZ_BANK.forEach((q) => {
      const d = q.difficulty || 'medium';
      if (c[d] !== undefined) c[d] += 1;
    });
    return c;
  }, []);

  const quizTopics = useMemo(() => ['All', ...Array.from(new Set(CLINICAL_QUIZ_BANK.map((q) => q.topic)))], []);
  const quizQuestions = useMemo(() => {
    const filteredBank = topicFilter === 'All' ? CLINICAL_QUIZ_BANK : CLINICAL_QUIZ_BANK.filter((q) => q.topic === topicFilter);
    return buildQuizSet(filteredBank, quizMode, difficulty, shuffleSeed);
  }, [quizMode, difficulty, topicFilter, shuffleSeed]);

  const answeredCount = quizQuestions.filter((q) => quizPicked[q.id] !== undefined).length;
  const correctCount = quizQuestions.filter((q) => quizPicked[q.id] === q.correctIdx).length;

  useEffect(() => {
    if (quizMode === 'daily' && answeredCount === quizQuestions.length && quizQuestions.length > 0) {
      const today = todayIsoDate();
      if (streakInfo.lastDate !== today) {
        const nextStreak = {
          streak: (streakInfo.streak || 0) + 1,
          lastDate: today,
          bestScore: Math.max(streakInfo.bestScore || 0, correctCount),
        };
        setStreakInfo(nextStreak);
        try {
          localStorage.setItem(streakKey, JSON.stringify(nextStreak));
        } catch {}
      }
    }
  }, [answeredCount, quizMode, quizQuestions.length, correctCount, streakInfo, streakKey]);

  function resetAndShuffle(nextMode = quizMode, nextDiff = difficulty, nextTopic = topicFilter) {
    setQuizMode(nextMode);
    setDifficulty(nextDiff);
    setTopicFilter(nextTopic);
    setFocusIdx(0);
    setQuizPicked({});
    setShuffleSeed((s) => s + Math.floor(Math.random() * 50) + 13);
  }

  function toggleUpvote(qId) {
    setUpvotedQs((prev) => {
      const next = prev.includes(qId) ? prev.filter((x) => x !== qId) : [...prev, qId];
      try { localStorage.setItem('dgg_upvotes_v1', JSON.stringify(next)); } catch {}
      return next;
    });
  }

  function copyPhrase(text) {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => notify('Cue phrase copied!')).catch(() => {});
    }
  }

  // --- ASK A MENTOR STATE ---
  const [mentorCat, setMentorCat] = useState('All');
  const [qTitle, setQTitle] = useState('');
  const [qBody, setQBody] = useState('');
  const [qCategory, setQCategory] = useState('Endodontics');
  const [qAnon, setQAnon] = useState(true);
  const [postingQ, setPostingQ] = useState(false);
  const [replyText, setReplyText] = useState({});
  const [postingReply, setPostingReply] = useState('');
  const [optimisticAnswers, setOptimisticAnswers] = useState({});
  const [mentorPage, setMentorPage] = useState(1);
  const [readSteps, setReadSteps] = useState({});
  const [upvotedQs, setUpvotedQs] = useState(() => {
    try { return JSON.parse(localStorage.getItem('dgg_upvotes_v1') || '[]'); } catch { return []; }
  });
  const MENTOR_PAGE_SIZE = 8;

  const liveQ = mentorQuestions || [];
  const qSource = liveQ.length > 0 ? liveQ : showSamples ? EXAMPLE_MENTOR_QUESTIONS : [];
  const usingSamples = liveQ.length === 0 && showSamples;

  const filteredQ = useMemo(() => {
    if (mentorCat === 'All') return qSource;
    return qSource.filter((q) => q.category === mentorCat);
  }, [qSource, mentorCat]);

  useEffect(() => { setMentorPage(1); }, [mentorCat]);
  const pagedQ = useMemo(() => filteredQ.slice((mentorPage - 1) * MENTOR_PAGE_SIZE, mentorPage * MENTOR_PAGE_SIZE), [filteredQ, mentorPage]);

  async function submitQuestion(e) {
    e.preventDefault();
    if (!qTitle.trim() || !qBody.trim()) return;
    if (!v2Ready || !supabase) {
      notify('Run supabase_migration_v2.sql in Supabase SQL Editor to enable live Q&A posting.', 'error');
      return;
    }
    const rl = checkRateLimit('mentor_q', 3, 60000);
    if (!rl.allowed) {
      notify(`Please wait ${rl.retryAfterSec}s before posting another question.`, 'error');
      return;
    }
    setPostingQ(true);
    const label = qAnon
      ? `Anonymous ${user ? ROLE_LABELS[user.role] || 'Dentist' : 'Dentist'}`
      : user?.full_name || 'Guest Dentist';
    const { error } = await supabase.from('mentor_questions').insert([
      {
        author_id: user?.id || null,
        author_label: label,
        is_anonymous: qAnon,
        category: qCategory,
        title: qTitle.trim(),
        body: qBody.trim(),
        status: 'open',
      },
    ]);
    setPostingQ(false);
    if (error) {
      notify(`Could not post question: ${error.message}`, 'error');
      return;
    }
    setQTitle('');
    setQBody('');
    notify('Question posted to Ask a Mentor!');
    onRefreshMentor();
  }

  async function submitAnswer(qId) {
    const body = (replyText[qId] || '').trim();
    if (!body) return;
    if (!v2Ready || !supabase) {
      notify('Run supabase_migration_v2.sql in Supabase to save answers.', 'error');
      return;
    }
    const rl = checkRateLimit('mentor_reply', 6, 60000);
    if (!rl.allowed) {
      notify(`Please wait ${rl.retryAfterSec}s before replying again.`, 'error');
      return;
    }
    const tempId = `opt_${Date.now()}`;
    const draftAns = {
      id: tempId,
      question_id: qId,
      author_id: user?.id || null,
      author_label: user?.full_name || 'Visiting Clinician',
      author_role: user?.role || 'bds',
      body,
      is_verified_mentor: Boolean(user?.is_verified && (user.role === 'mds' || user.role === 'clinic')),
    };
    setOptimisticAnswers((prev) => ({ ...prev, [qId]: [...(prev[qId] || []), draftAns] }));
    setReplyText((prev) => ({ ...prev, [qId]: '' }));
    setPostingReply(qId);
    const { error } = await supabase.from('mentor_answers').insert([
      {
        question_id: qId,
        author_id: draftAns.author_id,
        author_label: draftAns.author_label,
        author_role: draftAns.author_role,
        body,
        is_verified_mentor: draftAns.is_verified_mentor,
      },
    ]);
    if (!error) {
      await supabase.from('mentor_questions').update({ status: 'answered' }).eq('id', qId);
    }
    setPostingReply('');
    if (error) {
      setOptimisticAnswers((prev) => ({ ...prev, [qId]: (prev[qId] || []).filter((x) => x.id !== tempId) }));
      setReplyText((prev) => ({ ...prev, [qId]: body }));
      notify(`Reply error: ${error.message}`, 'error');
      return;
    }
    notify('Reply posted!');
    await onRefreshMentor();
    setOptimisticAnswers((prev) => ({ ...prev, [qId]: [] }));
  }

  return (
    <div className="section-stack">
      <SectionBanner
        accent="indigo"
        illustration={getBannerSrc('learn')}
        illustrationAlt="Interactive FDI tooth arch, multi-language cues and 30-question quiz"
        kicker="Dental Study Studio"
        title="Assistant Academy, Clinical Drill & Mentor Q&A"
        subtitle="Multi-language chairside SOPs, focused 1-by-1 MCQ practice & interactive FDI adult tooth chart."
      />

      <HowItWorksStrip
        steps={[
          'Assistant Academy: 5 free chairside SOPs with EN / ಕನ್ನಡ / हिन्दी cue phrases.',
          'Daily Quiz & FDI Chart: 30 balanced MCQs + interactive adult tooth chart (11–48).',
          'Ask a Mentor: post practical doubts anonymously or named.',
        ]}
      />

      <div className="subtabs">
        <button className={subTab === 'assistant' ? 'active' : ''} onClick={() => setSubTab('assistant')}>
          <IconGraduationCap size={15} /> Assistant Academy ({completedMods.length}/5)
        </button>
        <button className={subTab === 'quiz' ? 'active' : ''} onClick={() => setSubTab('quiz')}>
          <IconBrain size={15} /> Daily Quiz
        </button>
        <button className={subTab === 'fdi' ? 'active' : ''} onClick={() => setSubTab('fdi')}>
          <IconTooth size={15} /> FDI Tooth Chart
        </button>
        <button className={subTab === 'mentor' ? 'active' : ''} onClick={() => setSubTab('mentor')}>
          <IconMessageCircle size={15} /> Ask a Mentor ({liveQ.length})
        </button>
      </div>

      {/* SUBTAB 1: DENTAL ASSISTANT TRAINING */}
      {subTab === 'assistant' && (
        <div className="academy-layout">
          <aside className="panel-card mod-sidebar">
            <div className="rail-head" style={{ marginBottom: 12 }}>
              <div><h3 style={{ margin: 0 }}>5 Core SOPs</h3><span className="muted small">{completedMods.length} of 5 completed</span></div>
              <ProgressRing value={(completedMods.length / ASSISTANT_MODULES.length) * 100} size={54} stroke={5} color="#4338ca" />
            </div>
            <div className="mod-list">
              {ASSISTANT_MODULES.map((m) => {
                const done = completedMods.includes(m.id);
                return (
                  <button
                    key={m.id}
                    className={`mod-item ${activeModId === m.id ? 'active' : ''}`}
                    onClick={() => setActiveModId(m.id)}
                  >
                    <div>
                      <strong>{m.title}</strong>
                      <span className="muted small">{m.duration}</span>
                    </div>
                    {done && <IconCheckCircle size={16} className="mod-done-icon" />}
                  </button>
                );
              })}
            </div>

            {completedMods.length === ASSISTANT_MODULES.length && (
              <button className="btn-primary btn-block" style={{ marginTop: 12 }} onClick={() => setShowBadgePrint(true)}>
                <IconAward size={15} /> Print Readiness Badge
              </button>
            )}
          </aside>

          <div className="panel-card form-stack">
            <div className="panel-head-inline">
              <div>
                <span className="badge badge-indigo">{activeMod.duration} Lesson</span>
                <h3 style={{ marginTop: 6 }}>{activeMod.title}</h3>
                <p className="muted">{activeMod.summary}</p>
              </div>
            </div>

            <div className="sop-check-stack">
              {activeMod.steps.map((s, idx) => {
                const k = `${activeMod.id}_s_${idx}`;
                const checked = Boolean(readSteps[k]);
                return (
                  <button key={s} type="button" className={`sop-step-btn ${checked ? 'done' : ''}`} onClick={() => setReadSteps((p) => ({ ...p, [k]: !p[k] }))}>
                    <span className="sop-step-num tabular">{checked ? '✓' : idx + 1}</span>
                    <span>{s}</span>
                  </button>
                );
              })}
            </div>

            <div className="phrase-box">
              <div className="panel-head-inline">
                <strong>Quick Chairside Cue Phrase</strong>
                <div className="lang-pills">
                  <button className={lang === 'en' ? 'active' : ''} onClick={() => setLang('en')}>English</button>
                  <button className={lang === 'kn' ? 'active' : ''} onClick={() => setLang('kn')}>ಕನ್ನಡ</button>
                  <button className={lang === 'hi' ? 'active' : ''} onClick={() => setLang('hi')}>हिन्दी</button>
                </div>
              </div>
              <div className="phrase-row"><p className="phrase-text">“{activeMod.phrases[lang]}”</p><button type="button" className="btn-ghost btn-sm" onClick={() => copyPhrase(activeMod.phrases[lang])}><IconCopy size={14} /> Copy</button></div>
            </div>

            <div className="mod-quiz-box">
              <h4>Quick Check (Pass to mark module complete)</h4>
              {activeMod.quiz.map((q, qIdx) => (
                <div key={q.q} className="quiz-q-mini">
                  <p><strong>{qIdx + 1}. {q.q}</strong></p>
                  <div className="quiz-options">
                    {q.options.map((opt, oIdx) => {
                      const picked = modAnswers[`${activeMod.id}_${qIdx}`] === oIdx;
                      return (
                        <button
                          key={opt}
                          type="button"
                          className={`quiz-opt ${picked ? 'picked' : ''}`}
                          onClick={() => setModAnswers({ ...modAnswers, [`${activeMod.id}_${qIdx}`]: oIdx })}
                        >
                          <span className="opt-letter">{OPTION_LETTERS[oIdx]}</span>
                          <span>{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
              <button className="btn-primary" onClick={() => checkModuleQuiz(activeMod)}>
                Verify &amp; Mark Complete
              </button>
            </div>

            {showBadgePrint && (
              <div className="printable-area cert-doc" style={{ marginTop: 12 }}>
                <div className="cert-border">
                  <span className="doc-kicker">Dental Guru Guide · Assistant Academy</span>
                  <h3>Chairside Readiness Completion</h3>
                  <div className="cert-name">{user?.full_name || 'Dental Assistant Trainee'}</div>
                  <p className="cert-body">
                    Successfully completed all 5 online modules: Sterilization, RCT Tray Setup, Crown/Impression Assistance, X-Ray Safety, and Patient Follow-Up.
                  </p>
                  <button className="btn-primary no-print" onClick={() => window.print()}>
                    <IconPrinter size={15} /> Print / Save Badge
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 2: DAILY CLINICAL DRILL QUIZ */}
      {subTab === 'quiz' && (
        <div className="section-stack">
          <div className="kpi-row">
            <div className="kpi-card kpi-indigo-dark">
              <span><IconFlame size={15} /> Daily Streak</span>
              <strong className="tabular">{streakInfo.streak} day{streakInfo.streak === 1 ? '' : 's'}</strong>
              <div className="streak-dots" aria-label="7-day streak">
                {Array.from({ length: 7 }).map((_, i) => (
                  <span key={i} className={`streak-dot ${i < Math.min(7, streakInfo.streak || 0) ? 'lit' : ''}`} />
                ))}
              </div>
            </div>
            <div className="kpi-card kpi-teal-ring">
              <div className="ring-title-group">
                <ProgressRing value={answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0} size={62} stroke={6} color="#5eead4" />
                <div>
                  <span>Session Accuracy</span>
                  <strong className="tabular">{correctCount} / {answeredCount}</strong>
                  <small>{difficulty === 'all' ? 'Mixed levels' : DIFFICULTY_META[difficulty]?.label} · {quizQuestions.length} Qs</small>
                </div>
              </div>
            </div>
          </div>

          <div className="panel-card quiz-controls">
            <div className="quiz-control-group">
              <span className="control-label">Difficulty</span>
              <div className="lang-pills">
                <button className={difficulty === 'all' ? 'active' : ''} onClick={() => resetAndShuffle(quizMode, 'all')}>All ({quizCounts.all})</button>
                <button className={`pill-diff-easy ${difficulty === 'easy' ? 'active' : ''}`} onClick={() => resetAndShuffle(quizMode, 'easy')}>Easy ({quizCounts.easy})</button>
                <button className={`pill-diff-medium ${difficulty === 'medium' ? 'active' : ''}`} onClick={() => resetAndShuffle(quizMode, 'medium')}>Medium ({quizCounts.medium})</button>
                <button className={`pill-diff-hard ${difficulty === 'hard' ? 'active' : ''}`} onClick={() => resetAndShuffle(quizMode, 'hard')}>Hard ({quizCounts.hard})</button>
              </div>
            </div>

            <div className="quiz-control-actions">
              <div className="lang-pills">
                <button className={quizLayout === 'focus' ? 'active' : ''} onClick={() => setQuizLayout('focus')}>1-by-1</button>
                <button className={quizLayout === 'all' ? 'active' : ''} onClick={() => setQuizLayout('all')}>All</button>
              </div>
              <div className="lang-pills">
                <button className={quizMode === 'daily' ? 'active' : ''} onClick={() => resetAndShuffle('daily', difficulty)}>Daily 5</button>
                <button className={quizMode === 'all' ? 'active' : ''} onClick={() => resetAndShuffle('all', difficulty)}>Full Set</button>
              </div>
              <button className="btn-ghost btn-sm" onClick={() => resetAndShuffle(quizMode, difficulty)}><IconRefresh size={14} /> Shuffle</button>
            </div>
          </div>

          <div className="chip-scroll">
            {quizTopics.map((tp) => (
              <button key={tp} className={`chip ${topicFilter === tp ? 'chip-active' : ''}`} onClick={() => resetAndShuffle(quizMode, difficulty, tp)}>{tp}</button>
            ))}
          </div>

          {quizQuestions.length === 0 ? (
            <EmptyState icon={IconBrain} title="No questions match this combo" message="Try switching Difficulty back to All or pick another topic." actionLabel="Reset filters" onAction={() => resetAndShuffle('daily', 'all', 'All')} />
          ) : quizLayout === 'focus' ? (() => {
            const safeIdx = Math.min(focusIdx, quizQuestions.length - 1);
            const q = quizQuestions[safeIdx];
            const userChoice = quizPicked[q.id];
            const isAnswered = userChoice !== undefined;
            const dMeta = DIFFICULTY_META[q.difficulty] || DIFFICULTY_META.medium;
            const progressPct = Math.round(((safeIdx + 1) / quizQuestions.length) * 100);
            return (
              <article className="panel-card focus-quiz-card">
                <div className="seat-track tall" style={{ marginBottom: 14 }}>
                  <div className="seat-fill indigo-fill" style={{ width: `${progressPct}%` }} />
                </div>
                <div className="badge-row" style={{ marginBottom: 10, justifyContent: 'space-between' }}>
                  <div className="badge-row">
                    <span className="badge badge-teal">{q.topic}</span>
                    <span className={`badge ${dMeta.cls}`}>{dMeta.label}</span>
                  </div>
                  <span className="muted small tabular">Question {safeIdx + 1} of {quizQuestions.length}</span>
                </div>
                <h3 style={{ margin: '0 0 14px', lineHeight: 1.45 }}>{q.q}</h3>
                <div className="quiz-options">
                  {q.shuffledOptions.map((opt, oIdx) => {
                    let cls = 'quiz-opt';
                    if (isAnswered) {
                      if (oIdx === q.correctIdx) cls += ' right';
                      else if (oIdx === userChoice) cls += ' wrong';
                    }
                    return (
                      <button key={`${q.id}_${oIdx}`} type="button" className={cls} disabled={isAnswered} onClick={() => setQuizPicked({ ...quizPicked, [q.id]: oIdx })}>
                        <span className="opt-letter">{OPTION_LETTERS[oIdx]}</span>
                        <span>{opt}</span>
                      </button>
                    );
                  })}
                </div>
                {isAnswered && (
                  <div className={`quiz-exp ${userChoice === q.correctIdx ? 'good' : 'review'}`}>
                    <strong>{userChoice === q.correctIdx ? `Correct (${OPTION_LETTERS[q.correctIdx]}) — ` : `Correct answer: ${OPTION_LETTERS[q.correctIdx]} — `}</strong>
                    {q.exp}
                  </div>
                )}
                <div className="focus-nav-row">
                  <button className="btn-ghost btn-sm" disabled={safeIdx <= 0} onClick={() => setFocusIdx((i) => Math.max(0, i - 1))}><IconChevronLeft size={15} /> Previous</button>
                  {safeIdx < quizQuestions.length - 1 ? (
                    <button className="btn-primary btn-sm" onClick={() => setFocusIdx((i) => Math.min(quizQuestions.length - 1, i + 1))}>Next <IconChevronRight size={15} /></button>
                  ) : (
                    <button className="btn-primary btn-sm" onClick={() => resetAndShuffle(quizMode, difficulty)}><IconRefresh size={14} /> New Set</button>
                  )}
                </div>
              </article>
            );
          })() : (
            <div className="quiz-stack">
              {quizQuestions.map((q, idx) => {
                const userChoice = quizPicked[q.id];
                const isAnswered = userChoice !== undefined;
                const dMeta = DIFFICULTY_META[q.difficulty] || DIFFICULTY_META.medium;
                return (
                  <article key={q.id} className="panel-card">
                    <div className="badge-row" style={{ marginBottom: 8 }}>
                      <span className="badge badge-teal">{q.topic}</span>
                      <span className={`badge ${dMeta.cls}`}>{dMeta.label}</span>
                      <span className="muted small">Q{idx + 1}</span>
                    </div>
                    <h4 style={{ margin: '0 0 12px', lineHeight: 1.45 }}>{q.q}</h4>
                    <div className="quiz-options">
                      {q.shuffledOptions.map((opt, oIdx) => {
                        let cls = 'quiz-opt';
                        if (isAnswered) {
                          if (oIdx === q.correctIdx) cls += ' right';
                          else if (oIdx === userChoice) cls += ' wrong';
                        }
                        return (
                          <button key={`${q.id}_${oIdx}`} type="button" className={cls} disabled={isAnswered} onClick={() => setQuizPicked({ ...quizPicked, [q.id]: oIdx })}>
                            <span className="opt-letter">{OPTION_LETTERS[oIdx]}</span>
                            <span>{opt}</span>
                          </button>
                        );
                      })}
                    </div>
                    {isAnswered && (
                      <div className={`quiz-exp ${userChoice === q.correctIdx ? 'good' : 'review'}`}>
                        <strong>{userChoice === q.correctIdx ? `Correct (${OPTION_LETTERS[q.correctIdx]}) — ` : `Correct answer: ${OPTION_LETTERS[q.correctIdx]} — `}</strong>
                        {q.exp}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUBTAB: INTERACTIVE FDI TOOTH CHART */}
      {subTab === 'fdi' && (
        <div className="panel-card form-stack">
          <div>
            <h3 style={{ margin: '0 0 4px' }}>Interactive Adult FDI Tooth Chart (11–48)</h3>
            <p className="muted small">Tap any tooth to check arch, quadrant, typical root morphology &amp; canal count.</p>
          </div>
          <FdiToothChart mode="reference" />
        </div>
      )}

      {/* SUBTAB 3: ASK A MENTOR Q&A */}
      {subTab === 'mentor' && (
        <div className="section-stack">
          {!v2Ready && (
            <div className="banner banner-warn">
              <strong>Live Q&amp;A not migrated yet:</strong> Run <code>supabase_migration_v2.sql</code> in Supabase SQL Editor to enable saving real questions and replies.
            </div>
          )}

          <form onSubmit={submitQuestion} className="panel-card form-stack">
            <h3>Ask a Clinical or Practice Question</h3>
            <div className="form-grid-2">
              <input
                placeholder="Question title (e.g. Best matrix band for deep Class II?)"
                value={qTitle}
                onChange={(e) => setQTitle(e.target.value)}
                required
              />
              <select value={qCategory} onChange={(e) => setQCategory(e.target.value)}>
                {MENTOR_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
            <textarea
              rows="3"
              placeholder="Share brief clinical context (do NOT include patient names, phone numbers, or identifiable photos)..."
              value={qBody}
              onChange={(e) => setQBody(e.target.value)}
              required
            />
            <div className="panel-head-inline">
              <label className="inline-check">
                <input type="checkbox" checked={qAnon} onChange={(e) => setQAnon(e.target.checked)} />
                <span>Post anonymously</span>
              </label>
              <button type="submit" className="btn-primary btn-sm" disabled={postingQ}>
                <IconSend size={14} /> {postingQ ? 'Posting...' : 'Post Question'}
              </button>
            </div>
          </form>

          <div className="chip-scroll">
            {['All', ...MENTOR_CATEGORIES].map((cat) => (
              <button
                key={cat}
                className={`chip ${mentorCat === cat ? 'chip-active' : ''}`}
                onClick={() => setMentorCat(cat)}
              >
                {cat}
              </button>
            ))}
          </div>

          {usingSamples && (
            <div className="banner banner-info banner-flex">
              <span><strong>Example Preview Mode:</strong> Showing sample Q&amp;As until the first live question is posted.</span>
              <button className="btn-link" onClick={onToggleSamples}>Hide samples</button>
            </div>
          )}

          {loading && liveQ.length === 0 ? (
            <SkeletonRows count={3} />
          ) : filteredQ.length === 0 ? (
            <EmptyState
              icon={IconMessageCircle}
              title="No questions in this category yet"
              message="Ask your clinical or practice doubt above — mentors can reply anonymously or named."
            />
          ) : (
          <div className="quiz-stack">
            {pagedQ.map((q) => (
              <article key={q.id} className={`panel-card mentor-thread ${q.isDemo ? 'demo-card' : ''}`}>
                <div className="badge-row" style={{ marginBottom: 8 }}>
                  <span className="badge badge-indigo">{q.category}</span>
                  {q.isDemo && <span className="badge badge-sample">Example Preview</span>}
                  <span className="muted small">by {q.author_label}</span>
                  <button type="button" className={`upvote-btn ${upvotedQs.includes(q.id) ? 'voted' : ''}`} onClick={() => toggleUpvote(q.id)}>
                    <IconThumbsUp size={13} /> Helpful{upvotedQs.includes(q.id) ? ' · 1' : ''}
                  </button>
                </div>
                <h3 style={{ margin: '0 0 6px' }}>{q.title}</h3>
                <p className="desc">{q.body}</p>

                {[...(q.answers || []), ...(optimisticAnswers[q.id] || [])].length > 0 && (
                  <div className="answers-box">
                    {[...(q.answers || []), ...(optimisticAnswers[q.id] || [])].map((a) => (
                      <div key={a.id} className="answer-item">
                        <div className="answer-meta">
                          <strong>{a.author_label}</strong>
                          <span className="muted small">{ROLE_LABELS[a.author_role] || a.author_role}</span>
                          {a.is_verified_mentor && <span className="verified-pill"><IconCheckCircle size={12} /> Verified</span>}
                        </div>
                        <p>{a.body}</p>
                      </div>
                    ))}
                  </div>
                )}

                {!q.isDemo && (
                  <div className="reply-row">
                    <input
                      placeholder="Write a helpful clinical reply..."
                      value={replyText[q.id] || ''}
                      onChange={(e) => setReplyText({ ...replyText, [q.id]: e.target.value })}
                    />
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      disabled={postingReply === q.id}
                      onClick={() => submitAnswer(q.id)}
                    >
                      Reply
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
          )}
          <PaginationBar page={mentorPage} totalItems={filteredQ.length} pageSize={MENTOR_PAGE_SIZE} onPageChange={setMentorPage} />
        </div>
      )}
    </div>
  );
}
