import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../supabaseClient';
import { MENTOR_CATEGORIES, ROLE_LABELS, todayIsoDate } from '../config';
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
  IconPrinter,
  IconRefresh,
  IconSend,
} from './Icons';

const MOD_PROGRESS_KEY = 'dgg_assistant_progress_v2';
const QUIZ_STREAK_KEY = 'dgg_quiz_streak_v2';

function dailySeedQuestions() {
  const today = todayIsoDate();
  let hash = 0;
  for (let i = 0; i < today.length; i++) hash = (hash * 31 + today.charCodeAt(i)) % 997;
  const copy = [...CLINICAL_QUIZ_BANK];
  const picked = [];
  for (let i = 0; i < 5 && copy.length > 0; i++) {
    const idx = (hash + i * 7) % copy.length;
    picked.push(copy.splice(idx, 1)[0]);
  }
  return picked;
}

export default function LearnView({
  user,
  initialSubTab = 'assistant',
  mentorQuestions,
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
  const [lang, setLang] = useState('en'); // 'en' | 'kn' | 'hi'
  const [activeModId, setActiveModId] = useState(ASSISTANT_MODULES[0].id);
  const [modAnswers, setModAnswers] = useState({});
  const userProgressKey = user?.id ? `${MOD_PROGRESS_KEY}_${user.id}` : `${MOD_PROGRESS_KEY}_guest`;
  const userStreakKey = user?.id ? `${QUIZ_STREAK_KEY}_${user.id}` : `${QUIZ_STREAK_KEY}_guest`;

  const [completedMods, setCompletedMods] = useState(() => {
    try {
      const saved = localStorage.getItem(user?.id ? `${MOD_PROGRESS_KEY}_${user.id}` : `${MOD_PROGRESS_KEY}_guest`);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(userProgressKey);
      setCompletedMods(saved ? JSON.parse(saved) : []);
    } catch {
      setCompletedMods([]);
    }
  }, [userProgressKey]);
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
        localStorage.setItem(userProgressKey, JSON.stringify(next));
      } catch {}
    }
    notify(`Completed: ${mod.title}`);
  }

  // --- DAILY QUIZ STATE ---
  const [quizMode, setQuizMode] = useState('daily'); // 'daily' | 'all'
  const [quizPicked, setQuizPicked] = useState({});
  const [streakInfo, setStreakInfo] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(userStreakKey) || '{"streak":0,"lastDate":"","bestScore":0}');
    } catch {
      return { streak: 0, lastDate: '', bestScore: 0 };
    }
  });

  const quizQuestions = useMemo(
    () => (quizMode === 'daily' ? dailySeedQuestions() : CLINICAL_QUIZ_BANK),
    [quizMode]
  );

  const answeredCount = quizQuestions.filter((q) => quizPicked[q.id] !== undefined).length;
  const correctCount = quizQuestions.filter((q) => quizPicked[q.id] === q.ans).length;

  useEffect(() => {
    if (quizMode === 'daily' && answeredCount === quizQuestions.length && quizQuestions.length > 0) {
      const today = todayIsoDate();
      if (streakInfo.lastDate !== today) {
        const nextStreak = {
          streak: streakInfo.streak + 1,
          lastDate: today,
          bestScore: Math.max(streakInfo.bestScore || 0, correctCount),
        };
        setStreakInfo(nextStreak);
        try {
          localStorage.setItem(userStreakKey, JSON.stringify(nextStreak));
        } catch {}
      }
    }
  }, [answeredCount, quizMode]);

  // --- ASK A MENTOR STATE ---
  const [mentorCat, setMentorCat] = useState('All');
  const [qTitle, setQTitle] = useState('');
  const [qBody, setQBody] = useState('');
  const [qCategory, setQCategory] = useState('Endodontics');
  const [qAnon, setQAnon] = useState(true);
  const [postingQ, setPostingQ] = useState(false);
  const [replyText, setReplyText] = useState({});
  const [postingReply, setPostingReply] = useState('');

  const liveQ = mentorQuestions || [];
  const qSource = liveQ.length > 0 ? liveQ : showSamples ? EXAMPLE_MENTOR_QUESTIONS : [];
  const usingSamples = liveQ.length === 0 && showSamples;

  const filteredQ = useMemo(() => {
    if (mentorCat === 'All') return qSource;
    return qSource.filter((q) => q.category === mentorCat);
  }, [qSource, mentorCat]);

  async function submitQuestion(e) {
    e.preventDefault();
    if (!qTitle.trim() || !qBody.trim()) return;
    if (!v2Ready || !supabase) {
      notify('Run supabase_migration_v2.sql in Supabase SQL Editor to enable live Q&A posting.', 'error');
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
    setPostingReply(qId);
    const { error } = await supabase.from('mentor_answers').insert([
      {
        question_id: qId,
        author_id: user?.id || null,
        author_label: user?.full_name || 'Visiting Clinician',
        author_role: user?.role || 'bds',
        body,
        is_verified_mentor: Boolean(user?.is_verified && (user.role === 'mds' || user.role === 'clinic')),
      },
    ]);
    if (!error) {
      await supabase.from('mentor_questions').update({ status: 'answered' }).eq('id', qId);
    }
    setPostingReply('');
    if (error) {
      notify(`Reply error: ${error.message}`, 'error');
      return;
    }
    setReplyText({ ...replyText, [qId]: '' });
    notify('Reply posted!');
    onRefreshMentor();
  }

  return (
    <div className="section-stack">
      <div className="view-hero-bar">
        <div>
          <h2 className="view-title">Learning, Assistant Academy &amp; Mentor Q&amp;A</h2>
          <p className="muted">Free daily habits and chairside training — all accessible straight from the browser.</p>
        </div>
      </div>

      <div className="subtabs">
        <button className={subTab === 'assistant' ? 'active' : ''} onClick={() => setSubTab('assistant')}>
          <IconGraduationCap size={15} /> Assistant Academy ({completedMods.length}/5)
        </button>
        <button className={subTab === 'quiz' ? 'active' : ''} onClick={() => setSubTab('quiz')}>
          <IconBrain size={15} /> Daily Clinical Quiz
        </button>
        <button className={subTab === 'mentor' ? 'active' : ''} onClick={() => setSubTab('mentor')}>
          <IconMessageCircle size={15} /> Ask a Mentor ({liveQ.length})
        </button>
      </div>

      {/* SUBTAB 1: DENTAL ASSISTANT TRAINING */}
      {subTab === 'assistant' && (
        <div className="academy-layout">
          <aside className="panel-card mod-sidebar">
            <div className="panel-head-inline">
              <h3>5 Core SOP Modules</h3>
              <span className="badge badge-teal">{completedMods.length}/5 Done</span>
            </div>
            <div className="progress-block" style={{ margin: '8px 0 12px' }}>
              <div className="seat-track tall">
                <div className="seat-fill" style={{ width: `${(completedMods.length / ASSISTANT_MODULES.length) * 100}%` }} />
              </div>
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

            <ol className="sop-list">
              {activeMod.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>

            <div className="phrase-box">
              <div className="panel-head-inline">
                <strong>Quick Chairside Cue Phrase</strong>
                <div className="lang-pills">
                  <button className={lang === 'en' ? 'active' : ''} onClick={() => setLang('en')}>English</button>
                  <button className={lang === 'kn' ? 'active' : ''} onClick={() => setLang('kn')}>ಕನ್ನಡ</button>
                  <button className={lang === 'hi' ? 'active' : ''} onClick={() => setLang('hi')}>हिन्दी</button>
                </div>
              </div>
              <p className="phrase-text">“{activeMod.phrases[lang]}”</p>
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
                          {opt}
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
            <div className="kpi-card kpi-dark">
              <span><IconFlame size={15} /> Daily Streak</span>
              <strong>{streakInfo.streak} day{streakInfo.streak === 1 ? '' : 's'}</strong>
              <small>Stored locally in your browser</small>
            </div>
            <div className="kpi-card kpi-emerald">
              <span>Current Session Score</span>
              <strong>{correctCount} / {answeredCount}</strong>
              <small>{quizMode === 'daily' ? 'Daily 5-question set' : `Full ${CLINICAL_QUIZ_BANK.length}-Q bank`}</small>
            </div>
          </div>

          <div className="panel-head-inline">
            <div className="lang-pills">
              <button className={quizMode === 'daily' ? 'active' : ''} onClick={() => { setQuizMode('daily'); setQuizPicked({}); }}>
                Today’s 5
              </button>
              <button className={quizMode === 'all' ? 'active' : ''} onClick={() => { setQuizMode('all'); setQuizPicked({}); }}>
                Practice All (15)
              </button>
            </div>
            <button className="btn-ghost btn-sm" onClick={() => setQuizPicked({})}>
              <IconRefresh size={14} /> Reset Answers
            </button>
          </div>

          <div className="quiz-stack">
            {quizQuestions.map((q, idx) => {
              const userChoice = quizPicked[q.id];
              const isAnswered = userChoice !== undefined;
              return (
                <article key={q.id} className="panel-card">
                  <div className="badge-row" style={{ marginBottom: 6 }}>
                    <span className="badge badge-teal">{q.topic}</span>
                    <span className="muted small">Q{idx + 1}</span>
                  </div>
                  <h4 style={{ margin: '0 0 12px' }}>{q.q}</h4>
                  <div className="quiz-options">
                    {q.options.map((opt, oIdx) => {
                      let cls = 'quiz-opt';
                      if (isAnswered) {
                        if (oIdx === q.ans) cls += ' right';
                        else if (oIdx === userChoice) cls += ' wrong';
                      }
                      return (
                        <button
                          key={opt}
                          type="button"
                          className={cls}
                          disabled={isAnswered}
                          onClick={() => setQuizPicked({ ...quizPicked, [q.id]: oIdx })}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {isAnswered && (
                    <div className={`quiz-exp ${userChoice === q.ans ? 'good' : 'review'}`}>
                      <strong>{userChoice === q.ans ? 'Correct — ' : 'Review — '}</strong>
                      {q.exp}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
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

          <div className="quiz-stack">
            {filteredQ.map((q) => (
              <article key={q.id} className={`panel-card ${q.isDemo ? 'demo-card' : ''}`}>
                <div className="badge-row" style={{ marginBottom: 8 }}>
                  <span className="badge badge-indigo">{q.category}</span>
                  {q.isDemo && <span className="badge badge-sample">Example Preview</span>}
                  <span className="muted small">by {q.author_label}</span>
                </div>
                <h3 style={{ margin: '0 0 6px' }}>{q.title}</h3>
                <p className="desc">{q.body}</p>

                {(q.answers || []).length > 0 && (
                  <div className="answers-box">
                    {q.answers.map((a) => (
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
        </div>
      )}
    </div>
  );
}
