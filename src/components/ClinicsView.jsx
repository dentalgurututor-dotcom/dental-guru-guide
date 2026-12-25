import { useEffect, useMemo, useState } from 'react';
import { EQUIPMENT_OPTIONS, safeHttpUrl } from '../config';
import { EXAMPLE_CLINICS } from '../data/contentData';
import { useDebounce } from '../utils/useDebounce';
import { IconBuilding, IconChair, IconCheckCircle, IconExternalLink, IconMapPin, IconRefresh, IconSearch } from './Icons';
import { PaginationBar, SectionBanner, SkeletonCardGrid } from './UiPrimitives';

export default function ClinicsView({ clinics, listings, loading, showSamples, onToggleSamples, geoQuery, onGeoQuery, onRefresh, onJumpToSlots, onAddClinic }) {
  const [selectedTag, setSelectedTag] = useState('');
  const [filterMode, setFilterMode] = useState('all');
  const [zoneFilter, setZoneFilter] = useState('All');
  const [chairFilter, setChairFilter] = useState('any');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 8;

  const debouncedQuery = useDebounce(geoQuery, 300);
  const source = clinics.length > 0 ? clinics : showSamples ? EXAMPLE_CLINICS : [];
  const usingSamples = clinics.length === 0 && showSamples;

  const zones = useMemo(() => {
    const map = {};
    source.forEach((c) => {
      const z = (c.area || 'Other').trim();
      map[z] = (map[z] || 0) + 1;
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [source]);

  const filtered = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    return source.filter((c) => {
      if (zoneFilter !== 'All' && (c.area || '').trim() !== zoneFilter) return false;
      if (filterMode === 'observers' && !c.accepts_observers) return false;
      if (filterMode === 'verified' && !c.is_verified) return false;
      if (chairFilter === '1-2' && (c.num_chairs || 1) > 2) return false;
      if (chairFilter === '3+' && (c.num_chairs || 1) < 3) return false;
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
  }, [source, zoneFilter, filterMode, chairFilter, selectedTag, debouncedQuery]);

  useEffect(() => { setPage(1); }, [debouncedQuery, zoneFilter, filterMode, chairFilter, selectedTag]);
  const paged = useMemo(() => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [filtered, page]);

  return (
    <div className="section-stack tone-scope-sage">
      <SectionBanner
        accent="sage"
        motif="grid"
        kicker="Opt-In Practice Atlas"
        title="Verified Opt-In Clinic Directory"
        subtitle="Explore multi-chair Bengaluru practices by zone, chair setup & equipment — zero scraped phonebooks."
        actions={<button className="btn-banner-primary btn-sm" onClick={onAddClinic}>Register Your Clinic</button>}
      />

      {zones.length > 0 && (
        <div className="zone-strip">
          <button type="button" className={`zone-pill ${zoneFilter === 'All' ? 'active' : ''}`} onClick={() => setZoneFilter('All')}>
            <strong>All Zones</strong><span className="tabular">{source.length}</span>
          </button>
          {zones.map(([name, count]) => (
            <button key={name} type="button" className={`zone-pill ${zoneFilter === name ? 'active' : ''}`} onClick={() => setZoneFilter(zoneFilter === name ? 'All' : name)}>
              <strong>{name}</strong><span className="tabular">{count}</span>
            </button>
          ))}
        </div>
      )}

      <div className="filter-panel">
        <div className="search-row">
          <div className="search-input-wrap">
            <IconSearch size={16} />
            <input type="search" placeholder="Search area, pin code, or clinic name..." value={geoQuery} onChange={(e) => onGeoQuery(e.target.value)} />
          </div>
          <select className="compact-select" value={chairFilter} onChange={(e) => setChairFilter(e.target.value)}>
            <option value="any">Any Chair Count</option>
            <option value="1-2">1–2 Chairs</option>
            <option value="3+">3+ Chairs</option>
          </select>
          <select className="compact-select" value={filterMode} onChange={(e) => setFilterMode(e.target.value)}>
            <option value="all">All Clinics</option>
            <option value="observers">Hosts Observers</option>
            <option value="verified">Verified Only</option>
          </select>
          <button className="btn-ghost" onClick={onRefresh} disabled={loading}><IconRefresh size={15} /></button>
        </div>

        <div className="chip-scroll">
          <button className={`chip ${selectedTag === '' ? 'chip-active' : ''}`} onClick={() => setSelectedTag('')}>All Equipment</button>
          {EQUIPMENT_OPTIONS.map((tag) => (
            <button key={tag} className={`chip ${selectedTag === tag ? 'chip-active' : ''}`} onClick={() => setSelectedTag(selectedTag === tag ? '' : tag)}>{tag}</button>
          ))}
        </div>
      </div>

      {usingSamples && (
        <div className="banner banner-info banner-flex">
          <span><strong>Example Preview:</strong> Sample clinic profiles shown until live practices opt in.</span>
          <button className="btn-link" onClick={onToggleSamples}>Hide samples</button>
        </div>
      )}

      {loading && clinics.length === 0 ? (
        <SkeletonCardGrid count={4} />
      ) : filtered.length === 0 ? (
        <div className="empty-card">
          <IconBuilding size={28} className="empty-icon" />
          <h3>No clinics match this filter</h3>
          <p className="muted">Opt your clinic in to host small-batch cohorts or recruit locally.</p>
          <button className="btn-primary" onClick={onAddClinic}>Add Clinic</button>
        </div>
      ) : (
        <div className="clinic-blueprint-grid">
          {paged.map((c) => {
            const count = c.isDemo ? 0 : listings.filter((l) => l.clinic_id === c.id).length;
            const mapsHref = safeHttpUrl(c.google_maps_url);
            const chairs = Math.min(8, Math.max(1, Number(c.num_chairs || 1)));
            return (
              <article key={c.id} className={`clinic-blueprint-card ${c.isDemo ? 'demo-card' : ''}`}>
                <div className="blueprint-band">
                  <div className="chair-cluster" title={`${c.num_chairs || 1} dental chairs`}>
                    {Array.from({ length: Math.min(5, chairs) }).map((_, i) => (
                      <span key={i} className="chair-pip"><IconChair size={13} /></span>
                    ))}
                    <span className="chair-count-label tabular">{c.num_chairs || 1} Chair{chairs === 1 ? '' : 's'}</span>
                  </div>
                  {c.isDemo ? (
                    <span className="badge badge-sample">Sample</span>
                  ) : (
                    <span className={`badge ${c.is_verified ? 'badge-teal' : 'badge-neutral'}`}>{c.is_verified ? 'Verified Opt-In' : 'Pending Review'}</span>
                  )}
                </div>
                <div className="blueprint-body">
                  <h3>{c.clinic_name}{c.is_verified && <span className="verified-inline"><IconCheckCircle size={14} /></span>}</h3>
                  <p className="meta-line"><IconMapPin size={14} /> {c.area} ({c.pincode})</p>
                  <p className="desc">{c.address}</p>
                  {(c.equipment_tags || []).length > 0 && (
                    <div className="tag-row">{c.equipment_tags.map((t) => <span key={t} className="mini-tag">{t}</span>)}</div>
                  )}
                  <div className="card-footer-row">
                    <button className="btn-primary btn-sm" disabled={c.isDemo} onClick={() => onJumpToSlots(c.clinic_name)}>
                      {c.isDemo ? 'Sample Profile' : `${count} Open Slot${count === 1 ? '' : 's'}`}
                    </button>
                    {mapsHref && <a className="btn-ghost btn-sm" href={mapsHref} target="_blank" rel="noopener noreferrer">Maps <IconExternalLink size={13} /></a>}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
      <PaginationBar page={page} totalItems={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
    </div>
  );
}
