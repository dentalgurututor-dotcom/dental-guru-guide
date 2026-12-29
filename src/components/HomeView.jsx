import { useState } from 'react';
import { APP_CITY_TAG, APP_NAME, ROLE_LABELS, formatINR, getBannerSrc } from '../config';
import { BannerMedia } from './UiPrimitives';
import { CLINICAL_QUIZ_BANK } from '../data/contentData';
import {
  IconArrowRight,
  IconAward,
  IconBrain,
  IconBriefcase,
  IconBuilding,
  IconCalculator,
  IconChair,
  IconCheckCircle,
  IconClipboardCheck,
  IconGraduationCap,
  IconShieldCheck,
  IconShoppingBag,
  IconSparkles,
  IconStethoscope,
  IconTooth,
  IconUsers,
} from './Icons';

const ROLE_CARDS = [
  { id: 'clinic', group: 'dentist', title: 'Clinic Owner', sub: 'Host cohorts, hire associates & use clinic ops tools', icon: IconBuilding },
  { id: 'mds', group: 'dentist', title: 'Visiting MDS', sub: 'List specialty availability & mentor junior dentists', icon: IconAward },
  { id: 'bds', group: 'dentist', title: 'BDS Associate', sub: 'Find local openings, mentorships & clinical drills', icon: IconStethoscope },
  { id: 'student_intern', group: 'dentist', title: 'Student / Intern', sub: 'Join 3–4 observer batches, logbook & daily quiz', icon: IconGraduationCap },
  { id: 'assistant', group: 'assistant', title: 'Dental Assistant', sub: 'Free multi-language training modules & clinic jobs', icon: IconUsers },
];

export default function HomeView({ user, stats, onNavigate, onStartRoleSignup }) {
  const [roleGroup, setRoleGroup] = useState('dentist');
  const [pickedRole, setPickedRole] = useState('student_intern');
  const [widgetTab, setWidgetTab] = useState('pulse');
  const [quickOverhead, setQuickOverhead] = useState(120000);
  const [quickChairs, setQuickChairs] = useState(2);
  const [quickPick, setQuickPick] = useState(null);
  const [heroPhotoMissing, setHeroPhotoMissing] = useState(false);
  const heroPhotoSrc = getBannerSrc('hero-hub');
  const showHeroPhoto = Boolean(heroPhotoSrc && !heroPhotoMissing);

  const teaserQ = CLINICAL_QUIZ_BANK[0];
  const quickHours = Math.max(1, quickChairs * 25 * 4);
  const quickRate = Math.round(quickOverhead / quickHours);

  const toolCards = [
    { id: 'cohorts', title: 'Immersion Cohorts', desc: 'Batch-ticket schedule for 3–4 observer rotations shadowing rotary endo, Zirconia & scanners.', tag: 'From ₹1,499', accent: 'emerald', icon: IconStethoscope, cta: 'Browse batches' },
    { id: 'jobs', title: 'Jobs & Visiting MDS', desc: 'Master-detail job board plus visiting MDS availability calendar strips & Assisted Shortlist.', tag: 'Free + Assisted', accent: 'blue', icon: IconBriefcase, cta: 'Open hiring desk' },
    { id: 'clinics', title: 'Opt-In Clinic Atlas', desc: 'Filter multi-chair Bengaluru practices by area, chairs & verified clinical equipment.', tag: 'Directory', accent: 'sage', icon: IconBuilding, cta: 'Explore clinics' },
    { id: 'chair_rental', target: 'clinics', subTab: 'rental', title: 'Off-Peak Chair Rental', desc: 'Rent an idle chair by the hour or half-day for your own patients (0% pilot fee · verified BDS/MDS).', tag: 'New Pilot', accent: 'sky', icon: IconChair, cta: 'Browse chairs' },
    { id: 'tools_calc', target: 'tools', subTab: 'calc', title: 'My Clinic Cost Calculator', desc: 'Work out what YOUR clinic costs per hour so you price patients right (not chair rent).', tag: 'Owner Tool', accent: 'amber', icon: IconCalculator, cta: 'Open calculator' },
    { id: 'tools_check', target: 'tools', subTab: 'checklist', title: 'Ops Checklist & Survival Pack', desc: 'Autoclave/BMW ring, local Follow-Up WhatsApp queue & ₹299 EN/ಕನ್ನಡ printable kit.', tag: 'Safety + PDF', accent: 'amber', icon: IconClipboardCheck, cta: 'Open checklist' },
    { id: 'learn_assistant', target: 'learn', subTab: 'assistant', title: 'Assistant Academy', desc: '5 chairside SOP modules with EN / ಕನ್ನಡ / हिन्दी cue phrases, copy button & badge.', tag: 'Free Training', accent: 'indigo', icon: IconGraduationCap, cta: 'Start modules' },
    { id: 'learn_quiz', target: 'learn', subTab: 'quiz', title: 'Daily Quiz & FDI Chart', desc: 'Focused 1-by-1 MCQ drill (Easy/Med/Hard) plus an interactive Adult FDI Tooth Chart.', tag: 'Daily Habit', accent: 'indigo', icon: IconBrain, cta: 'Launch studio' },
    { id: 'market', title: 'Equipment Exchange', desc: 'Buy, sell, or lease used chairs, autoclaves, RVG sensors & clinic rooms with auto-WebP upload.', tag: 'Marketplace', accent: 'slate', icon: IconShoppingBag, cta: 'Explore market' },
  ];

  const visibleRoles = ROLE_CARDS.filter((r) => r.group === roleGroup);

  return (
    <div className="home-stack">
      <section className={`hero-banner ${showHeroPhoto ? 'hero-banner-wide' : 'hero-banner-clean'}`}>
        <div className="hero-copy hero-copy-top">
          <div className="hero-eyebrow">
            <IconSparkles size={14} />
            <span>{APP_CITY_TAG} · Independent &amp; Browser-First</span>
          </div>
          <h1 className="hero-title">
            Clinical immersion, hiring &amp; daily clinic tools —{' '}
            <span className="hero-highlight">all in one fast workspace.</span>
          </h1>
          <p className="hero-lead">
            Built for Indian dental practices, fresh BDS grads, interns, visiting MDS specialists, and dental assistants. Every room of your practice lives in one fast browser workspace.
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
          </div>
          <div className="hero-trust-row">
            <span><IconShieldCheck size={15} /> Opt-in clinics only (no scraped phonebooks)</span>
            <span><IconTooth size={15} /> Built by a dentist, for dentists</span>
          </div>
        </div>

        {showHeroPhoto ? (
          <div className="hero-media-frame">
            <BannerMedia
              bannerKey="hero-hub"
              src={heroPhotoSrc}
              alt="Dental clinic operatory and workspace overview"
              className="hero-media-img"
              eager
              width={680}
              height={380}
              onMissing={() => setHeroPhotoMissing(true)}
            />
          </div>
        ) : (
          <div className="hero-widget-card-inline">
            <div className="widget-tabs" role="tablist">
              <button className={widgetTab === 'pulse' ? 'active' : ''} onClick={() => setWidgetTab('pulse')}>
                <span className="live-dot" /> Live Pulse
              </button>
              <button className={widgetTab === 'rate' ? 'active' : ''} onClick={() => setWidgetTab('rate')}>
                My Chair Cost
              </button>
              <button className={widgetTab === 'quiz' ? 'active' : ''} onClick={() => setWidgetTab('quiz')}>
                1-Q Quiz
              </button>
            </div>

            {widgetTab === 'pulse' && (
              <div className="widget-body">
                <div className="preview-stat-grid">
                  <button className="preview-stat" onClick={() => onNavigate('cohorts')}>
                    <strong className="tabular">{stats.cohorts}</strong>
                    <span>Live Cohorts</span>
                  </button>
                  <button className="preview-stat" onClick={() => onNavigate('jobs')}>
                    <strong className="tabular">{stats.jobs}</strong>
                    <span>Open Jobs</span>
                  </button>
                  <button className="preview-stat" onClick={() => onNavigate('clinics')}>
                    <strong className="tabular">{stats.clinics}</strong>
                    <span>Opt-In Clinics</span>
                  </button>
                  <button className="preview-stat" onClick={() => onNavigate('learn', 'mentor')}>
                    <strong className="tabular">{stats.questions}</strong>
                    <span>Mentor Q&amp;As</span>
                  </button>
                </div>
                <div className="preview-spotlight">
                  <div className="preview-spotlight-top">
                    <span className="badge badge-teal">Pilot Pricing</span>
                    <span className="preview-price">From {formatINR(1499)}</span>
                  </div>
                  <strong>2-Day Weekend Intensive · Max 4 Observers</strong>
                  <p>Rotary endo, Zirconia crown prep, scanner workflow, printable logbook &amp; co-signed certificate.</p>
                  <div className="widget-dual-links">
                    <button className="preview-link-btn" onClick={() => onNavigate('cohorts')}>
                      View cohorts <IconArrowRight size={14} />
                    </button>
                    <button className="preview-link-btn sky" onClick={() => onNavigate('clinics', 'rental')}>
                      Off-peak chair rental <IconArrowRight size={14} />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {widgetTab === 'rate' && (
              <div className="widget-body quick-calc-widget">
                <div className="quick-rate-readout">
                  <span className="not-rent-badge">Your Clinic’s Own Cost (Not Chair Rent)</span>
                  <strong className="tabular">{formatINR(quickRate)}<span>/hr</span></strong>
                  <small className="muted">Min patient billing/hr to cover {formatINR(quickOverhead)} over {quickHours} hrs</small>
                </div>
                <label className="slider-field">
                  <span>Monthly Fixed Overhead: <strong>{formatINR(quickOverhead)}</strong></span>
                  <input type="range" min="40000" max="400000" step="10000" value={quickOverhead} onChange={(e) => setQuickOverhead(Number(e.target.value))} />
                </label>
                <label className="slider-field">
                  <span>Active Chairs: <strong>{quickChairs}</strong></span>
                  <input type="range" min="1" max="6" step="1" value={quickChairs} onChange={(e) => setQuickChairs(Number(e.target.value))} />
                </label>
                <div className="widget-dual-links">
                  <button className="preview-link-btn" onClick={() => onNavigate('tools', 'calc')}>
                    Full fee calculator <IconArrowRight size={14} />
                  </button>
                  <button className="preview-link-btn sky" onClick={() => onNavigate('clinics', 'rental')}>
                    Rent a chair instead <IconArrowRight size={14} />
                  </button>
                </div>
              </div>
            )}

            {widgetTab === 'quiz' && (
              <div className="widget-body quick-quiz-widget">
                <div className="badge-row">
                  <span className="badge badge-indigo">{teaserQ.topic}</span>
                  <span className="badge diff-easy">Teaser</span>
                </div>
                <strong className="teaser-q">{teaserQ.q}</strong>
                <div className="teaser-opts">
                  {teaserQ.options.slice(0, 3).map((opt, idx) => {
                    const answered = quickPick !== null;
                    let cls = 'teaser-opt';
                    if (answered) {
                      if (idx === teaserQ.ans) cls += ' right';
                      else if (idx === quickPick) cls += ' wrong';
                    }
                    return (
                      <button key={opt} type="button" className={cls} onClick={() => setQuickPick(idx)}>
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {quickPick !== null && (
                  <p className="muted small" style={{ margin: 0 }}>
                    {quickPick === teaserQ.ans ? 'Spot on!' : 'Good try — '} {teaserQ.exp}
                  </p>
                )}
                <button className="preview-link-btn" onClick={() => onNavigate('learn', 'quiz')}>
                  Take full Daily Quiz (30 Qs) <IconArrowRight size={14} />
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {showHeroPhoto && (
        <section className="hero-below-row">
          <div className="panel-card hero-stats-panel">
            <div className="preview-head">
              <span className="preview-dot-label">
                <span className="live-dot" /> Live Bengaluru Snapshot
              </span>
              <span className="preview-badge">Pilot Hub</span>
            </div>
            <div className="preview-stat-grid hero-stat-grid-4">
              <button className="preview-stat" onClick={() => onNavigate('cohorts')}>
                <strong className="tabular">{stats.cohorts}</strong>
                <span>Live Cohorts</span>
              </button>
              <button className="preview-stat" onClick={() => onNavigate('jobs')}>
                <strong className="tabular">{stats.jobs}</strong>
                <span>Open Jobs</span>
              </button>
              <button className="preview-stat" onClick={() => onNavigate('clinics')}>
                <strong className="tabular">{stats.clinics}</strong>
                <span>Opt-In Clinics</span>
              </button>
              <button className="preview-stat" onClick={() => onNavigate('learn', 'mentor')}>
                <strong className="tabular">{stats.questions}</strong>
                <span>Mentor Q&amp;As</span>
              </button>
            </div>
          </div>

          <div className="panel-card hero-widget-panel">
            <div className="widget-tabs" role="tablist">
              <button className={widgetTab === 'pulse' ? 'active' : ''} onClick={() => setWidgetTab('pulse')}>
                <span className="live-dot" /> Live Pulse
              </button>
              <button className={widgetTab === 'rate' ? 'active' : ''} onClick={() => setWidgetTab('rate')}>
                My Chair Cost
              </button>
              <button className={widgetTab === 'quiz' ? 'active' : ''} onClick={() => setWidgetTab('quiz')}>
                1-Q Quiz
              </button>
            </div>

            {widgetTab === 'pulse' && (
              <div className="widget-body">
                <div className="preview-spotlight">
                  <div className="preview-spotlight-top">
                    <span className="badge badge-teal">Pilot Pricing</span>
                    <span className="preview-price">From {formatINR(1499)}</span>
                  </div>
                  <strong>2-Day Weekend Intensive · Max 4 Observers</strong>
                  <p>Rotary endo, Zirconia crown prep, scanner workflow, printable logbook &amp; co-signed certificate.</p>
                  <div className="widget-dual-links">
                    <button className="preview-link-btn" onClick={() => onNavigate('cohorts')}>
                      View cohorts &amp; logbook <IconArrowRight size={14} />
                    </button>
                    <button className="preview-link-btn sky" onClick={() => onNavigate('clinics', 'rental')}>
                      Off-peak chair rental <IconArrowRight size={14} />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {widgetTab === 'rate' && (
              <div className="widget-body quick-calc-widget">
                <div className="quick-rate-readout">
                  <span className="not-rent-badge">Your Clinic’s Own Cost (Not Chair Rent)</span>
                  <strong className="tabular">{formatINR(quickRate)}<span>/hr</span></strong>
                  <small className="muted">Min patient billing/hr to cover {formatINR(quickOverhead)} over {quickHours} hrs</small>
                </div>
                <label className="slider-field">
                  <span>Monthly Fixed Overhead: <strong>{formatINR(quickOverhead)}</strong></span>
                  <input type="range" min="40000" max="400000" step="10000" value={quickOverhead} onChange={(e) => setQuickOverhead(Number(e.target.value))} />
                </label>
                <label className="slider-field">
                  <span>Active Chairs: <strong>{quickChairs}</strong></span>
                  <input type="range" min="1" max="6" step="1" value={quickChairs} onChange={(e) => setQuickChairs(Number(e.target.value))} />
                </label>
                <div className="widget-dual-links">
                  <button className="preview-link-btn" onClick={() => onNavigate('tools', 'calc')}>
                    Full fee calculator <IconArrowRight size={14} />
                  </button>
                  <button className="preview-link-btn sky" onClick={() => onNavigate('clinics', 'rental')}>
                    Rent a chair instead <IconArrowRight size={14} />
                  </button>
                </div>
              </div>
            )}

            {widgetTab === 'quiz' && (
              <div className="widget-body quick-quiz-widget">
                <div className="badge-row">
                  <span className="badge badge-indigo">{teaserQ.topic}</span>
                  <span className="badge diff-easy">Teaser</span>
                </div>
                <strong className="teaser-q">{teaserQ.q}</strong>
                <div className="teaser-opts">
                  {teaserQ.options.slice(0, 3).map((opt, idx) => {
                    const answered = quickPick !== null;
                    let cls = 'teaser-opt';
                    if (answered) {
                      if (idx === teaserQ.ans) cls += ' right';
                      else if (idx === quickPick) cls += ' wrong';
                    }
                    return (
                      <button key={opt} type="button" className={cls} onClick={() => setQuickPick(idx)}>
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {quickPick !== null && (
                  <p className="muted small" style={{ margin: 0 }}>
                    {quickPick === teaserQ.ans ? 'Spot on!' : 'Good try — '} {teaserQ.exp}
                  </p>
                )}
                <button className="preview-link-btn" onClick={() => onNavigate('learn', 'quiz')}>
                  Take full Daily Quiz (30 Qs) <IconArrowRight size={14} />
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {user ? (
        <section className="resume-strip">
          <div className="resume-copy">
            <span className="badge badge-teal">{ROLE_LABELS[user.role] || user.role}</span>
            <strong>Welcome back, {user.full_name.split(' ')[0]}</strong>
            <span className="muted small">Press <kbd>Ctrl</kbd>+<kbd>K</kbd> anytime to jump fast.</span>
          </div>
          <div className="resume-actions">
            <button className="btn-ghost btn-sm" onClick={() => onNavigate('learn', 'fdi')}>
              <IconTooth size={14} /> FDI Chart
            </button>
            <button className="btn-ghost btn-sm" onClick={() => onNavigate('learn', 'quiz')}>
              <IconBrain size={14} /> Daily Quiz
            </button>
            <button className="btn-primary btn-sm" onClick={() => onNavigate(user.role === 'clinic' ? 'my_clinic' : 'cohorts')}>
              {user.role === 'clinic' ? 'Applicant Inbox' : 'View Cohorts'}
            </button>
          </div>
        </section>
      ) : (
        <section className="panel-card onboard-panel">
          <div className="onboard-top">
            <div>
              <h2>Join {APP_NAME} — free in 30 seconds</h2>
              <p className="muted">Pick your role to jump straight into tailored cohorts, jobs, training, or clinic ops.</p>
            </div>
            <div className="segment-toggle">
              <button className={roleGroup === 'dentist' ? 'active' : ''} onClick={() => { setRoleGroup('dentist'); setPickedRole('student_intern'); }}>
                Dentist / Clinic
              </button>
              <button className={roleGroup === 'assistant' ? 'active' : ''} onClick={() => { setRoleGroup('assistant'); setPickedRole('assistant'); }}>
                Dental Assistant
              </button>
            </div>
          </div>

          <div className="role-grid">
            {visibleRoles.map((r) => {
              const Icon = r.icon;
              return (
                <button key={r.id} type="button" className={`role-card ${pickedRole === r.id ? 'selected' : ''}`} onClick={() => setPickedRole(r.id)}>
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
            <button className="btn-primary" onClick={() => onStartRoleSignup(pickedRole)}>
              Continue as {ROLE_CARDS.find((r) => r.id === pickedRole)?.title} <IconArrowRight size={15} />
            </button>
          </div>
        </section>
      )}

      <section className="section-block">
        <div className="section-head">
          <div>
            <h2>Every room of your practice, thoughtfully separated</h2>
            <p className="muted">Same clinical dental foundation — distinct workspaces and tools tailored to each task.</p>
          </div>
        </div>

        <div className="bento-grid">
          {toolCards.map((t) => {
            const Icon = t.icon;
            return (
              <button key={t.id} type="button" className={`bento-card accent-${t.accent}`} onClick={() => onNavigate(t.target || t.id, t.subTab)}>
                <div className="bento-top">
                  <div className="bento-icon-wrap"><Icon size={20} /></div>
                  <span className="bento-tag">{t.tag}</span>
                </div>
                <h3>{t.title}</h3>
                <p>{t.desc}</p>
                <span className="bento-cta">{t.cta} <IconArrowRight size={14} /></span>
              </button>
            );
          })}
        </div>
      </section>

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
                <td className="col-highlight"><IconCheckCircle size={15} /> Batch tickets &amp; printable kit</td>
              </tr>
              <tr>
                <td>Clinic Costs Calculator &amp; Daily Checklist</td>
                <td className="muted">Often locked inside mobile apps</td>
                <td className="col-highlight"><IconCheckCircle size={15} /> Live sliders, SVG bars &amp; BMW dots</td>
              </tr>
              <tr>
                <td>Assistant Training (EN / ಕನ್ನಡ / हिन्दी phrases)</td>
                <td className="muted">App-only or PDF handouts</td>
                <td className="col-highlight"><IconCheckCircle size={15} /> Interactive SOPs + FDI tooth chart</td>
              </tr>
              <tr>
                <td>Clinic &amp; Doctor Directory Privacy</td>
                <td className="muted">Often scraped public directories</td>
                <td className="col-highlight"><IconCheckCircle size={15} /> Opt-in profiles only</td>
              </tr>
              <tr>
                <td>Daily Clinical Quiz &amp; Ask a Mentor</td>
                <td className="muted">Often restricted to native app</td>
                <td className="col-highlight"><IconCheckCircle size={15} /> 1-by-1 drill mode + anonymous Q&amp;A</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
