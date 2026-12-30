import { useEffect, useMemo, useState } from 'react';
import { supabase, isSupabaseConfigured } from './supabaseClient';
import { sendRegistrationOtp, verifyRegistrationOtp } from './api/auth.api';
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
  hashPassword,
  isMissingTableError,
  isValidIndianMobile,
  needsHashUpgrade,
  normalizePhone,
  verifyPassword,
} from './config';
import { CircuitBreaker, TTLCache, checkRateLimit, createIdempotencyKey, isMissingColumnError } from './utils/appUtils';
import { isBatchExpired } from './utils/batchDates';
import { formatClinicDisplayLabel, resolveCanonicalArea } from './utils/locations';
import { logEvent } from './utils/logger';
import {
  IconAward,
  IconBrain,
  IconBriefcase,
  IconBuilding,
  IconCalculator,
  IconClipboardCheck,
  IconDownload,
  IconFileText,
  IconGraduationCap,
  IconGrid,
  IconHome,
  IconLogOut,
  IconMessageCircle,
  IconMoon,
  IconSearch,
  IconShoppingBag,
  IconSun,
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
import QuickJumpModal from './components/QuickJumpModal';
import AreaAutocomplete from './components/AreaAutocomplete';

const STORAGE_KEY = 'dental_guru_guide_session_v3';
const SAMPLES_KEY = 'dgg_show_samples_v2';
const THEME_KEY = 'dgg_theme_v1';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const publicCache = new TTLCache(30000, 20);
const dbCircuit = new CircuitBreaker({ failureThreshold: 3, resetTimeoutMs: 20000 });

function formatAuthError(error, context = 'Operation') {
  const raw = String(error?.message || `${context} failed.`);
  const low = raw.toLowerCase();

  if (low.includes('email') && (low.includes('column') || low.includes('schema cache'))) {
    return 'Run supabase_migration_v5_email_recovery.sql in Supabase first.';
  }
  if (low.includes('password_hash')) {
    return 'Run supabase_migration_v4_fixes.sql in Supabase first.';
  }
  if (low.includes('email') && (low.includes('unique') || error?.code === '23505')) {
    return 'This email is already linked to another account. Use Login or Forgot password.';
  }
  if (low.includes('unique') || error?.code === '23505') {
    return 'This mobile number is already registered. Switch to Login.';
  }
  return `${context} error: ${raw}`;
}

export default function App() {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [tab, setTab] = useState(() => {
    if (
      typeof window !== 'undefined' &&
      (window.location.hash === '#admin' || window.location.search.includes('admin=1'))
    ) {
      return 'admin';
    }
    return 'home';
  });
  const [clinicsSubTab, setClinicsSubTab] = useState('directory');
  const [toolsSubTab, setToolsSubTab] = useState('calc');
  const [learnSubTab, setLearnSubTab] = useState('assistant');
  const [showMoreDrawer, setShowMoreDrawer] = useState(false);
  const [pendingRoute, setPendingRoute] = useState(null);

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
  const [showInstallModal, setShowInstallModal] = useState(false);
  const [showQuickJump, setShowQuickJump] = useState(false);
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem(THEME_KEY) || 'light';
    } catch {
      return 'light';
    }
  });

  const [listings, setListings] = useState([]);
  const [clinics, setClinics] = useState([]);
  const [consultants, setConsultants] = useState([]);
  const [seatCounts, setSeatCounts] = useState({});
  const [mentorQuestions, setMentorQuestions] = useState([]);
  const [marketItems, setMarketItems] = useState([]);
  const [v2Ready, setV2Ready] = useState(false);
  const [monetizationReady, setMonetizationReady] = useState(false);
  const [rentalReady, setRentalReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [dbError, setDbError] = useState('');
  const [circuitBanner, setCircuitBanner] = useState(null);
  const [geoQuery, setGeoQuery] = useState('');
  const [clinicFilter, setClinicFilter] = useState(null);

  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [legacyUserNeedingPw, setLegacyUserNeedingPw] = useState(null);
  const [newLegacyPw, setNewLegacyPw] = useState('');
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

  // Registration Email OTP state
  const [regStep, setRegStep] = useState('form'); // 'form' | 'otp'
  const [regOtp, setRegOtp] = useState('');
  const [regBusy, setRegBusy] = useState(false);
  const [pendingProfilePayload, setPendingProfilePayload] = useState(null);

  const [otpEmail, setOtpEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpBusy, setOtpBusy] = useState(false);

  // Recovery Email & Forgot Password state
  const [email, setEmail] = useState('');
  const [legacyUserNeedingEmail, setLegacyUserNeedingEmail] = useState(null);
  const [linkEmailInput, setLinkEmailInput] = useState('');
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotStep, setForgotStep] = useState('email'); // 'email' | 'otp' | 'new_password'
  const [forgotProfile, setForgotProfile] = useState(null);
  const [forgotNewPw, setForgotNewPw] = useState('');
  const [forgotBusy, setForgotBusy] = useState(false);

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
      if (profile) {
        const { password_hash, ...safe } = profile;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(safe));
      } else {
        localStorage.removeItem(STORAGE_KEY);
        if (isSupabaseConfigured && supabase) {
          supabase.auth.signOut().catch(() => {});
        }
      }
    } catch {}
  }

  function resetAuthFlows() {
    setLegacyUserNeedingPw(null);
    setLegacyUserNeedingEmail(null);
    setRegStep('form');
    setRegOtp('');
    setPendingProfilePayload(null);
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
    if (targetTab === 'admin') {
      setTab('admin');
      setShowMoreDrawer(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!user && targetTab !== 'home') {
      setPendingRoute({ targetTab, sub });
      setAuthMode('login');
      setShowAuthModal(true);
      return;
    }
    setTab(targetTab);
    if (targetTab === 'cohorts' && sub !== 'keep_clinic') setClinicFilter(null);
    if (targetTab === 'clinics' && sub) setClinicsSubTab(sub);
    if (targetTab === 'tools' && sub) setToolsSubTab(sub);
    if (targetTab === 'learn' && sub) setLearnSubTab(sub);
    setShowMoreDrawer(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowQuickJump((open) => !open);
      }
    };
    const onHash = () => {
      if (window.location.hash === '#admin') setTab('admin');
    };
    const onInstall = (e) => {
      e.preventDefault();
      setInstallPromptEvent(e);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('hashchange', onHash);
    window.addEventListener('beforeinstallprompt', onInstall);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('beforeinstallprompt', onInstall);
    };
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {}
  }, [theme]);

  useEffect(() => {
    if (isSupabaseConfigured) loadPublicData();
  }, []);

  useEffect(() => {
    if (user && isSupabaseConfigured) {
      if (user.role === 'clinic') fetchMyClinic(user.id);
      fetchMyRequests(user.id);
    }
  }, [user]);

  async function loadMonetizationStatus() {
    const { error } = await supabase.from('monetization_requests').select('id').limit(1);
    setMonetizationReady(!error && !isMissingTableError(error));
  }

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
    if (!mRes.error && mRes.data) setMarketItems(mRes.data);
    return true;
  }

  async function loadConsultants() {
    const res = await supabase
      .from('profiles')
      .select(
        'id, full_name, phone, area, pincode, specialty, is_verified, mobile_verified, bio, experience_years, availability_days, fee_note'
      )
      .eq('role', 'mds')
      .order('mobile_verified', { ascending: false })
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

  async function loadPublicData(forceFresh = false) {
    if (!forceFresh) {
      const cached = publicCache.get('public_snapshot');
      if (cached) {
        setListings(cached.listings);
        setClinics(cached.clinics);
        setSeatCounts(cached.seatCounts);
        return;
      }
    }
    if (!dbCircuit.canAttempt()) {
      const st = dbCircuit.getStatus();
      setCircuitBanner(`Database temporarily paused/slow — pausing retries for ${st.retryInSec}s.`);
      return;
    }

    setLoading(true);
    setDbError('');
    setCircuitBanner(null);
    try {
      const [listRes, clinicRes, countRes] = await Promise.all([
        supabase
          .from('listings')
          .select(
            'id, clinic_id, listing_type, title, description, eligible_roles, student_fee, duration_days, max_seats, schedule_dates, batch_start_date, batch_end_date, auto_hide_expired, rental_meta, case_tags, salary_info, status, created_at, clinics(id, clinic_name, branch_label, area, area_key, pincode, address, google_maps_url, num_chairs, equipment_tags, is_verified, accepts_observers, accepts_mentees)'
          )
          .eq('status', 'open')
          .order('created_at', { ascending: false }),
        supabase
          .from('clinics')
          .select(
            'id, clinic_name, branch_label, address, area, area_key, pincode, google_maps_url, num_chairs, equipment_tags, is_verified, accepts_observers, accepts_mentees, created_at'
          )
          .order('is_verified', { ascending: false })
          .order('created_at', { ascending: false }),
        supabase.rpc('get_listing_seat_counts'),
      ]);

      let finalListData = listRes.data;
      if (!listRes.error) setRentalReady(true);
      if (listRes.error) {
        if (isMissingColumnError(listRes.error, 'rental_meta')) setRentalReady(false);
        const missingNewListCols =
          isMissingColumnError(listRes.error, 'batch_start_date') ||
          isMissingColumnError(listRes.error, 'batch_end_date') ||
          isMissingColumnError(listRes.error, 'auto_hide_expired') ||
          isMissingColumnError(listRes.error, 'branch_label') ||
          isMissingColumnError(listRes.error, 'area_key') ||
          isMissingColumnError(listRes.error, 'rental_meta');

        if (missingNewListCols) {
          const fbList = await supabase
            .from('listings')
            .select(
              'id, clinic_id, listing_type, title, description, eligible_roles, student_fee, duration_days, max_seats, schedule_dates, case_tags, salary_info, status, created_at, clinics(id, clinic_name, area, pincode, address, google_maps_url, num_chairs, equipment_tags, is_verified, accepts_observers, accepts_mentees)'
            )
            .eq('status', 'open')
            .order('created_at', { ascending: false });
          if (fbList.error) throw fbList.error;
          finalListData = fbList.data;
        } else {
          throw listRes.error;
        }
      }

      let finalClinicData = clinicRes.data;
      if (clinicRes.error) {
        if (
          isMissingColumnError(clinicRes.error, 'branch_label') ||
          isMissingColumnError(clinicRes.error, 'area_key')
        ) {
          const fbCl = await supabase
            .from('clinics')
            .select(
              'id, clinic_name, address, area, pincode, google_maps_url, num_chairs, equipment_tags, is_verified, accepts_observers, accepts_mentees, created_at'
            )
            .order('is_verified', { ascending: false })
            .order('created_at', { ascending: false });
          if (fbCl.error) throw fbCl.error;
          finalClinicData = fbCl.data;
        } else {
          throw clinicRes.error;
        }
      }

      const nextSeatMap = {};
      if (!countRes.error && Array.isArray(countRes.data)) {
        countRes.data.forEach((r) => {
          nextSeatMap[r.listing_id] = Number(r.taken_count || 0);
        });
      } else {
        const fb = await supabase
          .from('bookings_applications')
          .select('listing_id, status')
          .in('status', ['approved', 'paid', 'completed']);
        if (!fb.error && fb.data) {
          fb.data.forEach((r) => {
            nextSeatMap[r.listing_id] = (nextSeatMap[r.listing_id] || 0) + 1;
          });
        }
      }

      const nextListings = finalListData || [];
      const nextClinics = finalClinicData || [];
      setListings(nextListings);
      setClinics(nextClinics);
      setSeatCounts(nextSeatMap);
      publicCache.set('public_snapshot', { listings: nextListings, clinics: nextClinics, seatCounts: nextSeatMap });
      dbCircuit.recordSuccess();

      await Promise.all([loadV2Data(), loadConsultants(), loadMonetizationStatus()]);
    } catch (err) {
      dbCircuit.recordFailure();
      const st = dbCircuit.getStatus();
      logEvent('error', 'app.load_public_failed', { error: err?.message, circuit: st.state });
      if (st.state === 'OPEN') {
        setCircuitBanner(`Database temporarily unreachable — retrying safely after ${st.retryInSec}s.`);
      }
      setDbError(err?.message || 'Could not reach Supabase. Check SQL schema and environment variables.');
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
      .select(
        'id, status, note, created_at, listings(id, title, listing_type, student_fee, schedule_dates, clinics(clinic_name, area, pincode))'
      )
      .eq('candidate_id', candidateId)
      .order('created_at', { ascending: false });
    if (!error && data) setMyRequests(data);
  }

  async function cancelBookingRequest(bookingId) {
    if (!window.confirm('Cancel this request?')) return;
    const prevReqs = myRequests;
    setMyRequests((list) => list.map((r) => (r.id === bookingId ? { ...r, status: 'cancelled' } : r)));
    const { error } = await supabase.from('bookings_applications').update({ status: 'cancelled' }).eq('id', bookingId);
    if (error) {
      setMyRequests(prevReqs);
      notify(`Could not cancel: ${error.message}`, 'error');
      return;
    }
    publicCache.invalidate('public_snapshot');
    notify('Request cancelled.');
    await Promise.all([loadPublicData(true), fetchMyRequests(user.id)]);
  }

  function finishAuthRedirect(profile) {
    saveUser(profile);
    setShowAuthModal(false);
    setPassword('');
    resetAuthFlows();
    setNewLegacyPw('');
    setLinkEmailInput('');
    setForgotStep('email');
    setForgotOtp('');
    setForgotNewPw('');
    setForgotProfile(null);
    if (pendingActionListing) {
      setActiveListing(pendingActionListing);
      setPendingActionListing(null);
      return;
    }
    if (pendingRoute) {
      const { targetTab, sub } = pendingRoute;
      setPendingRoute(null);
      setTab(targetTab);
      if (targetTab === 'clinics' && sub) setClinicsSubTab(sub);
      if (targetTab === 'tools' && sub) setToolsSubTab(sub);
      if (targetTab === 'learn' && sub) setLearnSubTab(sub);
      return;
    }
    if (profile.role === 'clinic') setTab('my_clinic');
    else if (profile.role === 'assistant') {
      setTab('learn');
      setLearnSubTab('assistant');
    } else {
      setTab('cohorts');
    }
  }

  async function handleLogin(e) {
    e.preventDefault();
    const rl = checkRateLimit('login', 5, 60000);
    if (!rl.allowed) {
      notify(`Too many login attempts. Wait ${rl.retryAfterSec}s.`, 'error');
      return;
    }
    const cleaned = normalizePhone(phone);
    if (!isValidIndianMobile(cleaned)) {
      notify('Enter a valid 10-digit Indian mobile number.', 'error');
      return;
    }
    const { data, error } = await supabase.from('profiles').select('*').eq('phone', cleaned).maybeSingle();
    if (error || !data) {
      notify('Mobile number not found. Switch to Sign Up.', 'error');
      return;
    }
    if (!data.password_hash) {
      setLegacyUserNeedingPw(data);
      notify('Create a password to protect your account.');
      return;
    }
    const ok = await verifyPassword(password, data.password_hash);
    if (!ok) {
      logEvent('warn', 'auth.login_failed', { phone: cleaned });
      notify('Incorrect password. Please try again.', 'error');
      return;
    }
    if (needsHashUpgrade(data.password_hash)) {
      const upgraded = await hashPassword(password);
      supabase.from('profiles').update({ password_hash: upgraded }).eq('id', data.id).then(() => {});
    }
    if (!data.email) {
      setLegacyUserNeedingEmail(data);
      setLinkEmailInput('');
      notify('Add a recovery email so you can reset your password anytime.');
      return;
    }
    notify(`Welcome back, ${data.full_name}`);
    finishAuthRedirect(data);
  }

  async function handleSetLegacyPassword(e) {
    e.preventDefault();
    if (newLegacyPw.length < 6) {
      notify('Password must be at least 6 characters.', 'error');
      return;
    }
    const hashed = await hashPassword(newLegacyPw);
    const { data, error } = await supabase
      .from('profiles')
      .update({ password_hash: hashed })
      .eq('id', legacyUserNeedingPw.id)
      .select()
      .single();
    if (error) {
      notify(formatAuthError(error, 'Could not set password'), 'error');
      return;
    }
    notify('Password saved!');
    finishAuthRedirect(data);
  }

  async function handleRegister(e) {
    e.preventDefault();
    const rl = checkRateLimit('register', 4, 60000);
    if (!rl.allowed) {
      notify(`Too many signup attempts. Wait ${rl.retryAfterSec}s.`, 'error');
      return;
    }
    if (!agreedDisclaimer) {
      notify('Please accept the scope disclaimer.', 'error');
      return;
    }
    const cleanPhone = normalizePhone(phone);
    if (!isValidIndianMobile(cleanPhone)) {
      notify('Enter a valid 10-digit Indian mobile number (starts with 6–9).', 'error');
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
      notify('Enter a valid recovery email address.', 'error');
      return;
    }
    if (password.length < 6) {
      notify('Password must be at least 6 characters.', 'error');
      return;
    }
    const needsCouncilReg = role !== 'student_intern' && role !== 'assistant';
    if (needsCouncilReg && !regNumber.trim()) {
      notify('State Dental Council Registration Number is required.', 'error');
      return;
    }
    if (role === 'assistant' && !v2Ready) {
      notify('Run SQL migrations in Supabase first to enable Dental Assistant accounts.', 'error');
      return;
    }

    const resolvedArea = resolveCanonicalArea(area, pincode);
    const pwHash = await hashPassword(password);
    const payload = {
      full_name: fullName.trim(),
      phone: cleanPhone,
      email: cleanEmail,
      role,
      area: resolvedArea.area,
      area_key: resolvedArea.canonicalKey,
      pincode: pincode.trim(),
      password_hash: pwHash,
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

    setRegBusy(true);
    const { error: otpErr } = await sendRegistrationOtp(cleanEmail);
    setRegBusy(false);
    if (otpErr) {
      notify(`Could not send OTP: ${otpErr.message}`, 'error');
      return;
    }

    setPendingProfilePayload(payload);
    setRegOtp('');
    setRegStep('otp');
    notify('Verification OTP sent to your email. Enter it to finish signup.');
  }

  async function handleVerifyRegisterOtp(e) {
    e.preventDefault();
    if (!pendingProfilePayload) {
      setRegStep('form');
      return;
    }
    const token = regOtp.trim().replace(/\D/g, '');
    if (token.length < 6 || token.length > 8) {
      notify('Enter the 6 to 8 digit OTP code from your email.', 'error');
      return;
    }

    setRegBusy(true);
    const { error: verifyErr } = await verifyRegistrationOtp(pendingProfilePayload.email, token);
    if (verifyErr) {
      setRegBusy(false);
      notify(`Invalid or expired OTP: ${verifyErr.message}`, 'error');
      return;
    }

    let { data, error } = await supabase.from('profiles').insert([pendingProfilePayload]).select().single();
    if (error && isMissingColumnError(error, 'area_key')) {
      const { area_key, ...legacyProf } = pendingProfilePayload;
      ({ data, error } = await supabase.from('profiles').insert([legacyProf]).select().single());
    }
    setRegBusy(false);
    if (error) {
      notify(formatAuthError(error, 'Signup'), 'error');
      return;
    }

    setRegStep('form');
    setRegOtp('');
    setPendingProfilePayload(null);
    notify('Email verified & profile created!');
    loadConsultants();
    finishAuthRedirect(data);
  }

  async function handleSendEmailOtp(e) {
    e.preventDefault();
    if (!otpEmail.trim()) return;
    const rl = checkRateLimit('email_otp', 1, 60000);
    if (!rl.allowed) {
      notify(`Please wait ${rl.retryAfterSec}s before requesting another OTP.`, 'error');
      return;
    }
    setOtpBusy(true);
    const { error } = await supabase.auth.signInWithOtp({ email: otpEmail.trim() });
    setOtpBusy(false);
    if (error) {
      notify(`OTP error: ${error.message}`, 'error');
      return;
    }
    setOtpSent(true);
    notify('OTP sent. Check your email inbox or spam.');
  }

  async function handleVerifyEmailOtp(e) {
    e.preventDefault();
    const token = otpCode.trim().replace(/\D/g, '');
    if (token.length < 6 || token.length > 8) {
      notify('Enter the 6 to 8 digit OTP code from your email.', 'error');
      return;
    }
    setOtpBusy(true);
    const { error } = await supabase.auth.verifyOtp({ email: otpEmail.trim(), token, type: 'email' });
    setOtpBusy(false);
    if (error) {
      notify(`Verification failed: ${error.message}`, 'error');
      return;
    }
    setOtpSent(false);
    setOtpCode('');
    setAuthMode('login');
    notify('Email verified! Sign in with your mobile & password.');
  }

  async function handleSaveLegacyEmail(e) {
    e.preventDefault();
    const cleanEmail = linkEmailInput.trim().toLowerCase();
    if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
      notify('Enter a valid email address.', 'error');
      return;
    }
    const { data, error } = await supabase
      .from('profiles')
      .update({ email: cleanEmail })
      .eq('id', legacyUserNeedingEmail.id)
      .select()
      .single();
    if (error) {
      notify(formatAuthError(error, 'Could not save email'), 'error');
      return;
    }
    notify('Recovery email saved!');
    finishAuthRedirect(data);
  }

  async function handleForgotSendOtp(e) {
    e.preventDefault();
    const cleanEmail = forgotEmail.trim().toLowerCase();
    if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
      notify('Enter a valid recovery email address.', 'error');
      return;
    }
    const rl = checkRateLimit('forgot_otp', 1, 60000);
    if (!rl.allowed) {
      notify(`Please wait ${rl.retryAfterSec}s before requesting another recovery OTP.`, 'error');
      return;
    }
    setForgotBusy(true);
    const { data: prof, error: lookupErr } = await supabase
      .from('profiles')
      .select('*')
      .eq('email', cleanEmail)
      .maybeSingle();

    if (lookupErr) {
      setForgotBusy(false);
      notify(formatAuthError(lookupErr, 'Lookup'), 'error');
      return;
    }
    if (!prof) {
      setForgotBusy(false);
      notify('No account found with that recovery email. Contact Admin if your email was not linked yet.', 'error');
      return;
    }

    const { error: otpErr } = await supabase.auth.signInWithOtp({ email: cleanEmail });
    setForgotBusy(false);
    if (otpErr) {
      notify(`Could not send OTP: ${otpErr.message}`, 'error');
      return;
    }
    setForgotProfile(prof);
    setForgotStep('otp');
    notify('Recovery OTP sent. Check your email inbox or spam.');
  }

  async function handleForgotVerifyOtp(e) {
    e.preventDefault();
    const cleanEmail = forgotEmail.trim().toLowerCase();
    const token = forgotOtp.trim().replace(/\D/g, '');
    if (token.length < 6 || token.length > 8) {
      notify('Enter the 6 to 8 digit OTP code from your email.', 'error');
      return;
    }
    setForgotBusy(true);
    const { error } = await supabase.auth.verifyOtp({ email: cleanEmail, token, type: 'email' });
    setForgotBusy(false);
    if (error) {
      notify(`Invalid or expired OTP: ${error.message}`, 'error');
      return;
    }
    setForgotStep('new_password');
    notify('Email verified! Enter your new password.');
  }

  async function handleForgotSavePassword(e) {
    e.preventDefault();
    if (!forgotProfile?.id) {
      notify('Please restart password recovery.', 'error');
      setForgotStep('email');
      return;
    }
    if (forgotNewPw.length < 6) {
      notify('Password must be at least 6 characters.', 'error');
      return;
    }
    setForgotBusy(true);
    const hashed = await hashPassword(forgotNewPw);
    const { data, error } = await supabase
      .from('profiles')
      .update({ password_hash: hashed })
      .eq('id', forgotProfile.id)
      .select()
      .single();
    setForgotBusy(false);
    if (error) {
      notify(formatAuthError(error, 'Could not update password'), 'error');
      return;
    }
    notify('Password reset! Logged in.');
    finishAuthRedirect(data);
  }

  function openForgotMode() {
    setAuthMode('forgot');
    setForgotStep('email');
    setForgotOtp('');
    setForgotNewPw('');
    setForgotProfile(null);
    resetAuthFlows();
  }

  function openRoleSignup(selectedRole) {
    setRole(selectedRole);
    setAuthMode('register');
    resetAuthFlows();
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
    if (item.listing_type === 'chair_rental') {
      navigate('clinics', 'rental');
      return;
    }
    if (
      user.role === 'student_intern' &&
      (item.listing_type === 'job_associate' ||
        item.listing_type === 'job_visiting_mds' ||
        item.listing_type === 'mentorship')
    ) {
      notify('Unregistered interns/students can only reserve Observership cohorts or assistant openings.', 'error');
      return;
    }
    setBookingNote('');
    setActiveListing(item);
  }

  async function confirmBooking(e) {
    e.preventDefault();
    if (!activeListing || !user) return;
    if (isBatchExpired(activeListing)) {
      notify('This batch date is over and bookings are closed.', 'error');
      setActiveListing(null);
      return;
    }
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

      const rl = checkRateLimit('booking', 5, 60000);
      if (!rl.allowed) {
        notify(`Too many requests. Wait ${rl.retryAfterSec}s.`, 'error');
        return;
      }
      const bkRow = {
        listing_id: activeListing.id,
        candidate_id: user.id,
        status: 'pending',
        note: bookingNote.trim() || null,
        idempotency_key: createIdempotencyKey(),
      };
      let { error } = await supabase.from('bookings_applications').insert([bkRow]);
      if (error && isMissingColumnError(error, 'idempotency_key')) {
        const { idempotency_key, ...legacyBk } = bkRow;
        ({ error } = await supabase.from('bookings_applications').insert([legacyBk]));
      }
      if (error) throw error;
      publicCache.invalidate('public_snapshot');

      const summary = `Hi! I requested "${activeListing.title}" at ${activeListing.clinics?.clinic_name} (${activeListing.clinics?.area}) via ${APP_NAME}. Name: ${user.full_name}, Role: ${ROLE_LABELS[user.role]}, Phone: ${user.phone}.${bookingNote.trim() ? ` Note: ${bookingNote.trim()}` : ''}`;

      setActiveListing(null);
      notify('Request submitted! Seat is reserved once UPI payment is approved.');
      await Promise.all([loadPublicData(true), fetchMyRequests(user.id)]);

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
    if (installPromptEvent) {
      installPromptEvent.prompt();
      await installPromptEvent.userChoice;
      setInstallPromptEvent(null);
      return;
    }
    setShowInstallModal(true);
  }

  const stats = useMemo(
    () => ({
      cohorts: listings.filter((l) => COHORT_TYPES.includes(l.listing_type) && !isBatchExpired(l)).length,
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
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell" data-tab={tab}>
      {toast && <div className={`toast toast-${toast.type}`}>{toast.msg}</div>}

      <header className="topbar no-print">
        <button className="brand-btn" onClick={() => navigate('home')}>
          <img src="/icon-192.png" alt={APP_NAME} className="brand-icon" width="36" height="36" />
          <div className="brand-text">
            <div className="brand-row">
              <span className="brand-name">{APP_SHORT_NAME}</span>
              <span className="pill-city">{APP_CITY_TAG}</span>
            </div>
          </div>
        </button>

        {user && (
          <nav className="desktop-nav">
            <button className={tab === 'home' ? 'active' : ''} onClick={() => navigate('home')}>Home</button>
            <button className={tab === 'cohorts' ? 'active' : ''} onClick={() => navigate('cohorts')}>Cohorts</button>
            <button className={tab === 'jobs' ? 'active' : ''} onClick={() => navigate('jobs')}>Jobs &amp; MDS</button>
            <button className={tab === 'clinics' ? 'active' : ''} onClick={() => navigate('clinics')}>Clinics</button>
            <button className={tab === 'tools' ? 'active' : ''} onClick={() => navigate('tools', 'calc')}>Tools</button>
            <button className={tab === 'learn' ? 'active' : ''} onClick={() => navigate('learn', 'assistant')}>Learn</button>
            <button className={tab === 'market' ? 'active' : ''} onClick={() => navigate('market')}>Market</button>
            {user.role === 'clinic' ? (
              <button className={tab === 'my_clinic' ? 'active' : ''} onClick={() => navigate('my_clinic')}>My Clinic</button>
            ) : (
              <button className={tab === 'requests' ? 'active' : ''} onClick={() => navigate('requests')}>
                Requests{myRequests.length > 0 ? ` (${myRequests.length})` : ''}
              </button>
            )}
          </nav>
        )}

        <div className="topbar-actions">
          {user && (
            <button className="btn-ghost btn-sm cmd-trigger" onClick={() => setShowQuickJump(true)} title="Quick jump (Ctrl+K)">
              <IconSearch size={14} />
              <span className="hide-xs kbd-hint">Ctrl K</span>
            </button>
          )}
          <button
            className="btn-ghost btn-sm icon-only-btn"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            title={theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <IconSun size={15} /> : <IconMoon size={15} />}
          </button>
          <button className="btn-ghost btn-sm" onClick={handleInstallApp} title="Install App">
            <IconDownload size={14} />
            <span className="hide-xs">Install App</span>
          </button>
          {user ? (
            <button
              className="btn-ghost btn-sm"
              onClick={() => {
                saveUser(null);
                setMyClinic(null);
                setMyRequests([]);
                setTab('home');
                notify('Logged out.');
              }}
            >
              <IconLogOut size={14} />
              <span className="hide-xs">{user.full_name.split(' ')[0]}</span>
            </button>
          ) : (
            <>
              <button
                className="btn-ghost btn-sm"
                onClick={() => {
                  setAuthMode('login');
                  resetAuthFlows();
                  setShowAuthModal(true);
                }}
              >
                Login
              </button>
              <button
                className="btn-primary btn-sm"
                onClick={() => {
                  setAuthMode('register');
                  resetAuthFlows();
                  setShowAuthModal(true);
                }}
              >
                Sign Up
              </button>
            </>
          )}
        </div>
      </header>

      <main className="main-content">
        {circuitBanner && (
          <div className="banner banner-warn banner-flex no-print">
            <span>{circuitBanner}</span>
            <button
              className="btn-link"
              onClick={() => {
                dbCircuit.reset();
                setCircuitBanner(null);
                loadPublicData(true);
              }}
            >
              Retry now
            </button>
          </div>
        )}
        {dbError && (
          <div className="banner banner-danger no-print">
            <strong>Database notice:</strong> {dbError}
          </div>
        )}

        <div key={tab} className="page-transition">
          {tab === 'admin' ? (
            <AdminView
              v2Ready={v2Ready}
              monetizationReady={monetizationReady}
              showSamples={showSamples}
              onToggleSamples={toggleSamples}
              onPublicRefresh={() => {
                publicCache.invalidate('public_snapshot');
                return loadPublicData(true);
              }}
              circuitStatus={dbCircuit.getStatus()}
              cacheSize={publicCache.size()}
              onResetCircuit={() => {
                dbCircuit.reset();
                setCircuitBanner(null);
              }}
              onClearCache={() => publicCache.invalidate()}
              notify={notify}
            />
          ) : !user || tab === 'home' ? (
            <HomeView
              user={user}
              stats={stats}
              onNavigate={navigate}
              onStartRoleSignup={openRoleSignup}
              onOpenInstall={handleInstallApp}
              canInstall={true}
            />
          ) : (
            <>
              {tab === 'cohorts' && (
                <CohortsView
                  user={user}
                  listings={listings}
                  seatCounts={seatCounts}
                  loading={loading}
                  showSamples={showSamples}
                  onToggleSamples={toggleSamples}
                  geoQuery={geoQuery}
                  onGeoQuery={setGeoQuery}
                  clinicFilter={clinicFilter}
                  onClearClinicFilter={() => setClinicFilter(null)}
                  onRefresh={() => loadPublicData(true)}
                  onApply={startApplyFlow}
                  onHostCohort={() => (user.role === 'clinic' ? navigate('my_clinic') : openRoleSignup('clinic'))}
                />
              )}

              {tab === 'jobs' && (
                <JobsView
                  user={user}
                  listings={listings}
                  consultants={consultants}
                  loading={loading}
                  showSamples={showSamples}
                  onToggleSamples={toggleSamples}
                  geoQuery={geoQuery}
                  onGeoQuery={setGeoQuery}
                  clinicFilter={clinicFilter}
                  onClearClinicFilter={() => setClinicFilter(null)}
                  onRefresh={() => loadPublicData(true)}
                  onApply={startApplyFlow}
                  onJoinAsMds={() => openRoleSignup('mds')}
                  monetizationReady={monetizationReady}
                  onPostJob={() => (user.role === 'clinic' ? navigate('my_clinic') : openRoleSignup('clinic'))}
                  notify={notify}
                />
              )}

              {tab === 'clinics' && (
                <ClinicsView
                  user={user}
                  initialSubTab={clinicsSubTab}
                  rentalReady={rentalReady}
                  clinics={clinics}
                  listings={listings}
                  loading={loading}
                  showSamples={showSamples}
                  onToggleSamples={toggleSamples}
                  geoQuery={geoQuery}
                  onGeoQuery={setGeoQuery}
                  onRefresh={() => loadPublicData(true)}
                  onJumpToSlots={(clinicObj) => {
                    setClinicFilter({
                      id: clinicObj.id,
                      label: formatClinicDisplayLabel(clinicObj),
                    });
                    setGeoQuery('');
                    navigate('cohorts', 'keep_clinic');
                  }}
                  onAddClinic={() => (user.role === 'clinic' ? navigate('my_clinic') : openRoleSignup('clinic'))}
                  onHostRental={() => (user.role === 'clinic' ? navigate('my_clinic') : openRoleSignup('clinic'))}
                  notify={notify}
                />
              )}

              {tab === 'tools' && (
                <ToolsView
                  user={user}
                  initialSubTab={toolsSubTab}
                  v2Ready={v2Ready}
                  monetizationReady={monetizationReady}
                  onOpenChairRental={() => navigate('clinics', 'rental')}
                  notify={notify}
                />
              )}

              {tab === 'learn' && (
                <LearnView
                  user={user}
                  initialSubTab={learnSubTab}
                  mentorQuestions={mentorQuestions}
                  loading={loading}
                  v2Ready={v2Ready}
                  monetizationReady={monetizationReady}
                  showSamples={showSamples}
                  onToggleSamples={toggleSamples}
                  onRefreshMentor={loadV2Data}
                  notify={notify}
                />
              )}

              {tab === 'market' && (
                <MarketView
                  user={user}
                  items={marketItems}
                  loading={loading}
                  v2Ready={v2Ready}
                  monetizationReady={monetizationReady}
                  showSamples={showSamples}
                  onToggleSamples={toggleSamples}
                  onRefresh={loadV2Data}
                  notify={notify}
                />
              )}

              {tab === 'my_clinic' && user.role === 'clinic' && (
                <MyClinicView
                  user={user}
                  myClinic={myClinic}
                  seatCounts={seatCounts}
                  monetizationReady={monetizationReady}
                  rentalReady={rentalReady}
                  onClinicSaved={(data) => {
                    setMyClinic(data);
                    publicCache.invalidate('public_snapshot');
                    loadPublicData(true);
                  }}
                  onListingCreated={async (destTab) => {
                    publicCache.invalidate('public_snapshot');
                    await loadPublicData(true);
                    if (destTab === 'clinics_rental') navigate('clinics', 'rental');
                    else navigate(destTab);
                  }}
                  notify={notify}
                />
              )}

              {tab === 'requests' && (
                <section className="panel-card">
                  <h2>My Requests &amp; Applications</h2>
                  <p className="muted small" style={{ marginTop: 4 }}>
                    Cohort seats are reserved only after UPI payment approval. You can cancel pending or approved requests below.
                  </p>
                  {myRequests.length === 0 ? (
                    <p className="muted" style={{ marginTop: 12 }}>No cohort seats or jobs requested yet.</p>
                  ) : (
                    <div className="table-wrap" style={{ marginTop: 12 }}>
                      <table>
                        <thead>
                          <tr>
                            <th>Opportunity</th>
                            <th>Clinic</th>
                            <th>Fee</th>
                            <th>Status</th>
                            <th>Note</th>
                            <th></th>
                          </tr>
                        </thead>
                        <tbody>
                          {myRequests.map((r) => (
                            <tr key={r.id}>
                              <td>
                                <strong>{r.listings?.title}</strong>
                                <div className="muted small">{r.listings?.schedule_dates || 'Schedule TBA'}</div>
                              </td>
                              <td>{r.listings?.clinics?.clinic_name} ({r.listings?.clinics?.area})</td>
                              <td>{r.listings?.student_fee > 0 ? formatINR(r.listings.student_fee) : 'Free'}</td>
                              <td><span className={`status-pill status-${r.status}`}>{r.status}</span></td>
                              <td className="muted small">{r.note || '—'}</td>
                              <td>
                                {['pending', 'approved'].includes(r.status) && (
                                  <button className="btn-pending" onClick={() => cancelBookingRequest(r.id)}>
                                    Cancel
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              )}
            </>
          )}
        </div>
      </main>

      <footer className="site-footer no-print">
        <div className="footer-inner">
          <div>
            <strong>{APP_NAME}</strong> · Independent Bengaluru Dental Hub
            <p className="muted small">
              Facilitator platform only. Registered clinicians remain responsible for patient care and consent.
            </p>
          </div>
          <div className="footer-links">
            <button onClick={handleInstallApp}>Install App</button>
            {user && (
              <>
                <button onClick={() => navigate('cohorts')}>Cohorts</button>
                <button onClick={() => navigate('jobs')}>Jobs</button>
                <button onClick={() => navigate('tools', 'calc')}>Cost Calc</button>
                <button onClick={() => navigate('learn', 'assistant')}>Academy</button>
              </>
            )}
            <button className="footer-admin-link" onClick={() => navigate('admin')}>Admin</button>
          </div>
        </div>
      </footer>

      {user && (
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
            className={['clinics', 'learn', 'market', 'my_clinic', 'requests'].includes(tab) ? 'active' : ''}
            onClick={() => setShowMoreDrawer(true)}
          >
            <IconGrid size={19} />
            <span>More</span>
          </button>
        </nav>
      )}

      {showMoreDrawer && user && (
        <div className="modal-backdrop bottom-sheet-backdrop" onClick={() => setShowMoreDrawer(false)}>
          <div className="drawer-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>All Modules</h3>
              <button className="icon-close" onClick={() => setShowMoreDrawer(false)}><IconX size={18} /></button>
            </div>
            <div className="drawer-grid">
              <button onClick={() => navigate('clinics', 'directory')}><IconBuilding size={18} /> Clinics Directory</button>
              <button onClick={() => navigate('clinics', 'rental')}><IconStethoscope size={18} /> Chair Rental</button>
              <button onClick={() => navigate('tools', 'checklist')}><IconClipboardCheck size={18} /> Ops Checklist</button>
              <button onClick={() => navigate('tools', 'pack')}><IconFileText size={18} /> Survival Pack ₹299</button>
              <button onClick={() => navigate('learn', 'assistant')}><IconGraduationCap size={18} /> Assistant Academy</button>
              <button onClick={() => navigate('learn', 'quiz')}><IconBrain size={18} /> Daily Quiz</button>
              <button onClick={() => navigate('learn', 'mentor')}><IconMessageCircle size={18} /> Ask a Mentor</button>
              <button onClick={() => navigate('market')}><IconShoppingBag size={18} /> Equipment Market</button>
              {user.role === 'clinic' ? (
                <button onClick={() => navigate('my_clinic')}><IconAward size={18} /> My Clinic</button>
              ) : (
                <button onClick={() => navigate('requests')}><IconUser size={18} /> My Requests</button>
              )}
              <button onClick={() => { setShowMoreDrawer(false); handleInstallApp(); }}><IconDownload size={18} /> Install App</button>
            </div>
          </div>
        </div>
      )}

      {showAuthModal && (
        <div className="modal-backdrop" onClick={() => setShowAuthModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2>
                {authMode === 'login'
                  ? 'Login'
                  : authMode === 'forgot'
                    ? 'Reset Password'
                    : authMode === 'email_otp'
                      ? 'Email OTP'
                      : `Join ${APP_NAME}`}
              </h2>
              <button className="icon-close" onClick={() => setShowAuthModal(false)}><IconX size={18} /></button>
            </div>

            <div className="subtabs" style={{ marginBottom: 12 }}>
              <button className={authMode === 'register' ? 'active' : ''} onClick={() => { setAuthMode('register'); resetAuthFlows(); }}>Sign Up</button>
              <button className={authMode === 'login' || authMode === 'forgot' ? 'active' : ''} onClick={() => { setAuthMode('login'); resetAuthFlows(); }}>Login</button>
              <button className={authMode === 'email_otp' ? 'active' : ''} onClick={() => { setAuthMode('email_otp'); resetAuthFlows(); }}>Email OTP</button>
            </div>

            {authMode === 'login' && !legacyUserNeedingPw && !legacyUserNeedingEmail && (
              <form onSubmit={handleLogin} className="form-stack">
                <input type="tel" placeholder="10-digit WhatsApp Mobile Number" value={phone} onChange={(e) => setPhone(e.target.value)} required />
                <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                <button type="submit" className="btn-primary btn-block">Login</button>
                <div className="auth-link-row">
                  <button type="button" className="btn-link" onClick={openForgotMode}>
                    Forgot password?
                  </button>
                </div>
              </form>
            )}

            {authMode === 'login' && legacyUserNeedingEmail && (
              <form onSubmit={handleSaveLegacyEmail} className="form-stack">
                <p className="muted small">
                  Hi <strong>{legacyUserNeedingEmail.full_name}</strong> — add a recovery email so you can reset your password via Email OTP if you ever forget it.
                </p>
                <input type="email" placeholder="Recovery Email Address" value={linkEmailInput} onChange={(e) => setLinkEmailInput(e.target.value)} required />
                <button type="submit" className="btn-primary btn-block">Save Recovery Email</button>
                <div className="auth-link-row">
                  <button type="button" className="btn-link" onClick={() => finishAuthRedirect(legacyUserNeedingEmail)}>
                    Skip for now
                  </button>
                </div>
              </form>
            )}

            {authMode === 'forgot' && (
              <div className="form-stack">
                {forgotStep === 'email' && (
                  <form onSubmit={handleForgotSendOtp} className="form-stack">
                    <p className="muted small">Enter the recovery email linked to your account. We will send a 6–8 digit OTP.</p>
                    <input type="email" placeholder="Registered Recovery Email" value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)} required />
                    <button type="submit" className="btn-primary btn-block" disabled={forgotBusy}>
                      {forgotBusy ? 'Sending OTP...' : 'Send Recovery OTP'}
                    </button>
                  </form>
                )}

                {forgotStep === 'otp' && (
                  <form onSubmit={handleForgotVerifyOtp} className="form-stack">
                    <p className="muted small">Enter the 6–8 digit code sent to <strong>{forgotEmail}</strong>.</p>
                    <input
                      type="text"
                      inputMode="numeric"
                      minLength={6}
                      maxLength={8}
                      placeholder="6–8 digit OTP code"
                      value={forgotOtp}
                      onChange={(e) => setForgotOtp(e.target.value)}
                      required
                    />
                    <button type="submit" className="btn-primary btn-block" disabled={forgotBusy}>
                      {forgotBusy ? 'Verifying...' : 'Verify OTP'}
                    </button>
                    <div className="auth-link-row" style={{ justifyContent: 'space-between' }}>
                      <button type="button" className="btn-link" onClick={() => { setForgotStep('email'); setForgotOtp(''); }}>
                        Change email
                      </button>
                      <button type="button" className="btn-link" disabled={forgotBusy} onClick={handleForgotSendOtp}>
                        Resend OTP
                      </button>
                    </div>
                  </form>
                )}

                {forgotStep === 'new_password' && (
                  <form onSubmit={handleForgotSavePassword} className="form-stack">
                    <p className="muted small">
                      Email verified for <strong>{forgotProfile?.full_name}</strong>. Set your new password below.
                    </p>
                    <input type="password" minLength={6} placeholder="New Password (min 6 chars)" value={forgotNewPw} onChange={(e) => setForgotNewPw(e.target.value)} required />
                    <button type="submit" className="btn-primary btn-block" disabled={forgotBusy}>
                      {forgotBusy ? 'Saving...' : 'Save New Password & Login'}
                    </button>
                  </form>
                )}

                <div className="auth-link-row">
                  <button type="button" className="btn-link" onClick={() => setAuthMode('login')}>
                    Back to Login
                  </button>
                </div>
              </div>
            )}

            {authMode === 'login' && legacyUserNeedingPw && (
              <form onSubmit={handleSetLegacyPassword} className="form-stack">
                <p className="muted small">
                  Hi <strong>{legacyUserNeedingPw.full_name}</strong> — create a password (min 6 chars) to protect your mobile login going forward.
                </p>
                <input type="password" minLength={6} placeholder="New Password (min 6 chars)" value={newLegacyPw} onChange={(e) => setNewLegacyPw(e.target.value)} required />
                <button type="submit" className="btn-primary btn-block">Save Password &amp; Login</button>
              </form>
            )}

            {authMode === 'email_otp' && (
              <form onSubmit={otpSent ? handleVerifyEmailOtp : handleSendEmailOtp} className="form-stack">
                <p className="muted small">Optional email verification. Accepts 6–8 digit OTP codes.</p>
                <input type="email" placeholder="Email Address" value={otpEmail} onChange={(e) => setOtpEmail(e.target.value)} required disabled={otpSent} />
                {otpSent && (
                  <input
                    type="text"
                    inputMode="numeric"
                    minLength={6}
                    maxLength={8}
                    placeholder="6–8 digit OTP code"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    required
                  />
                )}
                <button type="submit" className="btn-primary btn-block" disabled={otpBusy}>
                  {otpBusy ? 'Please wait...' : otpSent ? 'Verify OTP' : 'Send OTP'}
                </button>
                {otpSent && (
                  <button type="button" className="btn-link" onClick={() => { setOtpSent(false); setOtpCode(''); }}>
                    Change email
                  </button>
                )}
              </form>
            )}

            {authMode === 'register' && regStep === 'otp' && (
              <form onSubmit={handleVerifyRegisterOtp} className="form-stack">
                <p className="muted small">
                  Enter the 6–8 digit code sent to <strong>{pendingProfilePayload?.email}</strong> to verify your email and create your profile.
                </p>
                <input
                  type="text"
                  inputMode="numeric"
                  minLength={6}
                  maxLength={8}
                  placeholder="6–8 digit OTP code"
                  value={regOtp}
                  onChange={(e) => setRegOtp(e.target.value)}
                  required
                />
                <button type="submit" className="btn-primary btn-block" disabled={regBusy}>
                  {regBusy ? 'Verifying...' : 'Verify OTP & Create Profile'}
                </button>
                <button type="button" className="btn-link" onClick={() => { setRegStep('form'); setRegOtp(''); }}>
                  Back to form
                </button>
              </form>
            )}

            {authMode === 'register' && regStep === 'form' && (
              <form onSubmit={handleRegister} className="form-stack">
                <input placeholder="Full Name (e.g. Dr. Aditi Rao)" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
                <input type="tel" placeholder="10-digit WhatsApp Mobile Number" value={phone} onChange={(e) => setPhone(e.target.value)} required />
                <input type="email" placeholder="Recovery Email Address (for Forgot Password)" value={email} onChange={(e) => setEmail(e.target.value)} required />
                <input type="password" minLength={6} placeholder="Create Password (min 6 chars)" value={password} onChange={(e) => setPassword(e.target.value)} required />
                <select value={role} onChange={(e) => setRole(e.target.value)}>
                  <option value="student_intern">Final-Year / Intern (Observership Cohorts Only)</option>
                  <option value="bds">Registered BDS Graduate</option>
                  <option value="mds">Registered MDS Specialist / Visiting Consultant</option>
                  <option value="clinic">Clinic Owner (Host / Hire)</option>
                  <option value="assistant">Dental Assistant (Training &amp; Jobs)</option>
                </select>
                <div className="form-grid-2">
                  <AreaAutocomplete
                    value={area}
                    pincode={pincode}
                    onChange={setArea}
                    onPickPincode={(pin) => { if (!pincode.trim()) setPincode(pin); }}
                    placeholder="Area (e.g. HSR Layout)"
                    required
                  />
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
                    <p className="muted small">MDS mobile numbers are verified before clinics can message directly.</p>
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
                <button type="submit" className="btn-primary btn-block" disabled={regBusy}>
                  {regBusy ? 'Sending OTP...' : 'Send Email OTP & Continue'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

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
                Pilot fee: <strong>{formatINR(activeListing.student_fee)}</strong> — pay via UPI on WhatsApp after confirmation. Seat is reserved only after approval.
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
                {submittingBooking ? 'Submitting...' : activeListing.student_fee > 0 ? 'Submit Seat Request' : 'Submit Application'}
              </button>
            </form>
          </div>
        </div>
      )}

      {showQuickJump && (
        <QuickJumpModal user={user} onClose={() => setShowQuickJump(false)} onNavigate={navigate} />
      )}

      {showInstallModal && (
        <div className="modal-backdrop" onClick={() => setShowInstallModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2>Install {APP_SHORT_NAME} App</h2>
              <button className="icon-close" onClick={() => setShowInstallModal(false)}><IconX size={18} /></button>
            </div>
            <div className="form-stack">
              <p className="desc"><strong>Android (Chrome):</strong> Tap menu (⋮) → <strong>Install app</strong>.</p>
              <p className="desc"><strong>iPhone (Safari):</strong> Tap <strong>Share</strong> → <strong>Add to Home Screen</strong>.</p>
              <p className="desc"><strong>Laptop (Chrome / Edge):</strong> Click the install icon in the address bar.</p>
              <button className="btn-primary btn-block" onClick={() => setShowInstallModal(false)}>Got it</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}