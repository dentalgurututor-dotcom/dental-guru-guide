import { useState } from 'react';
import {
  APP_CITY_TAG,
  APP_NAME,
  formatINR,
} from '../config';
import {
  IconArrowRight,
  IconAward,
  IconBrain,
  IconBriefcase,
  IconBuilding,
  IconCalculator,
  IconCheckCircle,
  IconClipboardCheck,
  IconGraduationCap,
  IconMessageCircle,
  IconShieldCheck,
  IconShoppingBag,
  IconSparkles,
  IconStethoscope,
  IconUsers,
} from './Icons';

const ROLE_CARDS = [
  { id: 'clinic', group: 'dentist', title: 'Clinic Owner', sub: 'Host cohorts, hire associates & use clinic ops tools', icon: IconBuilding },
  { id: 'mds', group: 'dentist', title: 'Visiting MDS', sub: 'List specialty availability & mentor junior dentists', icon: IconAward },
  { id: 'bds', group: 'dentist', title: 'BDS Associate', sub: 'Find local openings, mentorships & clinical drills', icon: IconStethoscope },
  { id: 'student_intern', group: 'dentist', title: 'Student / Intern', sub: 'Join 3–4 observer batches, logbook & daily quiz', icon: IconGraduationCap },
  { id: 'assistant', group: 'assistant', title: 'Dental Assistant', sub: 'Free multi-language training modules & clinic jobs', icon: IconUsers },
];

export default function HomeView({
  user,
  stats,
  onNavigate,
  onStartRoleSignup,
  onOpenInstall,
  canInstall,
}) {
  const [roleGroup, setRoleGroup] = useState('dentist');
  const [pickedRole, setPickedRole] = useState('student_intern');

  const toolCards = [
    {
      id: 'cohorts',
      title: 'Immersion Cohorts',
      desc: 'Small 3–4 observer batches shadowing rotary endo, Zirconia, scanners & implants. Includes printable logbook.',
      tag: 'From ₹1,499',
      accent: 'emerald',
      icon: IconStethoscope,
      cta: 'Browse cohorts',
    },
    {
      id: 'jobs',
      title: 'Jobs & Visiting MDS',
      desc: 'Free BDS/MDS/assistant jobs, visiting MDS directory, plus optional Assisted Shortlist (no hire, no fee).',
      tag: 'Free + Assisted',
      accent: 'blue',
      icon: IconBriefcase,
      cta: 'View jobs & MDS',
    },
    {
      id: 'tools_calc',
      target: 'tools',
      subTab: 'calc',
      title: 'Clinic Cost Calculator',
      desc: 'Compute your real hourly break-even chair rate and suggested fees for RCT, crowns, scaling & composites.',
      tag: 'Browser Tool',
      accent: 'teal',
      icon: IconCalculator,
      cta: 'Open calculator',
    },
    {
      id: 'tools_check',
      target: 'tools',
      subTab: 'checklist',
      title: 'Ops Checklist & Survival Pack',
      desc: 'Free daily autoclave/BMW checklist plus the printable ₹299 EN/ಕನ್ನಡ Post-Op, Consent & Lab Rx kit.',
      tag: 'Browser Tool',
      accent: 'amber',
      icon: IconClipboardCheck,
      cta: 'Open checklist',
    },
    {
      id: 'learn_assistant',
      target: 'learn',
      subTab: 'assistant',
      title: 'Assistant Academy',
      desc: '5 practical chairside SOP modules with English, Kannada & Hindi key phrases, quizzes & readiness badge.',
      tag: 'Free Training',
      accent: 'indigo',
      icon: IconGraduationCap,
      cta: 'Start training',
    },
    {
      id: 'learn_quiz',
      target: 'learn',
      subTab: 'quiz',
      title: 'Daily Clinical Drill',
      desc: '5 quick BDS/private-practice MCQs daily with clinical rationales and streak tracking on your browser.',
      tag: 'Daily Habit',
      accent: 'rose',
      icon: IconBrain,
      cta: 'Take daily quiz',
    },
    {
      id: 'learn_mentor',
      target: 'learn',
      subTab: 'mentor',
      title: 'Ask a Mentor Q&A',
      desc: 'Post real chairside doubts anonymously or named and get practical replies from experienced clinicians.',
      tag: 'Community',
      accent: 'teal',
      icon: IconMessageCircle,
      cta: 'Ask a question',
    },
    {
      id: 'market',
      title: 'Equipment & Space',
      desc: 'Buy, sell, or lease used chairs, autoclaves, RVG sensors, and ready dental clinic spaces locally.',
      tag: 'Marketplace',
      accent: 'emerald',
      icon: IconShoppingBag,
      cta: 'Explore listings',
    },
  ];

  const visibleRoles = ROLE_CARDS.filter((r) => r.group === roleGroup);

  return (
    <div className="home-stack">
      {/* Hero Banner */}
      <section className="hero-banner">
        <div className="hero-copy">
          <div className="hero-eyebrow">
            <IconSparkles size={14} />
            <span>{APP_CITY_TAG} · Independent &amp; Browser-First</span>
          </div>
          <h1 className="hero-title">
            Clinical immersion, hiring &amp; daily clinic tools —{' '}
            <span className="hero-highlight">all in one fast workspace.</span>
          </h1>
          <p className="hero-lead">
            Built for Indian dental practices, fresh BDS grads, interns, visiting MDS specialists, and dental assistants. Use every tool right inside your browser with zero app-store friction.
          </p>
          <div className="hero-cta-row">
            <button className="btn-hero-primary" onClick={() => onNavigate('cohorts')}>
              Explore Immersion Cohorts <IconArrowRight size={16} />
            </button>
            <button className="btn-hero-ghost" onClick={() => onNavigate('tools', 'calc')}>
              Cost Calc &amp; Lab Quotes
            </button>
            <button className="btn-hero-ghost" onClick={() => onNavigate('tools', 'pack')}>
              Survival Pack · ₹299
            </button>
            <button className="btn-hero-ghost" onClick={onOpenInstall}>
              Install App
            </button>
          </div>
          <div className="hero-trust-row">
            <span><IconShieldCheck size={15} /> Opt-in clinics only (no scraped phonebooks)</span>
            <span><IconCheckCircle size={15} /> Works on mobile &amp; desktop Chrome</span>
          </div>
        </div>

        {/* Right Side: Interactive Preview Hub Card */}
        <div className="hero-preview-card">
          <div className="preview-head">
            <span className="preview-dot-label">
              <span className="live-dot" /> Live Pilot Hub
            </span>
            <span className="preview-badge">Bengaluru</span>
          </div>

          <div className="preview-stat-grid">
            <button className="preview-stat" onClick={() => onNavigate('cohorts')}>
              <strong>{stats.cohorts}</strong>
              <span>Live Cohorts</span>
            </button>
            <button className="preview-stat" onClick={() => onNavigate('jobs')}>
              <strong>{stats.jobs}</strong>
              <span>Open Jobs</span>
            </button>
            <button className="preview-stat" onClick={() => onNavigate('clinics')}>
              <strong>{stats.clinics}</strong>
              <span>Opt-In Clinics</span>
            </button>
            <button className="preview-stat" onClick={() => onNavigate('learn', 'mentor')}>
              <strong>{stats.questions}</strong>
              <span>Mentor Q&amp;As</span>
            </button>
          </div>

          <div className="preview-spotlight">
            <div className="preview-spotlight-top">
              <span className="badge badge-teal">Pilot Pricing</span>
              <span className="preview-price">From {formatINR(1499)}</span>
            </div>
            <strong>2-Day Weekend Intensive · Max 4 Observers</strong>
            <p>Rotary endo, Zirconia crown prep, scanner workflow, printable Modern Dentistry Logbook &amp; co-signed certificate.</p>
            <button className="preview-link-btn" onClick={() => onNavigate('cohorts')}>
              View cohorts &amp; logbook <IconArrowRight size={14} />
            </button>
          </div>
        </div>
      </section>

      {/* Inline Role Onboarding (Direct on Home, no hidden modal needed) */}
      {!user && (
        <section className="panel-card onboard-panel">
          <div className="onboard-top">
            <div>
              <h2>Join {APP_NAME} — free in 30 seconds</h2>
              <p className="muted">Pick your role to jump straight into tailored cohorts, jobs, training, or clinic ops.</p>
            </div>
            <div className="segment-toggle">
              <button
                className={roleGroup === 'dentist' ? 'active' : ''}
                onClick={() => {
                  setRoleGroup('dentist');
                  setPickedRole('student_intern');
                }}
              >
                Dentist / Clinic
              </button>
              <button
                className={roleGroup === 'assistant' ? 'active' : ''}
                onClick={() => {
                  setRoleGroup('assistant');
                  setPickedRole('assistant');
                }}
              >
                Dental Assistant
              </button>
            </div>
          </div>

          <div className="role-grid">
            {visibleRoles.map((r) => {
              const Icon = r.icon;
              return (
                <button
                  key={r.id}
                  type="button"
                  className={`role-card ${pickedRole === r.id ? 'selected' : ''}`}
                  onClick={() => setPickedRole(r.id)}
                >
                  <div className="role-icon-box"><Icon size={18} /></div>
                  <div className="role-card-copy">
                    <strong>{r.title}</strong>
                    <span>{r.sub}</span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="onboard-action-bar">
            <span className="muted small">
              Selected: <strong>{ROLE_CARDS.find((r) => r.id === pickedRole)?.title}</strong> — phone + password protected, or optional Email OTP.
            </span>
            <button
              className="btn-primary"
              onClick={() => onStartRoleSignup(pickedRole)}
            >
              Continue as {ROLE_CARDS.find((r) => r.id === pickedRole)?.title} <IconArrowRight size={15} />
            </button>
          </div>
        </section>
      )}

      {/* 8-Card Tool Bento Grid */}
      <section className="section-block">
        <div className="section-head">
          <div>
            <h2>Everything a dental team uses day to day</h2>
            <p className="muted">Zero app-store download required — launch any module right in Chrome or install as a lightweight PWA.</p>
          </div>
        </div>

        <div className="bento-grid">
          {toolCards.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                className={`bento-card accent-${t.accent}`}
                onClick={() => onNavigate(t.target || t.id, t.subTab)}
              >
                <div className="bento-top">
                  <div className="bento-icon-wrap"><Icon size={20} /></div>
                  <span className="bento-tag">{t.tag}</span>
                </div>
                <h3>{t.title}</h3>
                <p>{t.desc}</p>
                <span className="bento-cta">
                  {t.cta} <IconArrowRight size={14} />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Honest Browser-First Comparison */}
      <section className="panel-card compare-panel">
        <div className="section-head">
          <div>
            <h2>Why clinics &amp; grads choose {APP_NAME}</h2>
            <p className="muted">Designed to feel clean, instant, and transparent right from the web browser.</p>
          </div>
        </div>

        <div className="table-wrap">
          <table className="compare-table">
            <thead>
              <tr>
                <th>Capability</th>
                <th>Typical Dental Portals</th>
                <th className="col-highlight">{APP_NAME} (Web &amp; PWA)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Small-batch shadowing (3–4 observers + logbook)</td>
                <td className="muted">Rarely curated; mostly webinars</td>
                <td className="col-highlight"><IconCheckCircle size={15} /> Built-in cohorts &amp; printable kit</td>
              </tr>
              <tr>
                <td>Clinic Costs Calculator &amp; Daily Checklist</td>
                <td className="muted">Often locked inside mobile apps</td>
                <td className="col-highlight"><IconCheckCircle size={15} /> Instant in browser, zero install</td>
              </tr>
              <tr>
                <td>Assistant Training (English / ಕನ್ನಡ / हिन्दी phrases)</td>
                <td className="muted">App-only or PDF handouts</td>
                <td className="col-highlight"><IconCheckCircle size={15} /> Interactive SOPs + quiz badge</td>
              </tr>
              <tr>
                <td>Clinic &amp; Doctor Directory Privacy</td>
                <td className="muted">Often scraped public directories</td>
                <td className="col-highlight"><IconCheckCircle size={15} /> Opt-in profiles only</td>
              </tr>
              <tr>
                <td>Daily Clinical Quiz &amp; Ask a Mentor</td>
                <td className="muted">Often restricted to native app</td>
                <td className="col-highlight"><IconCheckCircle size={15} /> Open in browser + anonymous option</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
