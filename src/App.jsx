import { useEffect, useMemo, useState } from 'react';
import { supabase, isSupabaseConfigured } from './supabaseClient';
import {
  APP_NAME,
  APP_CITY_TAG,
  APP_SUBTITLE,
  ADMIN_PIN,
  ORGANIZER_WHATSAPP,
  EQUIPMENT_OPTIONS,
  COHORT_TYPES,
  JOB_TYPES,
  PACKAGE_PRESETS,
  ROLE_LABELS,
  hasValidOrganizerWhatsApp,
  buildWhatsAppUrl,
  normalizePhone,
} from './config';

const STORAGE_KEY = 'dental_guru_guide_session_v1';

function formatINR(val) {
  return `₹${Number(val || 0).toLocaleString('en-IN')}`;
}

function csvCell(v) {
  const s = String(v ?? '').replace(/"/g, '""');
  return `"${s}"`;
}

function downloadCsv(filename, headers, rows) {
  const lines = [headers.map(csvCell).join(',')];
  rows.forEach((r) => lines.push(r.map(csvCell).join(',')));
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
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

  // Main 3 tabs + clinic/requests/admin views
  const [tab, setTab] = useState('cohorts'); // 'cohorts' | 'jobs' | 'clinics' | 'my_clinic' | 'requests' | 'admin'
  const [toast, setToast] = useState(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState('register'); // 'login' | 'register'
  const [pendingActionListing, setPendingActionListing] = useState(null);

  // PWA install prompt
  const [installPromptEvent, setInstallPromptEvent] = useState(null);

  // Data state
  const [listings, setListings] = useState([]);
  const [clinics, setClinics] = useState([]);
  const [seatCounts, setSeatCounts] = useState({});
  const [loading, setLoading] = useState(false);
  const [dbError, setDbError] = useState('');

  // Shared filters
  const [geoQuery, setGeoQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState('');
  const [cohortFormatFilter, setCohortFormatFilter] = useState('all'); // 'all' | 'cohort_2day' | 'cohort_7day' | 'mentorship'
  const [jobRoleFilter, setJobRoleFilter] = useState('all'); // 'all' | 'job_associate' | 'job_visiting_mds'
  const [clinicFilterMode, setClinicFilterMode] = useState('all'); // 'all' | 'observers' | 'verified'

  // Auth form fields
  const [phone, setPhone] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState('student_intern');
  const [area, setArea] = useState('');
  const [pincode, setPincode] = useState('');
  const [regNumber, setRegNumber] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [agreedDisclaimer, setAgreedDisclaimer] = useState(false);

  // Booking modal state
  const [activeListing, setActiveListing] = useState(null);
  const [bookingNote, setBookingNote] = useState('');
  const [submittingBooking, setSubmittingBooking] = useState(false);

  // Clinic portal state
  const [myClinic, setMyClinic] = useState(null);
  const [clinicName, setClinicName] = useState('');
  const [clinicAddress, setClinicAddress] = useState('');
  const [clinicMapsUrl, setClinicMapsUrl] = useState('');
  const [clinicPhone, setClinicPhone] = useState('');
  const [numChairs, setNumChairs] = useState(2);
  const [clinicEquipment, setClinicEquipment] = useState(['Rotary Endo', 'Zirconia / E-max']);
  const [acceptsObservers, setAcceptsObservers] = useState(true);
  const [acceptsMentees, setAcceptsMentees] = useState(false);

  const [newType, setNewType] = useState('cohort_2day');
  const [newSchedule, setNewSchedule] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newSalary, setNewSalary] = useState('');
  const [newMaxSeats, setNewMaxSeats] = useState(4);
  const [newCaseTags, setNewCaseTags] = useState(['Rotary Endo', 'Zirconia / E-max']);

  // Candidate "My Requests"
  const [myRequests, setMyRequests] = useState([]);

  // Admin state
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [adminSubTab, setAdminSubTab] = useState('bookings'); // 'bookings' | 'profiles' | 'clinics' | 'listings'
  const [allProfiles, setAllProfiles] = useState([]);
  const [allClinicsAdmin, setAllClinicsAdmin] = useState([]);
  const [allListingsAdmin, setAllListingsAdmin] = useState([]);
  const [allBookings, setAllBookings] = useState([]);

  function notify(msg, type = 'success') {
    setToast({ msg, type });
    window.clearTimeout(window.__dentalGuruToast);
    window.__dentalGuruToast = window.setTimeout(() => setToast(null), 4000);
  }

  function saveUser(profile) {
    setUser(profile);
    if (profile) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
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
          .select(
            'id, clinic_name, address, area, pincode, google_maps_url, num_chairs, equipment_tags, is_verified, accepts_observers, accepts_mentees, created_at'
          )
          .order('is_verified', { ascending: false })
          .order('created_at', { ascending: false }),
        supabase.rpc('get_listing_seat_counts'),
      ]);

      if (listRes.error) throw listRes.error;
      if (clinicRes.error) throw clinicRes.error;

      setListings(listRes.data || []);
      setClinics(clinicRes.data || []);

      if (!countRes.error && Array.isArray(countRes.data)) {
        const map = {};
        countRes.data.forEach((row) => {
          map[row.listing_id] = Number(row.taken_count || 0);
        });
        setSeatCounts(map);
      } else {
        // Fallback if RPC wasn't created yet
        const fallback = await supabase
          .from('bookings_applications')
          .select('listing_id, status')
          .in('status', ['pending', 'approved', 'paid', 'completed']);
        if (!fallback.error && fallback.data) {
          const map = {};
          fallback.data.forEach((row) => {
            map[row.listing_id] = (map[row.listing_id] || 0) + 1;
          });
          setSeatCounts(map);
        }
      }
    } catch (err) {
      setDbError(err?.message || 'Could not reach Supabase database. Check SQL setup and .env.local.');
    } finally {
      setLoading(false);
    }
  }

  async function fetchMyClinic(ownerId) {
    const { data } = await supabase
      .from('clinics')
      .select('*')
      .eq('owner_id', ownerId)
      .maybeSingle();
    if (data) {
      setMyClinic(data);
    }
  }

  async function fetchMyRequests(candidateId) {
    const { data, error } = await supabase
      .from('bookings_applications')
      .select('id, status, note, created_at, listings(id, title, listing_type, student_fee, schedule_dates, clinics(clinic_name, area, pincode))')
      .eq('candidate_id', candidateId)
      .order('created_at', { ascending: false });
    if (!error && data) setMyRequests(data);
  }

  async function fetchAdminData() {
    const [pRes, cRes, lRes, bRes] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('clinics').select('*, profiles(full_name, phone, reg_number)').order('created_at', { ascending: false }),
      supabase.from('listings').select('*, clinics(clinic_name, area, pincode)').order('created_at', { ascending: false }),
      supabase
        .from('bookings_applications')
        .select('*, listings(title, listing_type, student_fee, clinic_payout, clinics(clinic_name, area)), profiles(full_name, phone, role, reg_number, area)')
        .order('created_at', { ascending: false }),
    ]);
    if (pRes.data) setAllProfiles(pRes.data);
    if (cRes.data) setAllClinicsAdmin(cRes.data);
    if (lRes.data) setAllListingsAdmin(lRes.data);
    if (bRes.data) setAllBookings(bRes.data);
  }

  function isLivePatientBlockedForUser(item) {
    if (user?.role !== 'student_intern') return false;
    return JOB_TYPES.includes(item.listing_type) || item.listing_type === 'mentorship';
  }

  function toggleTagInList(tag, list, setter) {
    if (list.includes(tag)) setter(list.filter((t) => t !== tag));
    else setter([...list, tag]);
  }

  async function handleLogin(e) {
    e.preventDefault();
    const cleaned = normalizePhone(phone);
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('phone', cleaned)
      .maybeSingle();

    if (error || !data) {
      notify('WhatsApp number not found. Switch to Register to join.', 'error');
      return;
    }
    saveUser(data);
    setShowAuthModal(false);
    notify(`Welcome back, ${data.full_name}`);
    if (pendingActionListing) {
      setActiveListing(pendingActionListing);
      setPendingActionListing(null);
    } else if (data.role === 'clinic') {
      setTab('my_clinic');
    }
  }

  async function handleRegister(e) {
    e.preventDefault();
    if (!agreedDisclaimer) {
      notify('Please accept the pilot disclaimer & scope terms.', 'error');
      return;
    }
    if (role !== 'student_intern' && !regNumber.trim()) {
      notify('State Dental Council Registration Number is required.', 'error');
      return;
    }
    const cleanedPhone = normalizePhone(phone);
    const { data, error } = await supabase
      .from('profiles')
      .insert([
        {
          full_name: fullName.trim(),
          phone: cleanedPhone,
          role,
          area: area.trim(),
          pincode: pincode.trim(),
          reg_number: role === 'student_intern' ? 'INTERN-UNREGISTERED' : regNumber.trim(),
          specialty: role === 'mds' ? specialty.trim() : null,
        },
      ])
      .select()
      .single();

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
    if (pendingActionListing) {
      setActiveListing(pendingActionListing);
      setPendingActionListing(null);
    } else if (data.role === 'clinic') {
      setTab('my_clinic');
    }
  }

  async function handleCreateClinic(e) {
    e.preventDefault();
    const { data, error } = await supabase
      .from('clinics')
      .insert([
        {
          owner_id: user.id,
          clinic_name: clinicName.trim(),
          address: clinicAddress.trim(),
          area: user.area,
          pincode: user.pincode,
          phone: normalizePhone(clinicPhone || user.phone),
          google_maps_url: clinicMapsUrl.trim() || null,
          num_chairs: Number(numChairs) || 1,
          equipment_tags: clinicEquipment,
          accepts_observers: acceptsObservers,
          accepts_mentees: acceptsMentees,
          is_verified: false,
        },
      ])
      .select()
      .single();

    if (error) {
      notify(`Could not save clinic: ${error.message}`, 'error');
    } else {
      setMyClinic(data);
      notify('Clinic profile submitted for verification!');
      loadPublicData();
    }
  }

  async function handlePublishListing(e) {
    e.preventDefault();
    const preset = PACKAGE_PRESETS[newType];
    const { error } = await supabase.from('listings').insert([
      {
        clinic_id: myClinic.id,
        listing_type: newType,
        title: preset.label,
        description: newDesc.trim() || `${preset.label} hosted at ${myClinic.clinic_name}.`,
        eligible_roles: preset.roles,
        student_fee: preset.fee,
        clinic_payout: preset.payout,
        duration_days: preset.days,
        max_seats: preset.isJob ? 1 : Number(newMaxSeats) || 4,
        schedule_dates: newSchedule.trim() || null,
        case_tags: newCaseTags,
        salary_info: preset.isJob ? newSalary.trim() || 'Discuss directly' : null,
        status: 'open',
      },
    ]);

    if (error) {
      notify(`Error publishing: ${error.message}`, 'error');
    } else {
      setNewDesc('');
      setNewSchedule('');
      setNewSalary('');
      notify('Listing is now live!');
      await loadPublicData();
      setTab(preset.isJob ? 'jobs' : 'cohorts');
    }
  }

  function startApplyFlow(item) {
    if (!user) {
      setPendingActionListing(item);
      setAuthMode('register');
      setShowAuthModal(true);
      return;
    }
    if (isLivePatientBlockedForUser(item)) {
      notify('Unregistered interns/students can only reserve Observership cohorts.', 'error');
      return;
    }
    if (user.role === 'mds' && item.listing_type === 'job_associate') {
      // Allow MDS to apply if they want, just no block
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
        .select('id, status')
        .eq('listing_id', activeListing.id)
        .eq('candidate_id', user.id)
        .neq('status', 'cancelled')
        .maybeSingle();

      if (existing) {
        notify('You have already requested this slot. Check "My Requests".', 'error');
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
      notify('Request saved! Send the WhatsApp message to confirm your slot quickly.');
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

  // Admin actions
  async function toggleVerifyProfile(id, current) {
    await supabase.from('profiles').update({ is_verified: !current }).eq('id', id);
    fetchAdminData();
  }

  async function toggleVerifyClinic(id, current) {
    await supabase.from('clinics').update({ is_verified: !current }).eq('id', id);
    fetchAdminData();
    loadPublicData();
  }

  async function updateBookingStatus(id, status) {
    await supabase.from('bookings_applications').update({ status }).eq('id', id);
    fetchAdminData();
    loadPublicData();
  }

  async function updateListingStatus(id, status) {
    await supabase.from('listings').update({ status }).eq('id', id);
    fetchAdminData();
    loadPublicData();
  }

  async function deleteListing(id) {
    if (!window.confirm('Delete this listing permanently?')) return;
    await supabase.from('listings').delete().eq('id', id);
    fetchAdminData();
    loadPublicData();
  }

  const cohortListings = useMemo(() => {
    const q = geoQuery.trim().toLowerCase();
    return listings.filter((item) => {
      if (!COHORT_TYPES.includes(item.listing_type)) return false;
      if (user?.role === 'student_intern' && item.listing_type === 'mentorship') return false;
      if (cohortFormatFilter !== 'all' && item.listing_type !== cohortFormatFilter) return false;
      if (selectedTag && !(item.case_tags || []).includes(selectedTag) && !(item.clinics?.equipment_tags || []).includes(selectedTag)) {
        return false;
      }
      if (q) {
        const hit =
          item.clinics?.area?.toLowerCase().includes(q) ||
          item.clinics?.pincode?.includes(q) ||
          item.clinics?.clinic_name?.toLowerCase().includes(q) ||
          item.title?.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [listings, geoQuery, selectedTag, cohortFormatFilter, user]);

  const jobListings = useMemo(() => {
    const q = geoQuery.trim().toLowerCase();
    return listings.filter((item) => {
      if (!JOB_TYPES.includes(item.listing_type)) return false;
      if (jobRoleFilter !== 'all' && item.listing_type !== jobRoleFilter) return false;
      if (q) {
        const hit =
          item.clinics?.area?.toLowerCase().includes(q) ||
          item.clinics?.pincode?.includes(q) ||
          item.clinics?.clinic_name?.toLowerCase().includes(q) ||
          item.title?.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [listings, geoQuery, jobRoleFilter]);

  const filteredClinics = useMemo(() => {
    const q = geoQuery.trim().toLowerCase();
    return clinics.filter((c) => {
      if (clinicFilterMode === 'observers' && !c.accepts_observers) return false;
      if (clinicFilterMode === 'verified' && !c.is_verified) return false;
      if (selectedTag && !(c.equipment_tags || []).includes(selectedTag)) return false;
      if (q) {
        const hit =
          c.area?.toLowerCase().includes(q) ||
          c.pincode?.includes(q) ||
          c.clinic_name?.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [clinics, geoQuery, selectedTag, clinicFilterMode]);

  if (!isSupabaseConfigured) {
    return (
      <div className="setup-screen">
        <div className="card setup-card">
          <h1>{APP_NAME} Setup Needed</h1>
          <p>
            Paste your brand-new Supabase Project URL and Publishable Key into <code>.env.local</code> (or Vercel Environment Variables) and restart the server.
          </p>
          <pre className="code-box">{`VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...`}</pre>
          <p className="muted">
            Find both inside your new Supabase project → <strong>Connect</strong> (or <strong>Settings → API Keys</strong>).
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      {toast && <div className={`toast toast-${toast.type}`}>{toast.msg}</div>}

      {/* Top Header */}
      <header className="topbar">
        <div className="brand-wrap">
          <img src="/icon.svg" alt={APP_NAME} className="brand-icon" />
          <div>
            <div className="brand-row">
              <h1>{APP_NAME}</h1>
              <span className="pill-mint">{APP_CITY_TAG}</span>
            </div>
            <p className="brand-sub">{APP_SUBTITLE}</p>
          </div>
        </div>

        <div className="topbar-actions">
          {installPromptEvent && (
            <button className="btn-ghost btn-sm" onClick={handleInstallApp}>
              Install App
            </button>
          )}
          <nav className="desktop-nav">
            <button className={tab === 'cohorts' ? 'active' : ''} onClick={() => setTab('cohorts')}>
              Cohorts
            </button>
            <button className={tab === 'jobs' ? 'active' : ''} onClick={() => setTab('jobs')}>
              Local Jobs
            </button>
            <button className={tab === 'clinics' ? 'active' : ''} onClick={() => setTab('clinics')}>
              Clinics
            </button>
            {user?.role === 'clinic' && (
              <button className={tab === 'my_clinic' ? 'active' : ''} onClick={() => setTab('my_clinic')}>
                My Clinic
              </button>
            )}
            {user && user.role !== 'clinic' && (
              <button className={tab === 'requests' ? 'active' : ''} onClick={() => setTab('requests')}>
                Requests ({myRequests.length})
              </button>
            )}
            <button className={tab === 'admin' ? 'active' : ''} onClick={() => setTab('admin')}>
              Admin
            </button>
          </nav>

          {user ? (
            <button
              className="btn-ghost btn-sm"
              onClick={() => {
                saveUser(null);
                setMyClinic(null);
                setMyRequests([]);
                setTab('cohorts');
                notify('Logged out.');
              }}
            >
              {user.full_name.split(' ')[0]} · Exit
            </button>
          ) : (
            <button
              className="btn-primary btn-sm"
              onClick={() => {
                setAuthMode('register');
                setShowAuthModal(true);
              }}
            >
              Sign In
            </button>
          )}
        </div>
      </header>

      <main className="main-content">
        {dbError && (
          <div className="banner banner-danger">
            <strong>Database notice:</strong> {dbError} — Make sure you ran <code>supabase_schema.sql</code> in Supabase SQL Editor.
          </div>
        )}

        {/* Quick Search Bar on the 3 main tabs */}
        {(tab === 'cohorts' || tab === 'jobs' || tab === 'clinics') && (
          <section className="hero-search">
            <div className="search-row">
              <input
                type="search"
                className="search-input"
                placeholder="Search area, pin code (e.g. HSR, 560102), or clinic..."
                value={geoQuery}
                onChange={(e) => setGeoQuery(e.target.value)}
              />
              <button className="btn-ghost" onClick={loadPublicData} disabled={loading}>
                {loading ? '...' : 'Refresh'}
              </button>
            </div>

            {(tab === 'cohorts' || tab === 'clinics') && (
              <div className="chip-scroll">
                <button
                  className={`chip ${selectedTag === '' ? 'chip-active' : ''}`}
                  onClick={() => setSelectedTag('')}
                >
                  All Cases
                </button>
                {EQUIPMENT_OPTIONS.map((tag) => (
                  <button
                    key={tag}
                    className={`chip ${selectedTag === tag ? 'chip-active' : ''}`}
                    onClick={() => setSelectedTag(selectedTag === tag ? '' : tag)}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 1: COHORTS (Your Differentiator) */}
        {tab === 'cohorts' && (
          <section>
            <div className="section-head">
              <div>
                <h2>Small-Batch Clinical Immersion Cohorts</h2>
                <p className="muted">
                  Shadow real private-practice cases in groups of 3–4 observers with a structured logbook & co-signed certificate.
                </p>
              </div>
              <select
                className="compact-select"
                value={cohortFormatFilter}
                onChange={(e) => setCohortFormatFilter(e.target.value)}
              >
                <option value="all">All Formats</option>
                <option value="cohort_2day">2-Day Intensive (₹1,499)</option>
                <option value="cohort_7day">7-Day Immersion (₹2,499)</option>
                {user?.role !== 'student_intern' && (
                  <option value="mentorship">15-Day Mentorship (₹4,999)</option>
                )}
              </select>
            </div>

            {user?.role === 'student_intern' && (
              <div className="banner banner-warn">
                <strong>Intern / Student Scope:</strong> Unregistered observers are limited strictly to chairside observation, case discussions, and model work. Live-patient jobs & mentorships unlock once your State Dental Council registration is active.
              </div>
            )}

            <div className="card-grid">
              {cohortListings.length === 0 ? (
                <div className="empty-card">
                  <h3>No open cohorts match right now</h3>
                  <p className="muted">
                    {geoQuery || selectedTag
                      ? 'Try clearing your area or procedure filter.'
                      : 'Clinic owners can publish the first pilot batch from the My Clinic tab.'}
                  </p>
                  <button
                    className="btn-primary"
                    onClick={() => {
                      if (user?.role === 'clinic') setTab('my_clinic');
                      else {
                        setRole('clinic');
                        setAuthMode('register');
                        setShowAuthModal(true);
                      }
                    }}
                  >
                    Host a Cohort Batch
                  </button>
                </div>
              ) : (
                cohortListings.map((item) => {
                  const maxSeats = item.max_seats || 4;
                  const taken = seatCounts[item.id] || 0;
                  const left = Math.max(0, maxSeats - taken);
                  const pct = Math.min(100, Math.round((taken / maxSeats) * 100));
                  const tags =
                    item.case_tags && item.case_tags.length > 0
                      ? item.case_tags
                      : item.clinics?.equipment_tags || [];
                  return (
                    <article key={item.id} className="card listing-card">
                      <div className="listing-top">
                        <span className="badge badge-teal">
                          {PACKAGE_PRESETS[item.listing_type]?.shortLabel || item.listing_type.replace('_', ' ')}
                        </span>
                        <span className="price">{formatINR(item.student_fee)}</span>
                      </div>

                      <h3>{item.title}</h3>
                      <p className="clinic-line">
                        <strong>{item.clinics?.clinic_name}</strong>
                        {item.clinics?.is_verified && <span className="verified-dot" title="Verified clinic">✓</span>}
                        {' · '}
                        {item.clinics?.area} ({item.clinics?.pincode})
                      </p>

                      {item.schedule_dates && (
                        <p className="schedule-line">📅 {item.schedule_dates}</p>
                      )}

                      <p className="desc">{item.description}</p>

                      {tags.length > 0 && (
                        <div className="tag-row">
                          {tags.slice(0, 4).map((t) => (
                            <span key={t} className="mini-tag">{t}</span>
                          ))}
                        </div>
                      )}

                      <div className="seat-meter">
                        <div className="seat-labels">
                          <span>{left > 0 ? `${left} of ${maxSeats} seats left` : 'Batch full'}</span>
                          <span>Max {maxSeats} observers</span>
                        </div>
                        <div className="seat-track">
                          <div className={`seat-fill ${left === 0 ? 'full' : ''}`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>

                      <button
                        className="btn-primary btn-block"
                        disabled={left === 0}
                        onClick={() => startApplyFlow(item)}
                      >
                        {left === 0 ? 'Waitlist Full' : `Reserve Seat · ${formatINR(item.student_fee)}`}
                      </button>
                    </article>
                  );
                })
              )}
            </div>
          </section>
        )}

        {/* TAB 2: LOCAL JOBS */}
        {tab === 'jobs' && (
          <section>
            <div className="section-head">
              <div>
                <h2>Geo-Matched Dental Jobs</h2>
                <p className="muted">Free applications for registered BDS associates & visiting MDS specialists.</p>
              </div>
              <select
                className="compact-select"
                value={jobRoleFilter}
                onChange={(e) => setJobRoleFilter(e.target.value)}
              >
                <option value="all">All Roles</option>
                <option value="job_associate">BDS Associate</option>
                <option value="job_visiting_mds">Visiting MDS</option>
              </select>
            </div>

            {user?.role === 'student_intern' && (
              <div className="banner banner-warn">
                <strong>Viewing locked jobs:</strong> Associate & Visiting Specialist jobs require an active State Dental Council registration. Switch to <strong>Cohorts</strong> for observership batches.
              </div>
            )}

            <div className="card-grid">
              {jobListings.length === 0 ? (
                <div className="empty-card">
                  <h3>No open job listings yet</h3>
                  <p className="muted">Verified clinics can post BDS Associate and Visiting MDS roles for free.</p>
                </div>
              ) : (
                jobListings.map((item) => {
                  const locked = isLivePatientBlockedForUser(item);
                  return (
                    <article key={item.id} className="card listing-card">
                      <div className="listing-top">
                        <span className="badge badge-blue">
                          {item.listing_type === 'job_visiting_mds' ? 'Visiting MDS' : 'BDS Associate'}
                        </span>
                        <span className="price-free">{item.salary_info || 'Open Role'}</span>
                      </div>

                      <h3>{item.title}</h3>
                      <p className="clinic-line">
                        <strong>{item.clinics?.clinic_name}</strong>
                        {item.clinics?.is_verified && <span className="verified-dot">✓</span>}
                        {' · '}
                        {item.clinics?.area} ({item.clinics?.pincode})
                      </p>
                      {item.schedule_dates && <p className="schedule-line">🕒 {item.schedule_dates}</p>}
                      <p className="desc">{item.description}</p>

                      <button
                        className="btn-primary btn-block"
                        disabled={locked}
                        onClick={() => startApplyFlow(item)}
                      >
                        {locked ? 'Registration Required' : 'Apply (Free)'}
                      </button>
                    </article>
                  );
                })
              )}
            </div>
          </section>
        )}

        {/* TAB 3: OPT-IN CLINIC DIRECTORY */}
        {tab === 'clinics' && (
          <section>
            <div className="section-head">
              <div>
                <h2>Verified Opt-In Clinic Directory</h2>
                <p className="muted">100% opt-in practices with real equipment tags — no scraped phonebooks.</p>
              </div>
              <select
                className="compact-select"
                value={clinicFilterMode}
                onChange={(e) => setClinicFilterMode(e.target.value)}
              >
                <option value="all">All Clinics</option>
                <option value="observers">Hosts Observers</option>
                <option value="verified">Verified Only</option>
              </select>
            </div>

            <div className="card-grid">
              {filteredClinics.length === 0 ? (
                <div className="empty-card">
                  <h3>No clinics listed yet</h3>
                  <p className="muted">Onboard Clinic #1 by registering as a Clinic Owner.</p>
                </div>
              ) : (
                filteredClinics.map((c) => {
                  const clinicOpenCount = listings.filter((l) => l.clinic_id === c.id).length;
                  return (
                    <article key={c.id} className="card listing-card">
                      <div className="listing-top">
                        <span className={`badge ${c.is_verified ? 'badge-teal' : 'badge-neutral'}`}>
                          {c.is_verified ? '✓ Verified Opt-In' : 'Pending Review'}
                        </span>
                        <span className="muted small">{c.num_chairs || 1} Chairs</span>
                      </div>
                      <h3>{c.clinic_name}</h3>
                      <p className="clinic-line">
                        {c.area} ({c.pincode})
                      </p>
                      <p className="desc">{c.address}</p>
                      {(c.equipment_tags || []).length > 0 && (
                        <div className="tag-row">
                          {c.equipment_tags.map((t) => (
                            <span key={t} className="mini-tag">{t}</span>
                          ))}
                        </div>
                      )}
                      <div className="card-footer-row">
                        <button
                          className="btn-primary btn-sm"
                          onClick={() => {
                            setGeoQuery(c.clinic_name);
                            setTab('cohorts');
                          }}
                        >
                          {clinicOpenCount} Open Slot{clinicOpenCount === 1 ? '' : 's'}
                        </button>
                        {c.google_maps_url && (
                          <a
                            className="btn-ghost btn-sm"
                            href={c.google_maps_url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Maps ↗
                          </a>
                        )}
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </section>
        )}

        {/* MY CLINIC PORTAL (For Clinic Owners) */}
        {tab === 'my_clinic' && user?.role === 'clinic' && (
          <section className="card">
            {!myClinic ? (
              <form onSubmit={handleCreateClinic} className="form-stack">
                <h2>Add Your Clinic Profile</h2>
                <p className="muted">Opt your practice into the Bengaluru directory to host cohorts or hire locally.</p>
                <div className="form-grid">
                  <input placeholder="Clinic Name *" value={clinicName} onChange={(e) => setClinicName(e.target.value)} required />
                  <input placeholder="Number of Chairs *" type="number" min="1" max="20" value={numChairs} onChange={(e) => setNumChairs(e.target.value)} required />
                  <input className="span-2" placeholder="Full Clinic Address *" value={clinicAddress} onChange={(e) => setClinicAddress(e.target.value)} required />
                  <input placeholder="Clinic WhatsApp (optional)" value={clinicPhone} onChange={(e) => setClinicPhone(e.target.value)} />
                  <input placeholder="Google Maps Link (optional)" value={clinicMapsUrl} onChange={(e) => setClinicMapsUrl(e.target.value)} />
                </div>

                <label className="field-label">Modern Cases & Equipment Available</label>
                <div className="chip-wrap">
                  {EQUIPMENT_OPTIONS.map((tag) => (
                    <button
                      type="button"
                      key={tag}
                      className={`chip ${clinicEquipment.includes(tag) ? 'chip-active' : ''}`}
                      onClick={() => toggleTagInList(tag, clinicEquipment, setClinicEquipment)}
                    >
                      {tag}
                    </button>
                  ))}
                </div>

                <div className="checkbox-row">
                  <label>
                    <input type="checkbox" checked={acceptsObservers} onChange={(e) => setAcceptsObservers(e.target.checked)} />
                    Open to hosting 3–4 observer batches
                  </label>
                  <label>
                    <input type="checkbox" checked={acceptsMentees} onChange={(e) => setAcceptsMentees(e.target.checked)} />
                    Open to registered BDS mentorships
                  </label>
                </div>

                <button type="submit" className="btn-primary">Save Clinic Profile</button>
              </form>
            ) : (
              <div className="form-stack">
                <div className="section-head">
                  <div>
                    <h2>{myClinic.clinic_name}</h2>
                    <p className="muted">
                      {myClinic.area} ({myClinic.pincode}) · {myClinic.num_chairs} Chairs ·{' '}
                      {myClinic.is_verified ? 'Verified ✓' : 'Verification Pending'}
                    </p>
                  </div>
                </div>

                <form onSubmit={handlePublishListing} className="form-stack publish-box">
                  <h3>Publish a Cohort Batch or Job Opening</h3>
                  <div className="form-grid">
                    <select value={newType} onChange={(e) => setNewType(e.target.value)}>
                      <option value="cohort_2day">2-Day Weekend Intensive — You earn ~₹3,500 flat (up to 4)</option>
                      <option value="cohort_7day">7-Day Immersion — You earn ~₹5,500 flat (up to 4)</option>
                      <option value="mentorship">15-Day BDS Mentorship — You earn ~₹3,500/mentee</option>
                      <option value="job_associate">Hire BDS Associate (Free Listing)</option>
                      <option value="job_visiting_mds">Hire Visiting MDS Specialist (Free Listing)</option>
                    </select>
                    <input
                      placeholder="Dates / Timings (e.g. Sat–Sun, Jan 10–11 · 10 AM–2 PM)"
                      value={newSchedule}
                      onChange={(e) => setNewSchedule(e.target.value)}
                    />
                    {PACKAGE_PRESETS[newType].isJob ? (
                      <input
                        placeholder="Pay / Case Split (e.g. ₹22k–₹28k/mo)"
                        value={newSalary}
                        onChange={(e) => setNewSalary(e.target.value)}
                      />
                    ) : (
                      <input
                        type="number"
                        min="1"
                        max="6"
                        placeholder="Max Seats"
                        value={newMaxSeats}
                        onChange={(e) => setNewMaxSeats(e.target.value)}
                      />
                    )}
                    <input
                      className="span-2"
                      placeholder="Expected cases or job expectations (e.g. 2 rotary RCTs, 1 zirconia crown prep, scanner demo)"
                      value={newDesc}
                      onChange={(e) => setNewDesc(e.target.value)}
                    />
                  </div>

                  {!PACKAGE_PRESETS[newType].isJob && (
                    <>
                      <label className="field-label">Highlight Case Mix</label>
                      <div className="chip-wrap">
                        {EQUIPMENT_OPTIONS.map((tag) => (
                          <button
                            type="button"
                            key={tag}
                            className={`chip ${newCaseTags.includes(tag) ? 'chip-active' : ''}`}
                            onClick={() => toggleTagInList(tag, newCaseTags, setNewCaseTags)}
                          >
                            {tag}
                          </button>
                        ))}
                      </div>
                    </>
                  )}

                  <button type="submit" className="btn-primary">Publish Now</button>
                </form>
              </div>
            )}
          </section>
        )}

        {/* CANDIDATE REQUESTS */}
        {tab === 'requests' && user && (
          <section className="card">
            <h2>My Requests & Applications</h2>
            {myRequests.length === 0 ? (
              <p className="muted">No cohort seats or jobs requested yet.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Opportunity</th>
                      <th>Clinic</th>
                      <th>Fee</th>
                      <th>Status</th>
                      <th>Note</th>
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
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* ADMIN CONSOLE */}
        {tab === 'admin' && (
          <section className="card">
            {!adminUnlocked ? (
              <form
                className="pin-box"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (pinInput === ADMIN_PIN) {
                    setAdminUnlocked(true);
                    fetchAdminData();
                  } else {
                    notify('Incorrect Admin PIN', 'error');
                  }
                }}
              >
                <h2>Admin Verification Console</h2>
                <p className="muted">Enter your Admin PIN to verify clinics, check State Council registrations, and manage seat bookings.</p>
                <div className="search-row">
                  <input
                    type="password"
                    placeholder="Admin PIN"
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                  />
                  <button type="submit" className="btn-primary">Unlock</button>
                </div>
              </form>
            ) : (
              <div>
                <div className="section-head">
                  <h2>Admin Console</h2>
                  <div className="btn-group">
                    <button
                      className="btn-ghost btn-sm"
                      onClick={() =>
                        downloadCsv(
                          'dental-guru-profiles.csv',
                          ['Name', 'Role', 'Phone', 'RegNo', 'Specialty', 'Area', 'Pincode', 'Verified'],
                          allProfiles.map((p) => [p.full_name, p.role, p.phone, p.reg_number, p.specialty || '', p.area, p.pincode, p.is_verified])
                        )
                      }
                    >
                      Export Profiles CSV
                    </button>
                    <button
                      className="btn-ghost btn-sm"
                      onClick={() =>
                        downloadCsv(
                          'dental-guru-bookings.csv',
                          ['Candidate', 'Role', 'Phone', 'Listing', 'Clinic', 'Fee', 'Status', 'Note'],
                          allBookings.map((b) => [
                            b.profiles?.full_name,
                            b.profiles?.role,
                            b.profiles?.phone,
                            b.listings?.title,
                            b.listings?.clinics?.clinic_name,
                            b.listings?.student_fee || 0,
                            b.status,
                            b.note || '',
                          ])
                        )
                      }
                    >
                      Export Bookings CSV
                    </button>
                    <button className="btn-ghost btn-sm" onClick={fetchAdminData}>Refresh</button>
                  </div>
                </div>

                <div className="subtabs">
                  <button className={adminSubTab === 'bookings' ? 'active' : ''} onClick={() => setAdminSubTab('bookings')}>
                    Bookings ({allBookings.length})
                  </button>
                  <button className={adminSubTab === 'profiles' ? 'active' : ''} onClick={() => setAdminSubTab('profiles')}>
                    Profiles ({allProfiles.length})
                  </button>
                  <button className={adminSubTab === 'clinics' ? 'active' : ''} onClick={() => setAdminSubTab('clinics')}>
                    Clinics ({allClinicsAdmin.length})
                  </button>
                  <button className={adminSubTab === 'listings' ? 'active' : ''} onClick={() => setAdminSubTab('listings')}>
                    Listings ({allListingsAdmin.length})
                  </button>
                </div>

                {adminSubTab === 'bookings' && (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr><th>Candidate</th><th>Opportunity</th><th>Fee</th><th>Status</th><th>Action</th></tr>
                      </thead>
                      <tbody>
                        {allBookings.map((b) => {
                          const wa = buildWhatsAppUrl(
                            b.profiles?.phone,
                            `Hi ${b.profiles?.full_name}, regarding your request for ${b.listings?.title} at ${b.listings?.clinics?.clinic_name} on ${APP_NAME}:`
                          );
                          return (
                            <tr key={b.id}>
                              <td>
                                <strong>{b.profiles?.full_name}</strong>
                                <div className="muted small">{b.profiles?.role} · {b.profiles?.phone}</div>
                              </td>
                              <td>
                                {b.listings?.title}
                                <div className="muted small">{b.listings?.clinics?.clinic_name}</div>
                              </td>
                              <td>{formatINR(b.listings?.student_fee)}</td>
                              <td>
                                <select value={b.status} onChange={(e) => updateBookingStatus(b.id, e.target.value)}>
                                  <option value="pending">Pending</option>
                                  <option value="approved">Approved</option>
                                  <option value="paid">Paid</option>
                                  <option value="completed">Completed</option>
                                  <option value="cancelled">Cancelled</option>
                                </select>
                              </td>
                              <td>
                                {wa && (
                                  <a className="btn-ghost btn-sm" href={wa} target="_blank" rel="noopener noreferrer">
                                    WhatsApp
                                  </a>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {adminSubTab === 'profiles' && (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr><th>Name</th><th>Role</th><th>Phone</th><th>Reg No.</th><th>Area</th><th>Verify</th></tr>
                      </thead>
                      <tbody>
                        {allProfiles.map((p) => (
                          <tr key={p.id}>
                            <td>{p.full_name}</td>
                            <td>{ROLE_LABELS[p.role] || p.role}</td>
                            <td>{p.phone}</td>
                            <td>{p.reg_number}</td>
                            <td>{p.area} ({p.pincode})</td>
                            <td>
                              <button
                                className={p.is_verified ? 'btn-verified' : 'btn-pending'}
                                onClick={() => toggleVerifyProfile(p.id, p.is_verified)}
                              >
                                {p.is_verified ? 'Verified ✓' : 'Approve'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {adminSubTab === 'clinics' && (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr><th>Clinic</th><th>Owner</th><th>Area</th><th>Chairs</th><th>Verify</th></tr>
                      </thead>
                      <tbody>
                        {allClinicsAdmin.map((c) => (
                          <tr key={c.id}>
                            <td><strong>{c.clinic_name}</strong></td>
                            <td>{c.profiles?.full_name}<div className="muted small">{c.profiles?.phone}</div></td>
                            <td>{c.area} ({c.pincode})</td>
                            <td>{c.num_chairs}</td>
                            <td>
                              <button
                                className={c.is_verified ? 'btn-verified' : 'btn-pending'}
                                onClick={() => toggleVerifyClinic(c.id, c.is_verified)}
                              >
                                {c.is_verified ? 'Verified ✓' : 'Verify'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {adminSubTab === 'listings' && (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr><th>Title</th><th>Clinic</th><th>Fee / Payout</th><th>Status</th><th></th></tr>
                      </thead>
                      <tbody>
                        {allListingsAdmin.map((l) => (
                          <tr key={l.id}>
                            <td>{l.title}</td>
                            <td>{l.clinics?.clinic_name} ({l.clinics?.area})</td>
                            <td>{formatINR(l.student_fee)} / {formatINR(l.clinic_payout)}</td>
                            <td>
                              <select value={l.status} onChange={(e) => updateListingStatus(l.id, e.target.value)}>
                                <option value="open">Open</option>
                                <option value="filled">Filled</option>
                                <option value="closed">Closed</option>
                              </select>
                            </td>
                            <td>
                              <button className="btn-pending" onClick={() => deleteListing(l.id)}>Delete</button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="mobile-bottom-nav">
        <button className={tab === 'cohorts' ? 'active' : ''} onClick={() => setTab('cohorts')}>
          <span>🩺</span>
          Cohorts
        </button>
        <button className={tab === 'jobs' ? 'active' : ''} onClick={() => setTab('jobs')}>
          <span>💼</span>
          Jobs
        </button>
        <button className={tab === 'clinics' ? 'active' : ''} onClick={() => setTab('clinics')}>
          <span>🏥</span>
          Clinics
        </button>
        {user?.role === 'clinic' ? (
          <button className={tab === 'my_clinic' ? 'active' : ''} onClick={() => setTab('my_clinic')}>
            <span>➕</span>
            Post
          </button>
        ) : user ? (
          <button className={tab === 'requests' ? 'active' : ''} onClick={() => setTab('requests')}>
            <span>📋</span>
            Requests
          </button>
        ) : (
          <button
            onClick={() => {
              setAuthMode('register');
              setShowAuthModal(true);
            }}
          >
            <span>👤</span>
            Join
          </button>
        )}
        <button className={tab === 'admin' ? 'active' : ''} onClick={() => setTab('admin')}>
          <span>🔐</span>
          Admin
        </button>
      </nav>

      {/* Auth Modal */}
      {showAuthModal && (
        <div className="modal-backdrop" onClick={() => setShowAuthModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2>{authMode === 'login' ? 'Welcome Back' : `Join ${APP_NAME}`}</h2>
              <button className="icon-close" onClick={() => setShowAuthModal(false)}>×</button>
            </div>

            <div className="subtabs">
              <button className={authMode === 'register' ? 'active' : ''} onClick={() => setAuthMode('register')}>
                Register
              </button>
              <button className={authMode === 'login' ? 'active' : ''} onClick={() => setAuthMode('login')}>
                Login
              </button>
            </div>

            {authMode === 'login' ? (
              <form onSubmit={handleLogin} className="form-stack">
                <input
                  type="tel"
                  placeholder="Registered WhatsApp Number"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                />
                <button type="submit" className="btn-primary btn-block">Login</button>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="form-stack">
                <input placeholder="Full Name (e.g. Dr. Aditi Rao)" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
                <input type="tel" placeholder="WhatsApp Number" value={phone} onChange={(e) => setPhone(e.target.value)} required />
                <select value={role} onChange={(e) => setRole(e.target.value)}>
                  <option value="student_intern">Final-Year / Intern (Observership Cohorts Only)</option>
                  <option value="bds">Registered BDS Graduate</option>
                  <option value="mds">Registered MDS Specialist</option>
                  <option value="clinic">Clinic Owner (Host / Hire)</option>
                </select>
                <div className="form-grid-2">
                  <input placeholder="Area (e.g. HSR Layout)" value={area} onChange={(e) => setArea(e.target.value)} required />
                  <input placeholder="Pin Code (e.g. 560102)" value={pincode} onChange={(e) => setPincode(e.target.value)} required />
                </div>
                {role !== 'student_intern' && (
                  <input placeholder="State Dental Council Reg. No. *" value={regNumber} onChange={(e) => setRegNumber(e.target.value)} required />
                )}
                {role === 'mds' && (
                  <input placeholder="MDS Specialty (e.g. Endodontics)" value={specialty} onChange={(e) => setSpecialty(e.target.value)} />
                )}
                <label className="disclaimer-check">
                  <input
                    type="checkbox"
                    checked={agreedDisclaimer}
                    onChange={(e) => setAgreedDisclaimer(e.target.checked)}
                    required
                  />
                  <span>
                    I understand {APP_NAME} is a facilitator only. Unregistered students/interns may observe and assist on models only — no diagnosis, prescriptions, or live-patient procedures.
                  </span>
                </label>
                <button type="submit" className="btn-primary btn-block">Create Account</button>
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
              <button className="icon-close" onClick={() => setActiveListing(null)}>×</button>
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
                placeholder="Optional note (e.g. preferred timings, college/experience, procedures you want to observe)..."
                value={bookingNote}
                onChange={(e) => setBookingNote(e.target.value)}
              />
              <button type="submit" className="btn-primary btn-block" disabled={submittingBooking}>
                {submittingBooking ? 'Submitting...' : activeListing.student_fee > 0 ? 'Confirm Seat Request' : 'Submit Application'}
              </button>
              <p className="muted small">
                {hasValidOrganizerWhatsApp()
                  ? 'After submitting, WhatsApp opens with your pre-filled confirmation message.'
                  : 'After submitting, your request is logged in Admin and copied to clipboard for quick WhatsApp follow-up.'}
              </p>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
