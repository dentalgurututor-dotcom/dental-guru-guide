import { useEffect, useMemo, useState } from 'react';
import { useDebounce } from '../utils/useDebounce';
import { PaginationBar, SkeletonCardGrid } from './UiPrimitives';
import { EQUIPMENT_OPTIONS, safeHttpUrl } from '../config';
import { EXAMPLE_CLINICS } from '../data/contentData';
import {
  IconBuilding,
  IconCheckCircle,
  IconExternalLink,
  IconMapPin,
  IconRefresh,
  IconSearch,
} from './Icons';

export default function ClinicsView({
  clinics,
  listings,
  loading,
  showSamples,
  onToggleSamples,
  geoQuery,
  onGeoQuery,
  onRefresh,
  onJumpToSlots,
  onAddClinic,
}) {
  const [selectedTag, setSelectedTag] = useState('');
  const [filterMode, setFilterMode] = useState('all');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 9;
  const debouncedQuery = useDebounce(geoQuery, 300);

  const source = clinics.length > 0 ? clinics : showSamples ? EXAMPLE_CLINICS : [];
  const usingSamples = clinics.length === 0 && showSamples;

  const filtered = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    return source.filter((c) => {
      if (filterMode === 'observers' && !c.accepts_observers) return false;
      if (filterMode === 'verified' && !c.is_verified) return false;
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
  }, [source, filterMode, selectedTag, debouncedQuery]);

  useEffect(() => { setPage(1); }, [debouncedQuery, filterMode, selectedTag]);
  const paged = useMemo(() => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [filtered, page]);

  return (
    <div className="section-stack">
      <div className="view-hero-bar">
        <div>
          <h2 className="view-title">Verified Opt-In Clinic Directory</h2>
          <p className="muted">Opt-in multi-chair practices showing verified equipment tags — zero scraped phonebooks.</p>
        </div>
        <button className="btn-primary btn-sm" onClick={onAddClinic}>
          Register Your Clinic
        </button>
      </div>

      <div className="filter-panel">
        <div className="search-row">
          <div className="search-input-wrap">
            <IconSearch size={16} />
            <input
              type="search"
              placeholder="Search area, pin code, or clinic name..."
              value={geoQuery}
              onChange={(e) => onGeoQuery(e.target.value)}
            />
          </div>
          <select className="compact-select" value={filterMode} onChange={(e) => setFilterMode(e.target.value)}>
            <option value="all">All Clinics</option>
            <option value="observers">Hosts Observers</option>
            <option value="verified">Verified Only</option>
          </select>
          <button className="btn-ghost" onClick={onRefresh} disabled={loading}>
            <IconRefresh size={15} />
          </button>
        </div>

        <div className="chip-scroll">
          <button className={`chip ${selectedTag === '' ? 'chip-active' : ''}`} onClick={() => setSelectedTag('')}>
            All Equipment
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
      </div>

      {usingSamples && (
        <div className="banner banner-info banner-flex">
          <span><strong>Example Preview Mode:</strong> Sample clinic cards shown until live practices opt in.</span>
          <button className="btn-link" onClick={onToggleSamples}>Hide samples</button>
        </div>
      )}

      {loading && clinics.length === 0 ? (
        <SkeletonCardGrid count={4} />
      ) : (
      <div className="card-grid">
        {filtered.length === 0 ? (
          <div className="empty-card">
            <IconBuilding size={28} className="empty-icon" />
            <h3>No clinics match this filter</h3>
            <p className="muted">Opt your clinic in to host small-batch cohorts or recruit locally.</p>
            <button className="btn-primary" onClick={onAddClinic}>Add Clinic</button>
          </div>
        ) : (
          paged.map((c) => {
            const count = c.isDemo ? 0 : listings.filter((l) => l.clinic_id === c.id).length;
            const mapsHref = safeHttpUrl(c.google_maps_url);
            return (
              <article key={c.id} className={`card listing-card ${c.isDemo ? 'demo-card' : ''}`}>
                <div className="listing-top">
                  <div className="badge-row">
                    {c.isDemo ? (
                      <span className="badge badge-sample">Example Preview</span>
                    ) : (
                      <span className={`badge ${c.is_verified ? 'badge-teal' : 'badge-neutral'}`}>
                        {c.is_verified ? 'Verified Opt-In' : 'Pending Review'}
                      </span>
                    )}
                  </div>
                  <span className="muted small">{c.num_chairs || 1} Chairs</span>
                </div>
                <h3>{c.clinic_name}</h3>
                <p className="meta-line">
                  <IconMapPin size={14} /> {c.area} ({c.pincode})
                  {c.is_verified && <span className="verified-inline"><IconCheckCircle size={13} /></span>}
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
                    disabled={c.isDemo}
                    onClick={() => onJumpToSlots(c.clinic_name)}
                  >
                    {c.isDemo ? 'Sample Profile' : `${count} Open Slot${count === 1 ? '' : 's'}`}
                  </button>
                  {mapsHref && (
                    <a className="btn-ghost btn-sm" href={mapsHref} target="_blank" rel="noopener noreferrer">
                      Maps <IconExternalLink size={13} />
                    </a>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>
      )}
      <PaginationBar page={page} totalItems={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
    </div>
  );
}
