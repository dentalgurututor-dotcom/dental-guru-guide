import { useEffect, useMemo, useState } from 'react';
import { supabase, isSupabaseConfigured } from './supabaseClient';
import {
  APP_CITY_TAG,
  APP_NAME,
  APP_SHORT_NAME,
  COHORT_TYPES,
  JOB_TYPES,
  MDS_SPECIALTIES,
  ORGANIZER_WHATSAPP,
  ROLE_LABELS,
  buildWhatsAppUrl,
  formatINR,
  hasValidOrganizerWhatsApp,
  isMissingTableError,
  normalizePhone,
} from './config';
import {
  IconAward,
  IconBrain,
  IconBriefcase,
  IconBuilding,
  IconCalculator,
  IconClipboardCheck,
  IconGraduationCap,
  IconGrid,
  IconHome,
  IconLock,
  IconLogOut,
  IconMessageCircle,
  IconShoppingBag,
  IconStethoscope,
  IconUser,
  IconX,
} from './components/Icons';
import HomeView from './components/HomeView';
import CohortsView from './components/CohortsView';
import JobsView from './components/JobsView';
import ClinicsView from './components/ClinicsView';
import ToolsView from './components/ToolsView';
import LearnView from './components/LearnView';
import MarketView from './components/MarketView';
import MyClinicView from './components/MyClinicView';
import AdminView from './components/AdminView';

const STORAGE_KEY = 'dental_guru_guide_session_v2';
const SAMPLES_KEY = 'dgg_show_samples_v2';

export default function App() {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('dental_guru_guide_session_v1');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [tab, setTab] = useState('home');
  const [toolsSubTab, setToolsSubTab] = useState('calc');
  const [learnSubTab, setLearnSubTab] = useState('assistant');
  const [showMoreDrawer, setShowMoreDrawer] = useState(false);
  const [showAccountMenu, setShowAccountMenu] = useState(false);

  const [showSamples, setShowSamples] = useState(() => {
    try {
      const v = localStorage.getItem(SAMPLES_KEY);
      return v === null ? true : v === 'true';
    } catch {
      return true;
    }
  });

  const [toast, setToast] = useState(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState('register');
  const [pendingActionListing, setPendingActionListing] = useState(null);
  const [installPromptEvent, setInstallPromptEvent] = useState(null);

  // Public Data State
  const [listings, setListings] = useState([]);
  const [clinics, setClinics] = useState([]);
  const [consultants, setConsultants] = useState([]);
  const [seatCounts, setSeatCounts] = useState({});
  const [mentorQuestions, setMentorQuestions] = useState([]);
  const [marketItems, setMarketItems] = useState([]);
  const [v2Ready, setV2Ready] = useState(false);
  const [loading, setLoading] = useState(false);
  const [dbError, setDbError] = useState('');
  const [geoQuery, setGeoQuery] = useState('');

  // Auth form fields
  const [phone, setPhone] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState('student_intern');
  const [area, setArea] = useState('');
  const [pincode, setPincode] = useState('');
  const [regNumber, setRegNumber] = useState('');
  const [specialty, setSpecialty] = useState(MDS_SPECIALTIES[0]);
  const [expYears, setExpYears] = useState('');
  const [availDays, setAvailDays] = useState('');
  const [feeNote, setFeeNote] = useState('');
  const [bio, setBio] = useState('');
  const [agreedDisclaimer, setAgreedDisclaimer] = useState(false);

  // Booking & Clinic & Requests
  const [activeListing, setActiveListing] = useState(null);
  const [bookingNote, setBookingNote] = useState('');
  const [submittingBooking, setSubmittingBooking] = useState(false);
  const [myClinic, setMyClinic] = useState(null);
  const [myRequests, setMyRequests] = useState([]);

  function notify(msg, type = 'success') {
    setToast({ msg, type });
    window.clearTimeout(window.__dentalGuruToast);
    window.__dentalGuruToast = window.setTimeout(() => setToast(null), 4200);
  }

  function saveUser(profile) {
    setUser(profile);
    try {
      if (profile) localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
      else {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem('dental_guru_guide_session_v1');
      }
    } catch {}
  }

  function toggleSamples() {
    setShowSamples((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SAMPLES_KEY, String(next));
      } catch {}
      return next;
    });
  }

  function navigate(targetTab, sub) {
    setTab(targetTab);
    if (targetTab === 'tools' && sub) setToolsSubTab(sub);
    if (targetTab === 'learn' && sub) setLearnSubTab(sub);
    setShowMoreDrawer(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  useEffect(() => {
    const handler = (e) => {
      e.preventDefault();
      setInstallPromptEvent(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  useEffect(() => {
    if (isSupabaseConfigured) {
      loadPublicData();
    }
  }, []);

  useEffect(() => {
    if (user && isSupabaseConfigured) {
      if (user.role === 'clinic') fetchMyClinic(user.id);
      fetchMyRequests(user.id);
    }
  }, [user]);

  async function loadV2Data() {
    const [qRes, aRes, mRes] = await Promise.all([
      supabase.from('mentor_questions').select('*').neq('status', 'hidden').order('created_at', { ascending: false }),
      supabase.from('mentor_answers').select('*').order('created_at', { ascending: true }),
      supabase.from('marketplace_items').select('*').eq('status', 'open').order('created_at', { ascending: false }),
    ]);

    if (isMissingTableError(qRes.error) || isMissingTableError(mRes.error)) {
      setV2Ready(false);
      return false;
    }

    setV2Ready(true);
    if (!qRes.error && qRes.data) {
      const ansByQ = {};
      (aRes.data || []).forEach((a) => {
        if (!ansByQ[a.question_id]) ansByQ[a.question_id] = [];
        ansByQ[a.question_id].push(a);
      });
      setMentorQuestions(qRes.data.map((q) => ({ ...q, answers: ansByQ[q.id] || [] })));
    }
    if (!mRes.error && mRes.data) {
      setMarketItems(mRes.data);
    }
    return true;
  }

  async function loadConsultants() {
    // Try V2 columns first, fallback gracefully to V1 profile columns
    const res = await supabase
      .from('profiles')
      .select('id, full_name, phone, area, pincode, specialty, is_verified, bio, experience_years, availability_days, fee_note')
      .eq('role', 'mds')
      .order('is_verified', { ascending: false })
      .order('created_at', { ascending: false });

    if (!res.error) {
      setConsultants(res.data || []);
      return;
    }
    const fb = await supabase
      .from('profiles')
      .select('id, full_name, phone, area, pincode, specialty, is_verified')
      .eq('role', 'mds')
      .order('is_verified', { ascending: false });
    if (!fb.error) setConsultants(fb.data || []);
  }

  async function loadPublicData() {
    setLoading(true);
    setDbError('');
    try {
      const [listRes, clinicRes, countRes] = await Promise.all([
        supabase
          .from('listings')
          .select(
            'id, clinic_id, listing_type, title, description, eligible_roles, student_fee, duration_days, max_seats, schedule_dates, case_tags, salary_info, status, created_at, clinics(id, clinic_name, area, pincode, address, google_maps_url, num_chairs, equipment_tags, is_verified, accepts_observers, accepts_mentees)'
          )
          .eq('status', 'open')
          .order('created_at', { ascending: false }),
        supabase
          .from('clinics')
          .select('id, clinic_name, address, area, pincode, google_maps_url, num_chairs, equipment_tags, is_verified, accepts_observers, accepts_mentees, created_at')
          .order('is_verified', { ascending: false })
          .order('created_at', { ascending: false }),
        supabase.rpc('get_listing_seat_counts'),
      ]);

      if (listRes.error) throw listRes.error;
      if (clinicRes.error) throw clinicRes.error;

      setListings(listRes.data || []);
      setClinics(clinicRes.data || []);

      // Only count seats that are paid / confirmed / completed (backend verified)
      const fb = await supabase
        .from('bookings_applications')
        .select('listing_id, status')
        .in('status', ['paid', 'confirmed', 'completed']);
      if (!fb.error && fb.data) {
        const map = {};
        fb.data.forEach((r) => {
          map[r.listing_id] = (map[r.listing_id] || 0) + 1;
        });
        setSeatCounts(map);
      } else {
        setSeatCounts({});
      }

      await Promise.all([loadV2Data(), loadConsultants()]);
    } catch (err) {
      setDbError(err?.message || 'Could not reach Supabase. Check supabase_schema.sql and environment variables.');
    } finally {
      setLoading(false);
    }
  }

  async function fetchMyClinic(ownerId) {
    const { data } = await supabase.from('clinics').select('*').eq('owner_id', ownerId).maybeSingle();
    if (data) setMyClinic(data);
  }

  async function fetchMyRequests(candidateId) {
    const { data, error } = await supabase
      .from('bookings_applications')
      .select('id, status, note, created_at, listings(id, title, listing_type, student_fee, schedule_dates, clinics(clinic_name, area, pincode))')
      .eq('candidate_id', candidateId)
      .order('created_at', { ascending: false });
    if (!error && data) setMyRequests(data);
  }

  async function handleLogin(e) {
    e.preventDefault();
    const cleaned = normalizePhone(phone);
    const { data, error } = await supabase.from('profiles').select('*').eq('phone', cleaned).maybeSingle();
    if (error || !data) {
      notify('WhatsApp number not found. Switch to Register to create a profile.', 'error');
      return;
    }
    saveUser(data);
    setShowAuthModal(false);
    notify(`Welcome back, ${data.full_name}`);
    if (pendingActionListing) {
      setActiveListing(pendingActionListing);
      setPendingActionListing(null);
    } else if (data.role === 'clinic') {
      navigate('my_clinic');
    } else if (data.role === 'assistant') {
      navigate('learn', 'assistant');
    }
  }

  async function handleRegister(e) {
    e.preventDefault();
    if (!agreedDisclaimer) {
      notify('Please accept the pilot disclaimer & scope terms.', 'error');
      return;
    }
    const needsCouncilReg = role !== 'student_intern' && role !== 'assistant';
    if (needsCouncilReg && !regNumber.trim()) {
      notify('State Dental Council Registration Number is required.', 'error');
      return;
    }
    if (role === 'assistant' && !v2Ready) {
      notify('Run supabase_migration_v2.sql in Supabase first to enable Dental Assistant accounts.', 'error');
      return;
    }

    const payload = {
      full_name: fullName.trim(),
      phone: normalizePhone(phone),
      role,
      area: area.trim(),
      pincode: pincode.trim(),
      reg_number:
        role === 'student_intern'
          ? 'INTERN-UNREGISTERED'
          : role === 'assistant'
            ? 'ASSISTANT-STAFF'
            : regNumber.trim(),
      specialty: role === 'mds' ? specialty : null,
    };

    if (v2Ready && role === 'mds') {
      payload.experience_years = expYears ? Number(expYears) : null;
      payload.availability_days = availDays.trim() || null;
      payload.fee_note = feeNote.trim() || null;
      payload.bio = bio.trim() || null;
    }

    const { data, error } = await supabase.from('profiles').insert([payload]).select().single();
    if (error) {
      if (String(error.message).toLowerCase().includes('unique') || error.code === '23505') {
        notify('This WhatsApp number is already registered. Switch to Login.', 'error');
      } else {
        notify(`Signup error: ${error.message}`, 'error');
      }
      return;
    }

    saveUser(data);
    setShowAuthModal(false);
    notify('Profile created! Verification usually takes a few hours.');
    loadConsultants();
    if (pendingActionListing) {
      setActiveListing(pendingActionListing);
      setPendingActionListing(null);
    } else if (data.role === 'clinic') {
      navigate('my_clinic');
    } else if (data.role === 'assistant') {
      navigate('learn', 'assistant');
    }
  }

  function openRoleSignup(selectedRole) {
    setRole(selectedRole);
    setAuthMode('register');
    setShowAuthModal(true);
  }

  function startApplyFlow(item) {
    if (item.isDemo) return;
    if (!user) {
      setPendingActionListing(item);
      setAuthMode('register');
      setShowAuthModal(true);
      return;
    }
    if (user.role === 'student_intern' && (item.listing_type === 'job_associate' || item.listing_type === 'job_visiting_mds' || item.listing_type === 'mentorship')) {
      notify('Unregistered interns/students can only reserve Observership cohorts or assistant openings.', 'error');
      return;
    }
    setBookingNote('');
    setActiveListing(item);
  }

  async function confirmBooking(e) {
    e.preventDefault();
    if (!activeListing || !user) return;
    setSubmittingBooking(true);
    try {
      const { data: existing } = await supabase
        .from('bookings_applications')
        .select('id')
        .eq('listing_id', activeListing.id)
        .eq('candidate_id', user.id)
        .neq('status', 'cancelled')
        .maybeSingle();

      if (existing) {
        notify('You already requested this slot. Check Requests.', 'error');
        setActiveListing(null);
        return;
      }

      const { error } = await supabase.from('bookings_applications').insert([
        {
          listing_id: activeListing.id,
          candidate_id: user.id,
          status: 'pending',
          note: bookingNote.trim() || null,
        },
      ]);
      if (error) throw error;

      const summary = `Hi! I requested "${activeListing.title}" at ${activeListing.clinics?.clinic_name} (${activeListing.clinics?.area}) via ${APP_NAME}. Name: ${user.full_name}, Role: ${ROLE_LABELS[user.role]}, Phone: ${user.phone}.${bookingNote.trim() ? ` Note: ${bookingNote.trim()}` : ''}`;

      setActiveListing(null);
      notify('Request submitted! Opening WhatsApp to confirm quickly.');
      await Promise.all([loadPublicData(), fetchMyRequests(user.id)]);

      if (hasValidOrganizerWhatsApp()) {
        const waUrl = buildWhatsAppUrl(ORGANIZER_WHATSAPP, summary);
        if (waUrl) window.open(waUrl, '_blank', 'noopener,noreferrer');
      } else if (navigator.clipboard) {
        navigator.clipboard.writeText(summary).catch(() => {});
      }
    } catch (err) {
      notify(`Request failed: ${err.message}`, 'error');
    } finally {
      setSubmittingBooking(false);
    }
  }

  async function handleInstallApp() {
    if (!installPromptEvent) return;
    installPromptEvent.prompt();
    await installPromptEvent.userChoice;
    setInstallPromptEvent(null);
  }

  const stats = useMemo(
    () => ({
      cohorts: listings.filter((l) => COHORT_TYPES.includes(l.listing_type)).length,
      jobs: listings.filter((l) => JOB_TYPES.includes(l.listing_type)).length,
      clinics: clinics.length,
      questions: mentorQuestions.length,
    }),
    [listings, clinics, mentorQuestions]
  );

  if (!isSupabaseConfigured) {
    return (
      <div className="setup-screen">
        <div className="panel-card setup-card">
          <h1>{APP_NAME} Setup Needed</h1>
          <p className="muted">
            Paste your Supabase Project URL and Publishable Key into <code>.env.local</code> (or Vercel Environment Variables) and restart/redeploy.
          </p>
          <pre className="code-box">{`VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...`}</pre>
          <p className="muted small">
            Find both inside your Supabase project → <strong>Connect</strong> (or <strong>Settings → API Keys</strong>).
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      {toast && <div className={`toast toast-${toast.type}`}>{toast.msg}</div>}

      {/* Desktop / Mobile Top Bar */}
      <header className="topbar no-print">
        <button className="brand-btn" onClick={() => navigate('home')}>
          <img src="/icon.svg" alt={APP_NAME} className="brand-icon" />
          <div className="brand-text">
            <div className="brand-row">
              <span className="brand-name">{APP_SHORT_NAME}</span>
              <span className="pill-city">{APP_CITY_TAG}</span>
            </div>
          </div>
        </button>

        <nav className="desktop-nav">
          {user ? (
            <>
              <button className={tab === 'cohorts' ? 'active' : ''} onClick={() => navigate('cohorts')}>Cohorts</button>
              <button className={tab === 'jobs' ? 'active' : ''} onClick={() => navigate('jobs')}>Jobs &amp; MDS</button>
              <button className={tab === 'clinics' ? 'active' : ''} onClick={() => navigate('clinics')}>Clinics</button>
              <button className={tab === 'tools' ? 'active' : ''} onClick={() => navigate('tools', 'calc')}>Tools</button>
              <button className={tab === 'learn' ? 'active' : ''} onClick={() => navigate('learn', 'assistant')}>Learn</button>
              <button className={tab === 'market' ? 'active' : ''} onClick={() => navigate('market')}>Market</button>
              {user?.role === 'clinic' && (
                <button className={tab === 'my_clinic' ? 'active' : ''} onClick={() => navigate('my_clinic')}>My Clinic</button>
              )}
              {user && user.role !== 'clinic' && (
                <button className={tab === 'requests' ? 'active' : ''} onClick={() => navigate('requests')}>
                  Requests{myRequests.length > 0 ? ` (${myRequests.length})` : ''}
                </button>
              )}
            </>
          ) : (
            <>
              <button className={tab === 'home' ? 'active' : ''} onClick={() => navigate('home')}>Overview</button>
            </>
          )}
        </nav>

        <div className="topbar-actions">
          {user ? (
            <div className="account-menu">
              <button
                className="account-trigger btn-sm"
                onClick={() => setShowAccountMenu((v) => !v)}
              >
                <IconUser size={14} />
                <span className="hide-xs">{user.full_name.split(' ')[0]} ▾</span>
              </button>
              {showAccountMenu && (
                <div className="account-dropdown">
                  <button onClick={() => { navigate(user.role === 'clinic' ? 'my_clinic' : 'requests'); setShowAccountMenu(false); }}>
                    {user.role === 'clinic' ? 'My Clinic' : 'My Requests'}
                  </button>
                  <button onClick={() => { navigate('admin'); setShowAccountMenu(false); }}>
                    Admin Console
                  </button>
                  <hr className="dropdown-sep" />
                  <button
                    className="danger-text"
                    onClick={() => {
                      setShowAccountMenu(false);
                      saveUser(null);
                      setMyClinic(null);
                      setMyRequests([]);
                      navigate('home');
                      notify('Logged out.');
                    }}
                  >
                    <IconLogOut size={13} /> Sign Out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              className="btn-primary btn-sm"
              onClick={() => {
                setAuthMode('register');
                setShowAuthModal(true);
              }}
            >
              Sign In / Register
            </button>
          )}
        </div>
      </header>

      <main className="main-content">
        {dbError && (
          <div className="banner banner-danger no-print">
            <strong>Database notice:</strong> {dbError}
          </div>
        )}

        {(!user && tab !== 'admin' ? true : tab === 'home') && (
          <HomeView
            user={user}
            stats={stats}
            onNavigate={navigate}
            onStartRoleSignup={openRoleSignup}
            onOpenInstall={handleInstallApp}
            canInstall={Boolean(installPromptEvent)}
          />
        )}

        {user && tab === 'cohorts' && (
          <CohortsView
            user={user}
            listings={listings}
            seatCounts={seatCounts}
            loading={loading}
            showSamples={showSamples}
            onToggleSamples={toggleSamples}
            geoQuery={geoQuery}
            onGeoQuery={setGeoQuery}
            onRefresh={loadPublicData}
            onApply={startApplyFlow}
            onHostCohort={() => (user?.role === 'clinic' ? navigate('my_clinic') : openRoleSignup('clinic'))}
          />
        )}

        {user && tab === 'jobs' && (
          <JobsView
            user={user}
            listings={listings}
            consultants={consultants}
            loading={loading}
            showSamples={showSamples}
            onToggleSamples={toggleSamples}
            geoQuery={geoQuery}
            onGeoQuery={setGeoQuery}
            onRefresh={loadPublicData}
            onApply={startApplyFlow}
            onJoinAsMds={() => openRoleSignup('mds')}
            onPostJob={() => (user?.role === 'clinic' ? navigate('my_clinic') : openRoleSignup('clinic'))}
          />
        )}

        {user && tab === 'clinics' && (
          <ClinicsView
            clinics={clinics}
            listings={listings}
            loading={loading}
            showSamples={showSamples}
            onToggleSamples={toggleSamples}
            geoQuery={geoQuery}
            onGeoQuery={setGeoQuery}
            onRefresh={loadPublicData}
            onJumpToSlots={(clinicName) => {
              setGeoQuery(clinicName);
              navigate('cohorts');
            }}
            onAddClinic={() => (user?.role === 'clinic' ? navigate('my_clinic') : openRoleSignup('clinic'))}
          />
        )}

        {user && tab === 'tools' && (
          <ToolsView user={user} initialSubTab={toolsSubTab} v2Ready={v2Ready} notify={notify} />
        )}

        {user && tab === 'learn' && (
          <LearnView
            user={user}
            initialSubTab={learnSubTab}
            mentorQuestions={mentorQuestions}
            v2Ready={v2Ready}
            showSamples={showSamples}
            onToggleSamples={toggleSamples}
            onRefreshMentor={loadV2Data}
            notify={notify}
          />
        )}

        {user && tab === 'market' && (
          <MarketView
            user={user}
            items={marketItems}
            v2Ready={v2Ready}
            showSamples={showSamples}
            onToggleSamples={toggleSamples}
            onRefresh={loadV2Data}
            notify={notify}
          />
        )}

        {tab === 'my_clinic' && user?.role === 'clinic' && (
          <MyClinicView
            user={user}
            myClinic={myClinic}
            onClinicSaved={(data) => {
              setMyClinic(data);
              loadPublicData();
            }}
            onListingCreated={async (destTab) => {
              await loadPublicData();
              navigate(destTab);
            }}
            notify={notify}
          />
        )}

        {tab === 'requests' && user && (
          <section className="panel-card">
            <h2>My Requests &amp; Applications</h2>
            {myRequests.length === 0 ? (
              <p className="muted">No cohort seats or jobs requested yet.</p>
            ) : (
              <div className="table-wrap" style={{ marginTop: 12 }}>
                <table>
                  <thead><tr><th>Opportunity</th><th>Clinic</th><th>Fee</th><th>Status</th><th>Note</th></tr></thead>
                  <tbody>
                    {myRequests.map((r) => (
                      <tr key={r.id}>
                        <td><strong>{r.listings?.title}</strong><div className="muted small">{r.listings?.schedule_dates || 'Schedule TBA'}</div></td>
                        <td>{r.listings?.clinics?.clinic_name} ({r.listings?.clinics?.area})</td>
                        <td>{r.listings?.student_fee > 0 ? formatINR(r.listings.student_fee) : 'Free'}</td>
                        <td><span className={`status-pill status-${r.status}`}>{r.status}</span></td>
                        <td className="muted small">{r.note || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {tab === 'admin' && (
          <AdminView
            v2Ready={v2Ready}
            showSamples={showSamples}
            onToggleSamples={toggleSamples}
            onPublicRefresh={loadPublicData}
            notify={notify}
          />
        )}
      </main>

      {/* Clean Footer */}
      <footer className="site-footer no-print">
        <div className="footer-inner">
          <div>
            <strong>{APP_NAME}</strong> · Independent Bengaluru Dental Hub
            <p className="muted small">Facilitator platform only. Registered clinical practitioners remain solely responsible for treatment decisions and patient consent.</p>
          </div>
          <div className="footer-links">
            <button onClick={() => navigate('cohorts')}>Cohorts</button>
            <button onClick={() => navigate('jobs')}>Jobs</button>
            <button onClick={() => navigate('tools', 'calc')}>Cost Calc</button>
            <button onClick={() => navigate('learn', 'assistant')}>Academy</button>
            <button onClick={() => navigate('market')}>Market</button>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Nav */}
      <nav className="mobile-bottom-nav no-print">
        <button className={tab === 'home' ? 'active' : ''} onClick={() => navigate('home')}>
          <IconHome size={19} />
          <span>Home</span>
        </button>
        <button className={tab === 'cohorts' ? 'active' : ''} onClick={() => navigate('cohorts')}>
          <IconStethoscope size={19} />
          <span>Cohorts</span>
        </button>
        <button className={tab === 'jobs' ? 'active' : ''} onClick={() => navigate('jobs')}>
          <IconBriefcase size={19} />
          <span>Jobs</span>
        </button>
        <button className={tab === 'tools' ? 'active' : ''} onClick={() => navigate('tools', 'calc')}>
          <IconCalculator size={19} />
          <span>Tools</span>
        </button>
        <button
          className={['clinics', 'learn', 'market', 'my_clinic', 'requests', 'admin'].includes(tab) ? 'active' : ''}
          onClick={() => setShowMoreDrawer(true)}
        >
          <IconGrid size={19} />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile "All Tools" Slide-Up Drawer */}
      {showMoreDrawer && (
        <div className="modal-backdrop bottom-sheet-backdrop" onClick={() => setShowMoreDrawer(false)}>
          <div className="drawer-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>All Modules</h3>
              <button className="icon-close" onClick={() => setShowMoreDrawer(false)}><IconX size={18} /></button>
            </div>
            <div className="drawer-grid">
              <button onClick={() => navigate('clinics')}><IconBuilding size={18} /> Clinics Directory</button>
              <button onClick={() => navigate('tools', 'checklist')}><IconClipboardCheck size={18} /> Ops Checklist</button>
              <button onClick={() => navigate('learn', 'assistant')}><IconGraduationCap size={18} /> Assistant Academy</button>
              <button onClick={() => navigate('learn', 'quiz')}><IconBrain size={18} /> Daily Quiz</button>
              <button onClick={() => navigate('learn', 'mentor')}><IconMessageCircle size={18} /> Ask a Mentor</button>
              <button onClick={() => navigate('market')}><IconShoppingBag size={18} /> Equipment Market</button>
              {user?.role === 'clinic' && (
                <button onClick={() => navigate('my_clinic')}><IconAward size={18} /> My Clinic</button>
              )}
              {user && user.role !== 'clinic' && (
                <button onClick={() => navigate('requests')}><IconUser size={18} /> My Requests</button>
              )}
              <button onClick={() => navigate('admin')}><IconLock size={18} /> Admin Console</button>
            </div>
          </div>
        </div>
      )}

      {/* Auth Modal */}
      {showAuthModal && (
        <div className="modal-backdrop" onClick={() => setShowAuthModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2>{authMode === 'login' ? 'Welcome Back' : `Join ${APP_NAME}`}</h2>
              <button className="icon-close" onClick={() => setShowAuthModal(false)}><IconX size={18} /></button>
            </div>

            <div className="subtabs" style={{ marginBottom: 12 }}>
              <button className={authMode === 'register' ? 'active' : ''} onClick={() => setAuthMode('register')}>Register</button>
              <button className={authMode === 'login' ? 'active' : ''} onClick={() => setAuthMode('login')}>Login</button>
            </div>

            {authMode === 'login' ? (
              <form onSubmit={handleLogin} className="form-stack">
                <input type="tel" placeholder="Registered WhatsApp Number" value={phone} onChange={(e) => setPhone(e.target.value)} required />
                <button type="submit" className="btn-primary btn-block">Login</button>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="form-stack">
                <input placeholder="Full Name (e.g. Dr. Aditi Rao)" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
                <input type="tel" placeholder="WhatsApp Number" value={phone} onChange={(e) => setPhone(e.target.value)} required />
                <select value={role} onChange={(e) => setRole(e.target.value)}>
                  <option value="student_intern">Final-Year / Intern (Observership Cohorts Only)</option>
                  <option value="bds">Registered BDS Graduate</option>
                  <option value="mds">Registered MDS Specialist / Visiting Consultant</option>
                  <option value="clinic">Clinic Owner (Host / Hire)</option>
                  <option value="assistant">Dental Assistant (Training &amp; Jobs)</option>
                </select>
                <div className="form-grid-2">
                  <input placeholder="Area (e.g. HSR Layout)" value={area} onChange={(e) => setArea(e.target.value)} required />
                  <input placeholder="Pin Code (e.g. 560102)" value={pincode} onChange={(e) => setPincode(e.target.value)} required />
                </div>
                {role !== 'student_intern' && role !== 'assistant' && (
                  <input placeholder="State Dental Council Reg. No. *" value={regNumber} onChange={(e) => setRegNumber(e.target.value)} required />
                )}
                {role === 'mds' && (
                  <>
                    <select value={specialty} onChange={(e) => setSpecialty(e.target.value)}>
                      {MDS_SPECIALTIES.map((s) => <option key={s}>{s}</option>)}
                    </select>
                    {v2Ready && (
                      <>
                        <div className="form-grid-2">
                          <input type="number" min="0" max="50" placeholder="Years Experience" value={expYears} onChange={(e) => setExpYears(e.target.value)} />
                          <input placeholder="Available Days (e.g. Mon, Wed)" value={availDays} onChange={(e) => setAvailDays(e.target.value)} />
                        </div>
                        <input placeholder="Fee Model (e.g. Case split / per-canal)" value={feeNote} onChange={(e) => setFeeNote(e.target.value)} />
                        <textarea rows="2" placeholder="Brief bio / procedures covered..." value={bio} onChange={(e) => setBio(e.target.value)} />
                      </>
                    )}
                  </>
                )}
                <label className="disclaimer-check">
                  <input type="checkbox" checked={agreedDisclaimer} onChange={(e) => setAgreedDisclaimer(e.target.checked)} required />
                  <span>
                    I understand {APP_NAME} is a facilitator only. Unregistered students/interns may observe and assist on models only — no diagnosis, prescriptions, or live-patient procedures.
                  </span>
                </label>
                <button type="submit" className="btn-primary btn-block">Create Free Profile</button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Reserve Seat / Apply Modal */}
      {activeListing && (
        <div className="modal-backdrop" onClick={() => setActiveListing(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2>{activeListing.student_fee > 0 ? 'Reserve Cohort Seat' : 'Apply for Role'}</h2>
              <button className="icon-close" onClick={() => setActiveListing(null)}><IconX size={18} /></button>
            </div>
            <p>
              <strong>{activeListing.title}</strong> at {activeListing.clinics?.clinic_name} ({activeListing.clinics?.area})
            </p>
            {activeListing.student_fee > 0 && (
              <p className="modal-price">
                Pilot fee: <strong>{formatINR(activeListing.student_fee)}</strong> (collected via UPI/Razorpay after batch date confirmation)
              </p>
            )}
            <form onSubmit={confirmBooking} className="form-stack">
              <textarea
                rows="3"
                placeholder="Optional note (preferred timings, experience, cases you want to observe)..."
                value={bookingNote}
                onChange={(e) => setBookingNote(e.target.value)}
              />
              <button type="submit" className="btn-primary btn-block" disabled={submittingBooking}>
                {submittingBooking ? 'Submitting...' : activeListing.student_fee > 0 ? 'Confirm Seat Request' : 'Submit Application'}
              </button>
              <p className="muted small">
                {hasValidOrganizerWhatsApp()
                  ? 'After submitting, WhatsApp opens with your pre-filled confirmation message.'
                  : 'Request is logged in Admin and copied to clipboard for WhatsApp follow-up.'}
              </p>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
