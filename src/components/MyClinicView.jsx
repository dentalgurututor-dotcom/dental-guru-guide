import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../supabaseClient';
import {
  APP_NAME,
  ASSISTED_HIRING_PLANS,
  EQUIPMENT_OPTIONS,
  PACKAGE_PRESETS,
  ROLE_LABELS,
  buildWhatsAppUrl,
  downloadCsv,
  formatINR,
  getBannerSrc,
  normalizePhone,
} from '../config';
import { useDebounce } from '../utils/useDebounce';
import { isMissingColumnError } from '../utils/appUtils';
import { computeBatchEndDate, formatBatchSchedule, getLocalTodayIso, isBatchExpired, parseBatchStartDate } from '../utils/batchDates';
import {
  IconCheckCircle,
  IconDownload,
  IconInbox,
  IconLock,
  IconMessageCircle,
  IconFileText,
  IconPlus,
  IconPrinter,
  IconRefresh,
  IconSearch,
  IconX,
} from './Icons';
import { EmptyState, PaginationBar, SectionBanner, SkeletonRows } from './UiPrimitives';
import AreaAutocomplete from './AreaAutocomplete';
import { resolveCanonicalArea } from '../utils/locations';
import { DEFAULT_RENTAL_TERMS, RENTAL_INCLUSIONS, formatRentalRate } from '../data/chairRentalData';

const CONFIRMED_STATUSES = ['approved', 'paid', 'completed'];

export default function MyClinicView({ user, myClinic, seatCounts = {}, monetizationReady, rentalReady, onClinicSaved, onListingCreated, notify }) {
  const [clinicTab, setClinicTab] = useState('inbox'); // 'inbox' | 'publish' | 'profile'

  // Clinic profile create fields
  const [clinicName, setClinicName] = useState('');
  const [clinicBranch, setClinicBranch] = useState('');
  const [clinicArea, setClinicArea] = useState(() => resolveCanonicalArea(user?.area || '', user?.pincode || '').area);
  const [clinicPincode, setClinicPincode] = useState(user?.pincode || '');
  const [clinicAddress, setClinicAddress] = useState('');
  const [clinicMapsUrl, setClinicMapsUrl] = useState('');
  const [clinicPhone, setClinicPhone] = useState('');
  const [numChairs, setNumChairs] = useState(2);
  const [clinicEquipment, setClinicEquipment] = useState(['Rotary Endo', 'Zirconia / E-max']);
  const [acceptsObservers, setAcceptsObservers] = useState(true);
  const [acceptsMentees, setAcceptsMentees] = useState(false);

  // Publish listing fields
  const [newType, setNewType] = useState('cohort_2day');
  const [newSchedule, setNewSchedule] = useState('');
  const [newStartDate, setNewStartDate] = useState('');
  const [newEndDate, setNewEndDate] = useState('');
  const [newTimings, setNewTimings] = useState('');
  const [newAutoHide, setNewAutoHide] = useState(true);
  const [rescheduleRow, setRescheduleRow] = useState(null);
  const [reschedStart, setReschedStart] = useState('');
  const [reschedEnd, setReschedEnd] = useState('');
  const [reschedTimings, setReschedTimings] = useState('');
  const [reschedAutoHide, setReschedAutoHide] = useState(true);
  const [newDesc, setNewDesc] = useState('');
  const [newSalary, setNewSalary] = useState('');
  const [newMaxSeats, setNewMaxSeats] = useState(4);
  const [newCaseTags, setNewCaseTags] = useState(['Rotary Endo', 'Zirconia / E-max']);
  const [wantAssisted, setWantAssisted] = useState(false);
  const [assistedPlan, setAssistedPlan] = useState('hire_3500');
  const [rentalRate, setRentalRate] = useState(800);
  const [rentalUnit, setRentalUnit] = useState('hour');
  const [rentalBuffer, setRentalBuffer] = useState(30);
  const [rentalIncluded, setRentalIncluded] = useState(['Chair + Suction', 'Class B Autoclave', 'Trained Assistant']);
  const [rentalTerms, setRentalTerms] = useState(DEFAULT_RENTAL_TERMS);
  const [mouBooking, setMouBooking] = useState(null);

  // Listings & Applicant Inbox state (single batched query — no N+1)
  const [myListings, setMyListings] = useState([]);
  const [applicants, setApplicants] = useState([]);
  const [loadingInbox, setLoadingInbox] = useState(false);
  const [inboxFilter, setInboxFilter] = useState('all'); // 'all' | 'jobs' | 'cohorts' | 'pending' | 'confirmed'
  const [listingFilter, setListingFilter] = useState('all');
  const [searchText, setSearchText] = useState('');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 10;
  const debouncedSearch = useDebounce(searchText, 250);

  useEffect(() => {
    if (myClinic?.id) loadClinicWorkspace(myClinic.id);
  }, [myClinic?.id]);

  async function loadClinicWorkspace(clinicId) {
    setLoadingInbox(true);
    try {
      const { data: listRows, error: listErr } = await supabase
        .from('listings')
        .select('*')
        .eq('clinic_id', clinicId)
        .order('created_at', { ascending: false });

      if (listErr) throw listErr;
      const rows = listRows || [];
      setMyListings(rows);

      if (rows.length === 0) {
        setApplicants([]);
        return;
      }

      const listingIds = rows.map((l) => l.id);
      const { data: appRows, error: appErr } = await supabase
        .from('bookings_applications')
        .select(
          'id, listing_id, status, note, created_at, profiles(id, full_name, phone, role, reg_number, specialty, area, pincode, is_verified, mobile_verified)'
        )
        .in('listing_id', listingIds)
        .order('created_at', { ascending: false });

      if (appErr) throw appErr;
      setApplicants(appRows || []);
    } catch (err) {
      notify(`Could not load clinic inbox: ${err.message}`, 'error');
    } finally {
      setLoadingInbox(false);
    }
  }

  const listingMap = useMemo(
    () => Object.fromEntries(myListings.map((l) => [l.id, l])),
    [myListings]
  );

  const enrichedApplicants = useMemo(
    () =>
      applicants.map((a) => {
        const listing = listingMap[a.listing_id];
        const isJob = Boolean(listing?.listing_type?.startsWith('job_'));
        const isRental = listing?.listing_type === 'chair_rental';
        const isConfirmed = CONFIRMED_STATUSES.includes(a.status);
        // Jobs open immediately; Chair Rentals unlock once Host approves; Paid Cohorts unlock once Admin approves UPI!
        const contactUnlocked = isJob || isConfirmed;
        return { ...a, listing, isJob, isRental, isConfirmed, contactUnlocked };
      }),
    [applicants, listingMap]
  );

  const inboxStats = useMemo(() => {
    const active = enrichedApplicants.filter((a) => a.status !== 'cancelled');
    return {
      total: active.length,
      jobCount: active.filter((a) => a.isJob).length,
      rentalCount: active.filter((a) => a.isRental).length,
      confirmedCohorts: active.filter((a) => !a.isJob && !a.isRental && a.isConfirmed).length,
      pendingJobs: active.filter((a) => a.isJob && a.status === 'pending').length,
      pendingRentals: active.filter((a) => a.isRental && a.status === 'pending').length,
      pendingTotal: active.filter((a) => a.status === 'pending').length,
    };
  }, [enrichedApplicants]);

  const filteredApplicants = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return enrichedApplicants.filter((a) => {
      if (listingFilter !== 'all' && a.listing_id !== listingFilter) return false;
      if (inboxFilter === 'jobs' && !a.isJob) return false;
      if (inboxFilter === 'cohorts' && (a.isJob || a.isRental)) return false;
      if (inboxFilter === 'rentals' && !a.isRental) return false;
      if (inboxFilter === 'pending' && a.status !== 'pending') return false;
      if (inboxFilter === 'confirmed' && !a.isConfirmed) return false;
      if (q) {
        const hit =
          a.profiles?.full_name?.toLowerCase().includes(q) ||
          a.profiles?.area?.toLowerCase().includes(q) ||
          a.profiles?.reg_number?.toLowerCase().includes(q) ||
          a.profiles?.specialty?.toLowerCase().includes(q) ||
          a.listing?.title?.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [enrichedApplicants, listingFilter, inboxFilter, debouncedSearch]);

  useEffect(() => { setPage(1); }, [inboxFilter, listingFilter, debouncedSearch]);
  const pagedApplicants = useMemo(
    () => filteredApplicants.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filteredApplicants, page]
  );

  async function updateApplicantStatus(appId, nextStatus, isJob, isRental = false) {
    // Safety guard: clinic owners cannot self-approve unpaid cohort seats, but CAN accept/decline their own 0% chair rentals!
    if (!isJob && !isRental && !['completed', 'cancelled'].includes(nextStatus)) {
      notify('Paid cohort seats are approved by Admin after UPI confirmation.', 'error');
      return;
    }
    const prev = applicants;
    setApplicants((list) => list.map((a) => (a.id === appId ? { ...a, status: nextStatus } : a)));
    const { error } = await supabase
      .from('bookings_applications')
      .update({ status: nextStatus })
      .eq('id', appId);
    if (error) {
      setApplicants(prev);
      notify(`Could not update status: ${error.message}`, 'error');
      return;
    }
    notify(`Applicant marked ${nextStatus}.`);
  }

  function exportApplicantsCsv() {
    downloadCsv(
      'clinic-applicants.csv',
      ['Listing', 'Type', 'Candidate', 'Role', 'RegNo', 'Specialty', 'Area', 'Phone', 'Status', 'Note'],
      filteredApplicants.map((a) => [
        a.listing?.title || '',
        a.isJob ? 'Job' : a.isRental ? 'Chair Rental' : 'Cohort',
        a.profiles?.full_name || '',
        ROLE_LABELS[a.profiles?.role] || a.profiles?.role || '',
        a.profiles?.reg_number || '',
        a.profiles?.specialty || '',
        a.profiles?.area || '',
        a.contactUnlocked ? a.profiles?.phone || '' : 'Locked until payment approval',
        a.status,
        a.note || '',
      ])
    );
  }

  function toggleTag(tag, list, setter) {
    setter(list.includes(tag) ? list.filter((t) => t !== tag) : [...list, tag]);
  }

  async function handleCreateClinic(e) {
    e.preventDefault();
    const resolvedLoc = resolveCanonicalArea(clinicArea || user.area, clinicPincode || user.pincode);
    const clinicRow = {
      owner_id: user.id,
      clinic_name: clinicName.trim(),
      branch_label: clinicBranch.trim() || null,
      address: clinicAddress.trim(),
      area: resolvedLoc.area,
      area_key: resolvedLoc.canonicalKey,
      pincode: (clinicPincode || user.pincode || resolvedLoc.primaryPincode || '').trim(),
      phone: normalizePhone(clinicPhone || user.phone),
      google_maps_url: clinicMapsUrl.trim() || null,
      num_chairs: Number(numChairs) || 1,
      equipment_tags: clinicEquipment,
      accepts_observers: acceptsObservers,
      accepts_mentees: acceptsMentees,
      is_verified: false,
    };
    let { data, error } = await supabase.from('clinics').insert([clinicRow]).select().single();
    if (error && (isMissingColumnError(error, 'area_key') || isMissingColumnError(error, 'branch_label'))) {
      const { area_key, branch_label, ...legacyCl } = clinicRow;
      ({ data, error } = await supabase.from('clinics').insert([legacyCl]).select().single());
    }

    if (error) {
      notify(`Could not save clinic: ${error.message}`, 'error');
    } else {
      notify('Clinic profile submitted for verification!');
      onClinicSaved(data);
    }
  }

  async function handlePublishListing(e) {
    e.preventDefault();
    const preset = PACKAGE_PRESETS[newType];
    const isRentalPost = Boolean(preset.isRental);
    if (isRentalPost && !rentalReady) {
      notify('Run supabase_migration_v9_chair_rental.sql in Supabase SQL Editor first to publish Chair Rentals.', 'error');
      return;
    }
    if (isRentalPost && !newSchedule.trim()) {
      notify('Enter available off-peak days & hours (e.g. Mon–Fri · 11:30 AM – 3 PM).', 'error');
      return;
    }
    const todayIso = getLocalTodayIso();
    let finalSchedule = newSchedule.trim() || null;
    let finalEndDate = newEndDate;

    if (!preset.isJob && !isRentalPost) {
      if (!newStartDate) {
        notify('Please pick a Batch Start Date.', 'error');
        return;
      }
      if (newStartDate < todayIso) {
        notify('Batch Start Date cannot be in the past.', 'error');
        return;
      }
      finalEndDate = newEndDate && newEndDate >= newStartDate ? newEndDate : computeBatchEndDate(newStartDate, preset.days);
      finalSchedule = formatBatchSchedule(newStartDate, finalEndDate, newTimings);
    }

    const rowPayload = {
      clinic_id: myClinic.id,
      listing_type: newType,
      title: isRentalPost ? `${rentalUnit === 'half_day' ? 'Half-Day' : 'Hourly'} Off-Peak Chair` : preset.label,
      description: newDesc.trim() || `${preset.label} hosted at ${myClinic.clinic_name}.`,
      eligible_roles: preset.roles,
      student_fee: preset.fee,
      clinic_payout: preset.payout,
      duration_days: preset.days,
      max_seats: preset.isJob || isRentalPost ? 1 : Number(newMaxSeats) || 4,
      schedule_dates: finalSchedule,
      case_tags: preset.isJob ? [] : isRentalPost ? rentalIncluded : newCaseTags,
      salary_info: preset.isJob ? newSalary.trim() || 'Discuss directly' : isRentalPost ? formatRentalRate({ rate: rentalRate, billing_unit: rentalUnit }) : null,
      status: 'open',
    };
    if (!preset.isJob && !isRentalPost) {
      rowPayload.batch_start_date = newStartDate;
      rowPayload.batch_end_date = finalEndDate;
      rowPayload.auto_hide_expired = newAutoHide;
    }
    if (isRentalPost) {
      rowPayload.rental_meta = {
        rate: Number(rentalRate || 0),
        billing_unit: rentalUnit,
        buffer_mins: Number(rentalBuffer || 30),
        included: rentalIncluded,
        terms: rentalTerms.trim() || DEFAULT_RENTAL_TERMS,
      };
    }

    let { error } = await supabase.from('listings').insert([rowPayload]);
    if (
      error &&
      (isMissingColumnError(error, 'batch_start_date') ||
        isMissingColumnError(error, 'batch_end_date') ||
        isMissingColumnError(error, 'auto_hide_expired'))
    ) {
      const { batch_start_date, batch_end_date, auto_hide_expired, ...legacyPayload } = rowPayload;
      ({ error } = await supabase.from('listings').insert([legacyPayload]));
    }

    if (error) {
      notify(`Error publishing: ${error.message}`, 'error');
      return;
    }

    if (preset.isJob && wantAssisted && !monetizationReady) {
      notify('Job published live! Run SQL migrations to enable Assisted Hiring tracking.', 'error');
    } else if (preset.isJob && wantAssisted && monetizationReady) {
      const plan = ASSISTED_HIRING_PLANS[assistedPlan];
      await supabase.from('monetization_requests').insert([
        {
          request_type: 'assisted_hiring',
          profile_id: user.id,
          name: user.full_name,
          clinic_name: myClinic.clinic_name,
          phone: normalizePhone(myClinic.phone || user.phone),
          area: myClinic.area,
          plan_code: plan.code,
          amount: plan.amount,
          details: { role_needed: preset.label, salary_info: newSalary.trim() || null, source: 'publish_job_toggle' },
          status: 'pending',
        },
      ]);
      notify('Job live + Assisted Hiring request logged!');
    } else {
      notify('Listing published live!');
    }

    setNewDesc('');
    setNewSchedule('');
    setNewStartDate('');
    setNewEndDate('');
    setNewTimings('');
    setNewAutoHide(true);
    setNewSalary('');
    setWantAssisted(false);
    await loadClinicWorkspace(myClinic.id);
    onListingCreated(preset.isJob ? 'jobs' : isRentalPost ? 'clinics_rental' : 'cohorts');
  }

  function openReschedule(listing) {
    const todayIso = getLocalTodayIso();
    const parsedStart = parseBatchStartDate(listing, todayIso);
    const startVal = parsedStart && parsedStart >= todayIso ? parsedStart : todayIso;
    setReschedStart(startVal);
    setReschedEnd(listing.batch_end_date && listing.batch_end_date >= startVal ? listing.batch_end_date : computeBatchEndDate(startVal, listing.duration_days || 2));
    setReschedTimings('');
    setReschedAutoHide(listing.auto_hide_expired !== false);
    setRescheduleRow(listing);
  }

  async function handleSaveReschedule(e) {
    e.preventDefault();
    if (!rescheduleRow || !reschedStart) return;
    if (reschedStart < getLocalTodayIso()) {
      notify('Pick today or a future date.', 'error');
      return;
    }
    const endVal = reschedEnd && reschedEnd >= reschedStart ? reschedEnd : computeBatchEndDate(reschedStart, rescheduleRow.duration_days || 2);
    const nextSchedule = formatBatchSchedule(reschedStart, endVal, reschedTimings);
    const updatePayload = {
      schedule_dates: nextSchedule,
      batch_start_date: reschedStart,
      batch_end_date: endVal,
      auto_hide_expired: reschedAutoHide,
      status: 'open',
    };
    let { error } = await supabase.from('listings').update(updatePayload).eq('id', rescheduleRow.id);
    if (
      error &&
      (isMissingColumnError(error, 'batch_start_date') ||
        isMissingColumnError(error, 'batch_end_date') ||
        isMissingColumnError(error, 'auto_hide_expired'))
    ) {
      ({ error } = await supabase.from('listings').update({ schedule_dates: nextSchedule, status: 'open' }).eq('id', rescheduleRow.id));
    }
    if (error) {
      notify(`Could not reschedule: ${error.message}`, 'error');
      return;
    }
    setRescheduleRow(null);
    notify('Batch rescheduled and set live!');
    await loadClinicWorkspace(myClinic.id);
    onListingCreated('cohorts');
  }

  const step1Done = Boolean(myClinic);
  const step2Done = Boolean(myClinic?.is_verified);
  const step3Done = myListings.length > 0;

  return (
    <div className="section-stack tone-scope-emerald">
      <SectionBanner
        accent="emerald"
        illustration={getBannerSrc('my-clinic')}
        illustrationAlt="Host clinic applicant inbox, publish form and payouts"
        kicker="Host Clinic Portal"
        title={myClinic ? myClinic.clinic_name : 'Set Up Your Host Clinic'}
        subtitle="Manage your own job applicants, confirmed cohort seats, host payouts & new listings."
      />

      <div className="stepper-card">
        <div className={`stepper-step ${step1Done ? 'done' : 'active'}`}>
          <span className="step-num">{step1Done ? '✓' : '1'}</span>
          <div><strong>Clinic Profile</strong><small>{step1Done ? 'Submitted' : 'Add details below'}</small></div>
        </div>
        <div className="step-connector" />
        <div className={`stepper-step ${step2Done ? 'done' : step1Done ? 'active' : ''}`}>
          <span className="step-num">{step2Done ? '✓' : '2'}</span>
          <div><strong>Admin Verified</strong><small>{step2Done ? 'Verified opt-in' : 'Pending check'}</small></div>
        </div>
        <div className="step-connector" />
        <div className={`stepper-step ${step3Done ? 'done' : step1Done ? 'active' : ''}`}>
          <span className="step-num">{step3Done ? '✓' : '3'}</span>
          <div><strong>First Listing</strong><small>{step3Done ? `${myListings.length} published` : 'Publish batch/job'}</small></div>
        </div>
      </div>

      {!myClinic ? (
        <div className="panel-card">
          <form onSubmit={handleCreateClinic} className="form-stack">
            <div>
              <h2>Add Your Opt-In Clinic Profile</h2>
              <p className="muted">Host curated 3–4 observer batches or post free associate, MDS &amp; assistant openings.</p>
            </div>
            <div className="form-grid-2">
              <input placeholder="Clinic Name *" value={clinicName} onChange={(e) => setClinicName(e.target.value)} required />
              <input placeholder="Branch / Sector Label (optional, e.g. Sector 1)" value={clinicBranch} onChange={(e) => setClinicBranch(e.target.value)} />
              <AreaAutocomplete
                value={clinicArea}
                pincode={clinicPincode}
                onChange={setClinicArea}
                onPickPincode={(pin) => { if (!clinicPincode.trim()) setClinicPincode(pin); }}
                placeholder="Clinic Area * (e.g. HSR Layout)"
                required
              />
              <input placeholder="Pin Code *" value={clinicPincode} onChange={(e) => setClinicPincode(e.target.value)} required />
              <input className="span-2" placeholder="Full Clinic Address *" value={clinicAddress} onChange={(e) => setClinicAddress(e.target.value)} required />
              <input placeholder="Number of Chairs *" type="number" min="1" max="20" value={numChairs} onChange={(e) => setNumChairs(e.target.value)} required />
              <input placeholder="Clinic WhatsApp (optional)" value={clinicPhone} onChange={(e) => setClinicPhone(e.target.value)} />
              <input className="span-2" placeholder="Google Maps Link (optional)" value={clinicMapsUrl} onChange={(e) => setClinicMapsUrl(e.target.value)} />
            </div>

            <label className="field-label">Modern Cases &amp; Equipment Available</label>
            <div className="chip-wrap">
              {EQUIPMENT_OPTIONS.map((tag) => (
                <button type="button" key={tag} className={`chip ${clinicEquipment.includes(tag) ? 'chip-active' : ''}`} onClick={() => toggleTag(tag, clinicEquipment, setClinicEquipment)}>
                  {tag}
                </button>
              ))}
            </div>

            <div className="checkbox-row">
              <label><input type="checkbox" checked={acceptsObservers} onChange={(e) => setAcceptsObservers(e.target.checked)} /> Open to hosting 3–4 observer batches</label>
              <label><input type="checkbox" checked={acceptsMentees} onChange={(e) => setAcceptsMentees(e.target.checked)} /> Open to registered BDS mentorships</label>
            </div>

            <button type="submit" className="btn-primary">Save Clinic Profile</button>
          </form>
        </div>
      ) : (
        <>
          <div className="subtabs">
            <button className={clinicTab === 'inbox' ? 'active' : ''} onClick={() => setClinicTab('inbox')}>
              <IconInbox size={15} /> Applicant Inbox ({inboxStats.total})
            </button>
            <button className={clinicTab === 'publish' ? 'active' : ''} onClick={() => setClinicTab('publish')}>
              <IconPlus size={15} /> Publish &amp; Payouts ({myListings.length})
            </button>
          </div>

          {/* SUBTAB 1: CLINIC OWNER APPLICANT INBOX */}
          {clinicTab === 'inbox' && (
            <div className="section-stack">
              <div className="kpi-row">
                <div className="kpi-card kpi-dark">
                  <span>Pending Review</span>
                  <strong className="tabular">{inboxStats.pendingTotal}</strong>
                  <small>{inboxStats.pendingJobs} job · {inboxStats.pendingRentals} chair · {Math.max(0, inboxStats.pendingTotal - inboxStats.pendingJobs - inboxStats.pendingRentals)} cohort</small>
                </div>
                <div className="kpi-card kpi-emerald">
                  <span>Job Applicants &amp; Confirmed Seats</span>
                  <strong className="tabular">{inboxStats.jobCount} / {inboxStats.confirmedCohorts}</strong>
                  <small>{inboxStats.rentalCount} chair rental request{inboxStats.rentalCount === 1 ? '' : 's'}</small>
                </div>
              </div>

              <div className="filter-panel">
                <div className="search-row">
                  <div className="search-input-wrap">
                    <IconSearch size={16} />
                    <input
                      type="search"
                      placeholder="Search applicant name, area, reg no., or specialty..."
                      value={searchText}
                      onChange={(e) => setSearchText(e.target.value)}
                    />
                  </div>
                  <select className="compact-select" value={listingFilter} onChange={(e) => setListingFilter(e.target.value)}>
                    <option value="all">All My Listings</option>
                    {myListings.map((l) => (
                      <option key={l.id} value={l.id}>{l.title}</option>
                    ))}
                  </select>
                  <button className="btn-ghost btn-sm" onClick={exportApplicantsCsv} disabled={filteredApplicants.length === 0}>
                    <IconDownload size={14} /> CSV
                  </button>
                  <button className="btn-ghost" onClick={() => loadClinicWorkspace(myClinic.id)} disabled={loadingInbox}>
                    <IconRefresh size={15} />
                  </button>
                </div>

                <div className="chip-scroll">
                  {[
                    { id: 'all', label: 'All' },
                    { id: 'jobs', label: 'Job Applicants' },
                    { id: 'cohorts', label: 'Cohort Observers' },
                    { id: 'rentals', label: 'Chair Rentals' },
                    { id: 'pending', label: 'Pending' },
                    { id: 'confirmed', label: 'Confirmed / Shortlisted' },
                  ].map((f) => (
                    <button key={f.id} className={`chip ${inboxFilter === f.id ? 'chip-active' : ''}`} onClick={() => setInboxFilter(f.id)}>
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {loadingInbox && applicants.length === 0 ? (
                <SkeletonRows count={3} />
              ) : filteredApplicants.length === 0 ? (
                <EmptyState
                  icon={IconInbox}
                  title="No applicants match yet"
                  message="Applications to your jobs and cohort batches appear here automatically — no need to wait for forwarded messages."
                  actionLabel="Publish a Listing"
                  onAction={() => setClinicTab('publish')}
                />
              ) : (
                <div className="inbox-stack">
                  {pagedApplicants.map((a) => {
                    const waUrl = a.contactUnlocked && a.profiles?.phone
                      ? buildWhatsAppUrl(
                          a.profiles.phone,
                          `Hi ${a.profiles.full_name}, this is ${myClinic.clinic_name} regarding your ${a.isJob ? 'application' : a.isRental ? 'chair rental request' : 'cohort seat'} for "${a.listing?.title}" on ${APP_NAME}.`
                        )
                      : null;
                    return (
                      <article key={a.id} className="panel-card inbox-card">
                        <div className="inbox-top">
                          <div>
                            <div className="badge-row">
                              <span className={`badge ${a.isJob ? 'badge-blue' : a.isRental ? 'badge-sky' : 'badge-teal'}`}>{a.isJob ? 'Job' : a.isRental ? 'Chair Rental' : 'Cohort'}</span>
                              <span className={`status-pill status-${a.status}`}>{a.status}</span>
                              {a.profiles?.is_verified && <span className="verified-pill"><IconCheckCircle size={11} /> Verified</span>}
                            </div>
                            <h3 style={{ margin: '6px 0 2px' }}>{a.profiles?.full_name || 'Applicant'}</h3>
                            <p className="muted small">
                              {ROLE_LABELS[a.profiles?.role] || a.profiles?.role}
                              {a.profiles?.specialty ? ` · ${a.profiles.specialty}` : ''}
                              {a.profiles?.area ? ` · ${a.profiles.area} (${a.profiles.pincode || ''})` : ''}
                            </p>
                          </div>
                          <div className="inbox-listing-tag">
                            <strong>{a.listing?.title || 'Listing'}</strong>
                            <span className="muted small">{a.profiles?.reg_number || 'Unregistered'}</span>
                          </div>
                        </div>

                        {a.note && <p className="inbox-note">“{a.note}”</p>}

                        <div className="inbox-actions">
                          {a.isJob ? (
                            <select className="compact-select" value={a.status} onChange={(e) => updateApplicantStatus(a.id, e.target.value, true, false)}>
                              <option value="pending">Pending Review</option>
                              <option value="approved">Shortlisted</option>
                              <option value="completed">Hired / Closed</option>
                              <option value="cancelled">Declined</option>
                            </select>
                          ) : a.isRental ? (
                            <div className="btn-group">
                              <select className="compact-select" value={a.status} onChange={(e) => updateApplicantStatus(a.id, e.target.value, false, true)}>
                                <option value="pending">Pending Request</option>
                                <option value="approved">Accept (Unlock WA)</option>
                                <option value="completed">Completed</option>
                                <option value="cancelled">Declined</option>
                              </select>
                              <button type="button" className="btn-ghost btn-sm" onClick={() => setMouBooking(a)}>
                                <IconFileText size={13} /> MoU Slip
                              </button>
                            </div>
                          ) : a.isConfirmed ? (
                            <select
                              className="compact-select"
                              value={a.status}
                              onChange={(e) => updateApplicantStatus(a.id, e.target.value, false)}
                            >
                              <option value={a.status}>Confirmed ({a.status})</option>
                              {a.status !== 'completed' && <option value="completed">Mark Completed</option>}
                            </select>
                          ) : (
                            <span className="muted small inline-flex-gap">
                              <IconLock size={13} /> Student contact unlocks after Admin confirms UPI payment.
                            </span>
                          )}

                          {waUrl ? (
                            <a className="btn-primary btn-sm" href={waUrl} target="_blank" rel="noopener noreferrer">
                              <IconMessageCircle size={14} /> WhatsApp
                            </a>
                          ) : (
                            <button className="btn-ghost btn-sm" disabled>
                              <IconLock size={13} /> Locked
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              <PaginationBar page={page} totalItems={filteredApplicants.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
            </div>
          )}

          {/* SUBTAB 2: PUBLISH & HOST PAYOUTS */}
          {clinicTab === 'publish' && (
            <div className="section-stack">
              <div className="panel-card form-stack">
                <div className="panel-head-inline">
                  <div>
                    <h2>{myClinic.clinic_name}{myClinic.branch_label ? ` — ${myClinic.branch_label}` : ''}</h2>
                    <p className="muted">
                      {myClinic.area} ({myClinic.pincode}) · {myClinic.num_chairs} Chairs ·{' '}
                      {myClinic.is_verified ? <span className="verified-inline"><IconCheckCircle size={13} /> Verified</span> : 'Verification Pending'}
                    </p>
                  </div>
                </div>

                <div className="payout-guide-box">
                  <strong>Your Host Payout Schedule (Hidden from Students)</strong>
                  <div className="payout-grid">
                    <div><span>2-Day Intensive</span><strong>{formatINR(3500)}</strong><small>Flat for up to 4 observers</small></div>
                    <div><span>7-Day Immersion</span><strong>{formatINR(5500)}</strong><small>Flat for up to 4 observers</small></div>
                    <div><span>15-Day Mentorship</span><strong>{formatINR(3500)}</strong><small>Per registered mentee</small></div>
                    <div><span>Job Listings</span><strong>Free</strong><small>No platform posting fee</small></div>
                  </div>
                  <small className="muted">Seats are reserved only after student UPI payment is approved. Payouts are settled directly after batch completion.</small>
                </div>

                <form onSubmit={handlePublishListing} className="form-stack publish-box">
                  <h3>Publish a Cohort Batch or Job Opening</h3>
                  <div className="form-grid-2">
                    <select
                      value={newType}
                      onChange={(e) => {
                        const nextType = e.target.value;
                        setNewType(nextType);
                        if (!PACKAGE_PRESETS[nextType].isJob && !PACKAGE_PRESETS[nextType].isRental && newStartDate) {
                          setNewEndDate(computeBatchEndDate(newStartDate, PACKAGE_PRESETS[nextType].days));
                        }
                      }}
                    >
                      <option value="cohort_2day">2-Day Weekend Intensive — Host payout {formatINR(3500)} flat (up to 4)</option>
                      <option value="cohort_7day">7-Day Immersion — Host payout {formatINR(5500)} flat (up to 4)</option>
                      <option value="mentorship">15-Day BDS Mentorship — Host payout {formatINR(3500)}/mentee</option>
                      <option value="job_associate">Hire BDS Associate (Free Listing)</option>
                      <option value="job_visiting_mds">Hire Visiting MDS Specialist (Free Listing)</option>
                      <option value="job_assistant">Hire Dental Assistant (Free Listing)</option>
                      <option value="chair_rental">Rent Off-Peak Chair (0% Commission Pilot)</option>
                    </select>
                    {PACKAGE_PRESETS[newType].isJob || PACKAGE_PRESETS[newType].isRental ? (
                      <input placeholder={PACKAGE_PRESETS[newType].isRental ? 'Off-Peak Days & Hours * (e.g. Mon–Fri · 11:30 AM – 3 PM)' : 'Timings / Days (e.g. Full-Time · Tue–Sun)'} value={newSchedule} onChange={(e) => setNewSchedule(e.target.value)} required={Boolean(PACKAGE_PRESETS[newType].isRental)} />
                    ) : (
                      <label className="input-group">
                        <span>Batch Start Date *</span>
                        <input
                          type="date"
                          min={getLocalTodayIso()}
                          value={newStartDate}
                          onChange={(e) => {
                            const val = e.target.value;
                            setNewStartDate(val);
                            setNewEndDate(computeBatchEndDate(val, PACKAGE_PRESETS[newType].days));
                          }}
                          required
                        />
                      </label>
                    )}
                    {PACKAGE_PRESETS[newType].isJob ? (
                      <input placeholder="Pay / Case Split (e.g. ₹22k–₹28k/mo)" value={newSalary} onChange={(e) => setNewSalary(e.target.value)} />
                    ) : PACKAGE_PRESETS[newType].isRental ? (
                      <div className="form-grid-2">
                        <input type="number" min="100" step="50" placeholder="Fixed Rent ₹" value={rentalRate} onChange={(e) => setRentalRate(e.target.value)} required />
                        <select value={rentalUnit} onChange={(e) => setRentalUnit(e.target.value)}>
                          <option value="hour">Per Hour</option>
                          <option value="half_day">Half-Day (3–4h)</option>
                        </select>
                      </div>
                    ) : (
                      <label className="input-group">
                        <span>Batch End Date (Auto)</span>
                        <input
                          type="date"
                          min={newStartDate || getLocalTodayIso()}
                          value={newEndDate}
                          onChange={(e) => setNewEndDate(e.target.value)}
                        />
                      </label>
                    )}
                    {!PACKAGE_PRESETS[newType].isJob && !PACKAGE_PRESETS[newType].isRental && (
                      <input placeholder="Timings (e.g. 10 AM – 2 PM)" value={newTimings} onChange={(e) => setNewTimings(e.target.value)} />
                    )}
                    {!PACKAGE_PRESETS[newType].isJob && !PACKAGE_PRESETS[newType].isRental && (
                      <input type="number" min="1" max="6" placeholder="Max Seats" value={newMaxSeats} onChange={(e) => setNewMaxSeats(e.target.value)} />
                    )}
                    <input className={!PACKAGE_PRESETS[newType].isJob ? 'span-2' : ''} placeholder="Expected cases or role details..." value={newDesc} onChange={(e) => setNewDesc(e.target.value)} />
                  </div>
                  {!PACKAGE_PRESETS[newType].isJob && !PACKAGE_PRESETS[newType].isRental && (
                    <label className="inline-check">
                      <input type="checkbox" checked={newAutoHide} onChange={(e) => setNewAutoHide(e.target.checked)} />
                      <span>Auto-hide this batch from the public list once the scheduled date is over</span>
                    </label>
                  )}
                  {PACKAGE_PRESETS[newType].isRental && (
                    <div className="form-stack">
                      <label className="input-group" style={{ maxWidth: 260 }}>
                        <span>Sterilization Turnaround Buffer (mins)</span>
                        <input type="number" min="15" max="90" step="5" value={rentalBuffer} onChange={(e) => setRentalBuffer(e.target.value)} />
                      </label>
                      <div>
                        <label className="field-label">What’s Included in This Slot Rent?</label>
                        <div className="chip-wrap" style={{ marginTop: 6 }}>
                          {RENTAL_INCLUSIONS.map((inc) => (
                            <button type="button" key={inc} className={`chip ${rentalIncluded.includes(inc) ? 'chip-active' : ''}`} onClick={() => toggleTag(inc, rentalIncluded, setRentalIncluded)}>
                              {inc}
                            </button>
                          ))}
                        </div>
                      </div>
                      <label className="input-group">
                        <span>Host T&amp;Cs &amp; Responsibility Split (editable)</span>
                        <textarea rows="5" value={rentalTerms} onChange={(e) => setRentalTerms(e.target.value)} />
                      </label>
                    </div>
                  )}

                  {PACKAGE_PRESETS[newType].isJob ? (
                    <div className="assisted-toggle-box">
                      <label className="inline-check">
                        <input type="checkbox" checked={wantAssisted} onChange={(e) => setWantAssisted(e.target.checked)} />
                        <span><strong>Optional:</strong> Request Assisted Hiring (pre-screened KSDC-verified candidates via WhatsApp)</span>
                      </label>
                      {wantAssisted && (
                        <select value={assistedPlan} onChange={(e) => setAssistedPlan(e.target.value)}>
                          <option value="hire_3500">Pay-on-Hire Placement — ₹3,500 (₹0 upfront)</option>
                          <option value="shortlist_999">Curated Shortlist — ₹999 (3–5 screened profiles)</option>
                        </select>
                      )}
                    </div>
                  ) : PACKAGE_PRESETS[newType].isRental ? (
                    <p className="muted small">Registered BDS/MDS doctors only. Zero pilot commission — host contact unlocks when you accept a request in Applicant Inbox.</p>
                  ) : (
                    <>
                      <label className="field-label">Highlight Case Mix</label>
                      <div className="chip-wrap">
                        {EQUIPMENT_OPTIONS.map((tag) => (
                          <button type="button" key={tag} className={`chip ${newCaseTags.includes(tag) ? 'chip-active' : ''}`} onClick={() => toggleTag(tag, newCaseTags, setNewCaseTags)}>
                            {tag}
                          </button>
                        ))}
                      </div>
                    </>
                  )}

                  <button type="submit" className="btn-primary"><IconPlus size={15} /> Publish Now</button>
                </form>
              </div>

              {myListings.length > 0 && (
                <div className="panel-card form-stack">
                  <h3>My Published Listings &amp; Payouts</h3>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr><th>Listing</th><th>Dates</th><th>Candidate Fee</th><th>Your Payout</th><th>Confirmed Seats</th><th>Applicants</th><th>Status</th></tr>
                      </thead>
                      <tbody>
                        {myListings.map((l) => {
                          const isJob = l.listing_type.startsWith('job_');
                          const isRental = l.listing_type === 'chair_rental';
                          const confirmed = seatCounts[l.id] || 0;
                          const appCount = applicants.filter((a) => a.listing_id === l.id && a.status !== 'cancelled').length;
                          return (
                            <tr key={l.id}>
                              <td><strong>{l.title}</strong></td>
                              <td className="small muted">{l.schedule_dates || 'TBA'}</td>
                              <td>{isJob ? 'Free' : isRental ? formatRentalRate(l.rental_meta) : formatINR(l.student_fee)}</td>
                              <td className="fee-strong">{isJob ? 'Free Listing' : isRental ? 'Direct Rent (0% Fee)' : formatINR(l.clinic_payout)}</td>
                              <td>{isJob || isRental ? '—' : `${confirmed} / ${l.max_seats || 4}`}</td>
                              <td>
                                <button type="button" className="btn-link" onClick={() => { setListingFilter(l.id); setClinicTab('inbox'); }}>
                                  {appCount} view
                                </button>
                              </td>
                              <td>
                                <div className="badge-row">
                                  {isBatchExpired(l) && l.status === 'open' ? (
                                    <span className="status-pill status-cancelled">Expired</span>
                                  ) : (
                                    <span className={`status-pill status-${l.status === 'open' ? 'approved' : 'pending'}`}>{l.status}</span>
                                  )}
                                  {!isJob && !isRental && (
                                    <button type="button" className="btn-link small" onClick={() => openReschedule(l)}>
                                      Reschedule
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {rescheduleRow && (
        <div className="modal-backdrop" onClick={() => setRescheduleRow(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2>Reschedule Batch</h2>
              <button className="icon-close" onClick={() => setRescheduleRow(null)}><IconX size={18} /></button>
            </div>
            <p className="muted small" style={{ marginBottom: 12 }}>
              <strong>{rescheduleRow.title}</strong> — pick a new upcoming date to show it on the Cohorts list again.
            </p>
            <form onSubmit={handleSaveReschedule} className="form-stack">
              <div className="form-grid-2">
                <label className="input-group">
                  <span>New Start Date *</span>
                  <input
                    type="date"
                    min={getLocalTodayIso()}
                    value={reschedStart}
                    onChange={(e) => {
                      const val = e.target.value;
                      setReschedStart(val);
                      setReschedEnd(computeBatchEndDate(val, rescheduleRow.duration_days || 2));
                    }}
                    required
                  />
                </label>
                <label className="input-group">
                  <span>New End Date</span>
                  <input type="date" min={reschedStart || getLocalTodayIso()} value={reschedEnd} onChange={(e) => setReschedEnd(e.target.value)} />
                </label>
              </div>
              <input placeholder="Timings (optional, e.g. 10 AM – 2 PM)" value={reschedTimings} onChange={(e) => setReschedTimings(e.target.value)} />
              <label className="inline-check">
                <input type="checkbox" checked={reschedAutoHide} onChange={(e) => setReschedAutoHide(e.target.checked)} />
                <span>Auto-hide once start date passes</span>
              </label>
              <button type="submit" className="btn-primary btn-block">Save New Date &amp; Set Live</button>
            </form>
          </div>
        </div>
      )}

      {mouBooking && (
        <div className="modal-backdrop" onClick={() => setMouBooking(null)}>
          <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head no-print">
              <h2>Chair-Rental Agreement Slip (MoU)</h2>
              <button className="icon-close" onClick={() => setMouBooking(null)}><IconX size={18} /></button>
            </div>
            <div className="printable-area">
              <div className="doc-header">
                <div>
                  <span className="doc-kicker">{APP_NAME} · Temporary Chair-Use Slip</span>
                  <h3>{myClinic?.clinic_name}{myClinic?.branch_label ? ` — ${myClinic.branch_label}` : ''}</h3>
                </div>
                <div className="doc-meta">Status: {mouBooking.status}<br />Ref: #{String(mouBooking.id || '').slice(0, 8)}</div>
              </div>
              <table className="doc-table" style={{ marginBottom: 12 }}>
                <tbody>
                  <tr>
                    <td><strong>Visiting Doctor:</strong> {mouBooking.profiles?.full_name || '—'}</td>
                    <td><strong>Reg. No.:</strong> {mouBooking.profiles?.reg_number || '—'}</td>
                  </tr>
                  <tr>
                    <td><strong>Listing:</strong> {mouBooking.listing?.title || 'Off-Peak Chair'}</td>
                    <td><strong>Fixed Slot Rent:</strong> {formatRentalRate(mouBooking.listing?.rental_meta)}</td>
                  </tr>
                  <tr>
                    <td colSpan="2"><strong>Request Details:</strong> {mouBooking.note || '—'}</td>
                  </tr>
                  <tr>
                    <td colSpan="2"><strong>Included:</strong> {(mouBooking.listing?.rental_meta?.included || []).join(', ') || 'As agreed'}</td>
                  </tr>
                </tbody>
              </table>
              <pre className="terms-preview-box" style={{ background: '#f8fafc', color: '#0f172a' }}>{mouBooking.listing?.rental_meta?.terms || DEFAULT_RENTAL_TERMS}</pre>
              <div className="doc-sign-row" style={{ marginTop: 24 }}>
                <div>Host Clinic Sign &amp; Seal<br />___________________________</div>
                <div>Visiting Clinician Sign &amp; Reg No.<br />___________________________</div>
              </div>
            </div>
            <div className="modal-actions no-print">
              <button className="btn-primary" onClick={() => window.print()}><IconPrinter size={15} /> Print / Save PDF</button>
              <button className="btn-ghost" onClick={() => setMouBooking(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}