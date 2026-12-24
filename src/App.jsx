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

async function hashPassword(plain) {
  const enc = new TextEncoder().encode(String(plain || ''));
  const buf = await crypto.subtle.digest('SHA-256', enc);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}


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
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [setPasswordMode, setSetPasswordMode] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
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
  const [paymentRef, setPaymentRef] = useState('');
  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [certTarget, setCertTarget] = useState(null);
  const [reviewsByListing, setReviewsByListing] = useState({});
  const [myClinicRoster, setMyClinicRoster] = useState([]);
  const [submittingBooking, setSubmittingBooking] = useState(false);
  const [myClinic, setMyClinic] = useState(null);
  const [myClinicListingType, setMyClinicListingType] = useState('cohort_2day');
  const [otpStep, setOtpStep] = useState(false);
  const [generatedOtp, setGeneratedOtp] = useState('');
  const [otpInput, setOtpInput] = useState('');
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
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('cohort')) {
        setGeoQuery('');
        setTab('cohorts');
      }
    } catch {}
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
      let fb = await supabase
        .from('bookings_applications')
        .select('listing_id, status, review_rating, review_text')
        .in('status', ['paid', 'confirmed', 'completed']);
      if (fb.error) {
        fb = await supabase
          .from('bookings_applications')
          .select('listing_id, status')
          .in('status', ['paid', 'confirmed', 'completed']);
      }
      if (!fb.error && fb.data) {
        const map = {};
        const revMap = {};
        fb.data.forEach((r) => {
          map[r.listing_id] = (map[r.listing_id] || 0) + 1;
          if (r.review_rating) {
            if (!revMap[r.listing_id]) revMap[r.listing_id] = { sum: 0, count: 0, items: [] };
            revMap[r.listing_id].sum += Number(r.review_rating);
            revMap[r.listing_id].count += 1;
            if (r.review_text) revMap[r.listing_id].items.push(r.review_text);
          }
        });
        setSeatCounts(map);
        setReviewsByListing(revMap);
      } else {
        setSeatCounts({});
        setReviewsByListing({});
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
    if (data) {
      setMyClinic(data);
      fetchMyClinicRoster(data.id);
    }
  }

  async function fetchMyRequests(candidateId) {
    if (!candidateId || !supabase) return;
    // Try v4 columns first
    let res = await supabase
      .from('bookings_applications')
      .select('id, status, note, payment_ref, review_rating, review_text, cancellation_reason, created_at, listings(id, title, listing_type, student_fee, schedule_dates, clinics(clinic_name, area, pincode))')
      .eq('candidate_id', candidateId)
      .order('created_at', { ascending: false });

    // Fallback to base columns if v4 migration hasn't been run in Supabase yet
    if (res.error) {
      res = await supabase
        .from('bookings_applications')
        .select('id, status, note, created_at, listings(id, title, listing_type, student_fee, schedule_dates, clinics(clinic_name, area, pincode))')
        .eq('candidate_id', candidateId)
        .order('created_at', { ascending: false });
    }

    if (res.error) {
      notify(`Could not load requests: ${res.error.message}`, 'error');
      return;
    }
    setMyRequests(res.data || []);
  }

  
  async function fetchMyClinicRoster(clinicId) {
    if (!clinicId || !supabase) return;
    const { data, error } = await supabase
      .from('bookings_applications')
      .select('id, status, payment_ref, note, created_at, listings!inner(id, title, clinic_id, schedule_dates), profiles(full_name, phone, role, reg_number)')
      .eq('listings.clinic_id', clinicId)
      .in('status', ['paid', 'completed'])
      .order('created_at', { ascending: false });
    if (!error && data) setMyClinicRoster(data);
  }

  
  async function submitUtrForRequest(bookingId) {
    const utr = window.prompt('Enter your UPI UTR / Payment Reference ID after paying:');
    if (!utr || !utr.trim()) return;
    const { error } = await supabase
      .from('bookings_applications')
      .update({ payment_ref: utr.trim() })
      .eq('id', bookingId);
    if (error) {
      notify(`Could not save UTR: ${error.message}`, 'error');
      return;
    }
    notify('UTR submitted! Admin will verify and confirm your seat.');
    await Promise.all([loadPublicData(), fetchMyRequests(user.id)]);
  }

  async function cancelMyBooking(bookingId) {
    const reason = window.prompt('Optional cancellation reason:') ?? null;
    if (reason === null) return;
    const { error } = await supabase
      .from('bookings_applications')
      .update({
        status: 'cancelled',
        cancelled_at: new Date().toISOString(),
        cancellation_reason: reason.trim() || null,
      })
      .eq('id', bookingId);
    if (error) {
      notify(`Could not cancel: ${error.message}`, 'error');
      return;
    }
    notify('Booking cancelled. Seat is freed automatically.');
    await Promise.all([loadPublicData(), fetchMyRequests(user.id)]);
  }

  async function submitReview(e) {
    e.preventDefault();
    if (!reviewTarget) return;
    const { error } = await supabase
      .from('bookings_applications')
      .update({
        review_rating: Number(reviewRating) || 5,
        review_text: reviewText.trim() || null,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', reviewTarget.id);
    if (error) {
      notify(`Could not save review: ${error.message}`, 'error');
      return;
    }
    setReviewTarget(null);
    setReviewText('');
    setReviewRating(5);
    notify('Thanks for rating your batch!');
    await Promise.all([loadPublicData(), fetchMyRequests(user.id)]);
  }

  async function handleLogin(e) {
    e.preventDefault();
    const cleaned = normalizePhone(phone);
    const { data, error } = await supabase.from('profiles').select('*').eq('phone', cleaned).maybeSingle();
    if (error || !data) {
      notify('WhatsApp number not found. Switch to Register to create a profile.', 'error');
      return;
    }

    if (!password || password.length < 6) {
      notify('Please enter a password (at least 6 characters).', 'error');
      return;
    }

    const enteredHash = await hashPassword(password);

    // If an older account has no password yet, let them set one right now
    if (!data.password_hash) {
      if (!setPasswordMode) {
        setSetPasswordMode(true);
        notify('No password set for this account yet. Re-enter your new password and click Save & Login.');
        return;
      }
      if (password !== confirmPassword) {
        notify('Passwords do not match.', 'error');
        return;
      }
      const { error: upErr } = await supabase
        .from('profiles')
        .update({ password_hash: enteredHash })
        .eq('id', data.id);
      if (upErr) {
        notify(`Could not save password: ${upErr.message}`, 'error');
        return;
      }
      data.password_hash = enteredHash;
      setSetPasswordMode(false);
      notify('Password saved!');
    } else if (data.password_hash !== enteredHash) {
      notify('Incorrect password for this phone number.', 'error');
      return;
    }

    saveUser(data);
    setPassword('');
    setConfirmPassword('');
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
    if (!password || password.length < 6) {
      notify('Please create a password (at least 6 characters).', 'error');
      return;
    }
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

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      notify('Please enter a valid email address for OTP verification.', 'error');
      return;
    }

    // Real Supabase Email OTP step before creating the profile
    if (!otpStep) {
      setSendingOtp(true);
      const { error: otpErr } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: { shouldCreateUser: true },
      });
      setSendingOtp(false);
      if (otpErr) {
        notify(`Could not send Email OTP: ${otpErr.message}`, 'error');
        return;
      }
      setOtpInput('');
      setOtpStep(true);
      notify(`OTP sent to ${cleanEmail}. Check your inbox (and spam folder).`);
      return;
    }

    const { error: verifyErr } = await supabase.auth.verifyOtp({
      email: cleanEmail,
      token: otpInput.trim(),
      type: 'email',
    });
    if (verifyErr) {
      notify(`Invalid or expired OTP: ${verifyErr.message}`, 'error');
      return;
    }

    payload.email = cleanEmail;
    payload.password_hash = await hashPassword(password);

    let insRes = await supabase.from('profiles').insert([payload]).select().single();
    if (insRes.error && String(insRes.error.message || '').toLowerCase().includes('email')) {
      const { email: _ignored, ...payloadWithoutEmail } = payload;
      insRes = await supabase.from('profiles').insert([payloadWithoutEmail]).select().single();
    }
    const { data, error } = insRes;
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
    setOtpStep(false);
    setOtpInput('');
    setPassword('');
    setConfirmPassword('');
    setSetPasswordMode(false);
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
    setPaymentRef('');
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
          payment_ref: null,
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
              {user.role !== 'clinic' && (
                <button className={tab === 'cohorts' ? 'active' : ''} onClick={() => navigate('cohorts')}>Cohorts</button>
              )}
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
          {installPromptEvent && (
            <button className="btn-ghost btn-sm" onClick={handleInstallApp}>
              Install App
            </button>
          )}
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

        {user && user.role !== 'clinic' && tab === 'cohorts' && (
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
            onHostCohort={() => { setMyClinicListingType('cohort_2day'); if (user?.role === 'clinic') navigate('my_clinic'); else openRoleSignup('clinic'); }}
            reviewsByListing={reviewsByListing}
            notify={notify}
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
            onPostJob={() => { setMyClinicListingType('job_associate'); if (user?.role === 'clinic') navigate('my_clinic'); else openRoleSignup('clinic'); }}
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
            initialListingType={myClinicListingType}
            roster={myClinicRoster}
            onRefreshRoster={() => myClinic && fetchMyClinicRoster(myClinic.id)}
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
            <div className="panel-head-inline">
              <h2>My Requests &amp; Applications</h2>
              <button className="btn-ghost btn-sm" onClick={() => fetchMyRequests(user.id)}>Refresh</button>
            </div>
            {myRequests.length === 0 ? (
              <p className="muted">No cohort seats or jobs requested yet.</p>
            ) : (
              <div className="table-wrap" style={{ marginTop: 12 }}>
                <table>
                  <thead><tr><th>Opportunity</th><th>Clinic</th><th>Fee / UTR</th><th>Status</th><th>Actions</th></tr></thead>
                  <tbody>
                    {myRequests.map((r) => (
                      <tr key={r.id}>
                        <td><strong>{r.listings?.title}</strong><div className="muted small">{r.listings?.schedule_dates || 'Schedule TBA'}</div></td>
                        <td>{r.listings?.clinics?.clinic_name} ({r.listings?.clinics?.area})</td>
                        <td>
                          {r.listings?.student_fee > 0 ? formatINR(r.listings.student_fee) : 'Free'}
                          {r.payment_ref && <div className="muted small">UTR: {r.payment_ref}</div>}
                        </td>
                        <td><span className={`status-pill status-${r.status}`}>{r.status}</span></td>
                        <td>
                          <div className="btn-group">
                            {(r.status === 'pending' || r.status === 'approved') && r.listings?.student_fee > 0 && !r.payment_ref && (
                              <button className="btn-ghost btn-sm" onClick={() => submitUtrForRequest(r.id)}>Add UTR</button>
                            )}
                            {(r.status === 'pending' || r.status === 'approved' || r.status === 'paid') && (
                              <button className="btn-pending" onClick={() => cancelMyBooking(r.id)}>Cancel</button>
                            )}
                            {r.status === 'completed' && (
                              <>
                                <button className="btn-verified" onClick={() => setCertTarget(r)}>Certificate</button>
                                {!r.review_rating && (
                                  <button className="btn-ghost btn-sm" onClick={() => { setReviewTarget(r); setReviewRating(5); setReviewText(''); }}>
                                    Rate Batch
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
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
            {user?.role !== 'clinic' && <button onClick={() => navigate('cohorts')}>Cohorts</button>}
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
        {user?.role !== 'clinic' && (
          <button className={tab === 'cohorts' ? 'active' : ''} onClick={() => navigate('cohorts')}>
            <IconStethoscope size={19} />
            <span>Cohorts</span>
          </button>
        )}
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
                <input type="password" placeholder="Password (min 6 chars)" value={password} onChange={(e) => setPassword(e.target.value)} required />
                {setPasswordMode && (
                  <input type="password" placeholder="Confirm New Password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required />
                )}
                <button type="submit" className="btn-primary btn-block">
                  {setPasswordMode ? 'Save Password & Login' : 'Login'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="form-stack">
                <input placeholder="Full Name (e.g. Dr. Aditi Rao)" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
                <input type="email" placeholder="Email Address (for OTP verification) *" value={email} onChange={(e) => setEmail(e.target.value)} required />
                <input type="tel" placeholder="WhatsApp Number" value={phone} onChange={(e) => setPhone(e.target.value)} required />
                <input type="password" placeholder="Create Password (min 6 chars) *" value={password} onChange={(e) => setPassword(e.target.value)} required />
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
                {otpStep && (
                  <div className="banner banner-info form-stack">
                    <span className="small">Enter the 6-digit OTP sent to <strong>{email.trim().toLowerCase()}</strong>.</span>
                    <input
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="Enter 6-digit OTP"
                      value={otpInput}
                      onChange={(e) => setOtpInput(e.target.value)}
                      required
                    />
                  </div>
                )}
                <button type="submit" className="btn-primary btn-block" disabled={sendingOtp}>
                  {sendingOtp ? 'Sending OTP...' : otpStep ? 'Verify OTP & Create Profile' : 'Send Email OTP & Continue'}
                </button>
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

      {/* Verified Completion Certificate Modal */}
      {certTarget && (
        <div className="modal-backdrop" onClick={() => setCertTarget(null)}>
          <div className="modal-card modal-wide print-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head no-print">
              <h2>Verified Completion Certificate</h2>
              <button className="icon-close" onClick={() => setCertTarget(null)}><IconX size={18} /></button>
            </div>
            <div className="printable-area cert-doc">
              <div className="cert-border">
                <span className="doc-kicker">{APP_NAME}</span>
                <h3>Certificate of Clinical Observership</h3>
                <p className="cert-sub">This certifies that</p>
                <div className="cert-name">{user?.full_name}</div>
                <p className="cert-body">
                  has completed <strong>{certTarget.listings?.title}</strong> at{' '}
                  <strong>{certTarget.listings?.clinics?.clinic_name}</strong> ({certTarget.listings?.clinics?.area})
                  {certTarget.listings?.schedule_dates ? ` on ${certTarget.listings.schedule_dates}` : ''}.
                </p>
                <div className="doc-sign-row" style={{ marginTop: 32 }}>
                  <div>Mentor Dentist &amp; Seal<br />_______________________</div>
                  <div>Program Coordinator<br />{APP_NAME}</div>
                </div>
              </div>
            </div>
            <div className="modal-actions no-print">
              <button className="btn-primary" onClick={() => window.print()}>Print / Save PDF</button>
              <button className="btn-ghost" onClick={() => setCertTarget(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Post-Cohort Review Modal */}
      {reviewTarget && (
        <div className="modal-backdrop" onClick={() => setReviewTarget(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2>Rate Your Batch</h2>
              <button className="icon-close" onClick={() => setReviewTarget(null)}><IconX size={18} /></button>
            </div>
            <p className="muted">{reviewTarget.listings?.title} at {reviewTarget.listings?.clinics?.clinic_name}</p>
            <form onSubmit={submitReview} className="form-stack">
              <select value={reviewRating} onChange={(e) => setReviewRating(Number(e.target.value))}>
                <option value={5}>5 ★ — Excellent</option>
                <option value={4}>4 ★ — Very Good</option>
                <option value={3}>3 ★ — Good</option>
                <option value={2}>2 ★ — Fair</option>
                <option value={1}>1 ★ — Poor</option>
              </select>
              <textarea
                rows="3"
                placeholder="1-line takeaway for future observers..."
                value={reviewText}
                onChange={(e) => setReviewText(e.target.value)}
              />
              <button type="submit" className="btn-primary btn-block">Submit Review</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
