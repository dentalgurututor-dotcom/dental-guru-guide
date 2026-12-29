import { useEffect, useMemo, useState } from 'react';
import { useDebounce } from '../utils/useDebounce';
import { useBookmarks } from '../utils/useBookmarks';
import { checkRateLimit, isMissingColumnError } from '../utils/appUtils';
import { convertFileToWebP } from '../utils/imageWebp';
import { HowItWorksStrip, PaginationBar, SectionBanner, SkeletonCardGrid } from './UiPrimitives';
import AreaAutocomplete from './AreaAutocomplete';
import { matchesLocationSearch, resolveCanonicalArea } from '../utils/locations';
import { supabase } from '../supabaseClient';
import {
  MARKET_CATEGORIES,
  buildWhatsAppUrl,
  formatINR,
  getBannerSrc,
  normalizePhone,
  safeImageSrc,
} from '../config';
import { EXAMPLE_MARKETPLACE } from '../data/contentData';
import {
  IconBookmark,
  IconMapPin,
  IconMessageCircle,
  IconPlus,
  IconSearch,
  IconShoppingBag,
  IconX,
} from './Icons';

export default function MarketView({
  user,
  items,
  loading,
  v2Ready,
  showSamples,
  onToggleSamples,
  onRefresh,
  notify,
}) {
  const [typeFilter, setTypeFilter] = useState('all');
  const [catFilter, setCatFilter] = useState('');
  const [query, setQuery] = useState('');
  const [showPost, setShowPost] = useState(false);
  const [previewItem, setPreviewItem] = useState(null);
  const bookmarks = useBookmarks('market', user?.id);

  const [itemType, setItemType] = useState('sell');
  const [category, setCategory] = useState(MARKET_CATEGORIES[0]);
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [condition, setCondition] = useState('Good');
  const [area, setArea] = useState(user?.area || '');
  const [city, setCity] = useState('Bengaluru');
  const [phone, setPhone] = useState(user?.phone || '');
  const [sellerName, setSellerName] = useState(user?.full_name || '');
  const [desc, setDesc] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [compressingImg, setCompressingImg] = useState(false);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 9;
  const debouncedQuery = useDebounce(query, 300);

  const liveItems = items || [];
  const source = liveItems.length > 0 ? liveItems : showSamples ? EXAMPLE_MARKETPLACE : [];
  const usingSamples = liveItems.length === 0 && showSamples;

  const filtered = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    return source.filter((m) => {
      if (typeFilter !== 'all' && m.item_type !== typeFilter) return false;
      if (catFilter && m.category !== catFilter) return false;
      if (q && !matchesLocationSearch(q, { area: m.area, name: m.city, title: `${m.title || ''} ${m.category || ''}` })) return false;
      return true;
    });
  }, [source, typeFilter, catFilter, debouncedQuery]);

  useEffect(() => { setPage(1); }, [debouncedQuery, typeFilter, catFilter]);
  const paged = useMemo(() => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [filtered, page]);

  async function handlePost(e) {
    e.preventDefault();
    if (!v2Ready || !supabase) {
      notify('Run supabase_migration_v2.sql in Supabase SQL Editor first to enable Marketplace posts.', 'error');
      return;
    }
    const rl = checkRateLimit('market_post', 5, 60000);
    if (!rl.allowed) {
      notify(`Please wait ${rl.retryAfterSec}s before posting again.`, 'error');
      return;
    }
    const cleanImg = imageUrl.trim() ? safeImageSrc(imageUrl.trim()) : null;
    if (imageUrl.trim() && !cleanImg) {
      notify('Use a valid https:// URL or upload a photo to auto-convert to WebP.', 'error');
      return;
    }
    setSubmitting(true);
    const rArea = resolveCanonicalArea(area);
    const mktRow = {
      seller_id: user?.id || null,
      seller_name: sellerName.trim(),
      seller_phone: normalizePhone(phone),
      item_type: itemType,
      category,
      title: title.trim(),
      description: desc.trim(),
      price: Number(price || 0),
      condition,
      area: rArea.area,
      area_key: rArea.canonicalKey,
      city: city.trim() || 'Bengaluru',
      image_url: cleanImg,
      status: 'open',
    };
    let { error } = await supabase.from('marketplace_items').insert([mktRow]);
    if (error && isMissingColumnError(error, 'area_key')) {
      const { area_key, ...legacyMkt } = mktRow;
      ({ error } = await supabase.from('marketplace_items').insert([legacyMkt]));
    }
    setSubmitting(false);
    if (error) {
      notify(`Could not post listing: ${error.message}`, 'error');
      return;
    }
    setShowPost(false);
    setTitle('');
    setPrice('');
    setDesc('');
    setImageUrl('');
    notify('Marketplace listing published!');
    onRefresh();
  }

  async function handlePhotoUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressingImg(true);
    try {
      const res = await convertFileToWebP(file);
      setImageUrl(res.dataUrl);
      notify(`Photo converted to WebP (${Math.round(res.bytes / 1024)} KB).`);
    } catch (err) {
      notify(err.message || 'Could not compress photo.', 'error');
    } finally {
      setCompressingImg(false);
    }
  }

  return (
    <div className="section-stack">
      <SectionBanner
        accent="slate"
        illustration={getBannerSrc('market')}
        illustrationAlt="Used dental chair, autoclave and RVG sensor equipment exchange"
        kicker="Equipment Exchange"
        title="Used Equipment & Clinic Space Board"
        subtitle="Direct dentist-to-dentist chairs, autoclaves, RVG sensors & clinic leases — zero listing commission."
        actions={<button className="btn-banner-primary btn-sm" onClick={() => setShowPost(true)}><IconPlus size={15} /> Post Listing</button>}
      />

      <HowItWorksStrip
        steps={[
          'Browse used chairs, autoclaves, RVGs or full clinic rooms by Bengaluru area.',
          'Upload a listing free — phone photos auto-compress to lightweight WebP.',
          'Message the seller directly on WhatsApp with zero commission.',
        ]}
      />

      {!v2Ready && (
        <div className="banner banner-warn">
          <strong>Database migration pending:</strong> Run <code>supabase_migration_v2.sql</code> in Supabase SQL Editor to enable live Marketplace listings.
        </div>
      )}

      <div className="filter-panel">
        <div className="search-row">
          <div className="search-input-wrap">
            <IconSearch size={16} />
            <input
              type="search"
              placeholder="Search chairs, RVG, autoclave, HSR, Koramangala..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select className="compact-select" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="all">All Types</option>
            <option value="sell">For Sale</option>
            <option value="rent">For Rent / Lease</option>
            <option value="buy">Wanted to Buy</option>
          </select>
        </div>

        <div className="chip-scroll">
          <button className={`chip ${catFilter === '' ? 'chip-active' : ''}`} onClick={() => setCatFilter('')}>
            All Categories
          </button>
          {MARKET_CATEGORIES.map((c) => (
            <button
              key={c}
              className={`chip ${catFilter === c ? 'chip-active' : ''}`}
              onClick={() => setCatFilter(catFilter === c ? '' : c)}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {usingSamples && (
        <div className="banner banner-info banner-flex">
          <span><strong>Example Preview Mode:</strong> Sample cards shown until real dentists list items.</span>
          <button className="btn-link" onClick={onToggleSamples}>Hide samples</button>
        </div>
      )}

      {loading && liveItems.length === 0 ? (
        <SkeletonCardGrid count={4} />
      ) : (
      <div className="card-grid">
        {filtered.length === 0 ? (
          <div className="empty-card">
            <IconShoppingBag size={28} className="empty-icon" />
            <h3>No equipment or space listings match</h3>
            <p className="muted">Be the first to list spare handpieces, RVG sensors, chairs, or clinic rooms.</p>
            <button className="btn-primary" onClick={() => setShowPost(true)}>Post Free Listing</button>
          </div>
        ) : (
          paged.map((m) => {
            const safeImg = safeImageSrc(m.image_url);
            const waUrl = m.seller_phone
              ? buildWhatsAppUrl(m.seller_phone, `Hi ${m.seller_name}, I saw "${m.title}" on Dental Guru Guide (${m.area}). Is it still available?`)
              : null;
            return (
              <article key={m.id} className={`card listing-card ${m.isDemo ? 'demo-card' : ''}`}>
                {safeImg && (
                  <div className="mkt-img-wrap">
                    <img src={safeImg} alt={m.title} loading="lazy" decoding="async" width="400" height="250" />
                  </div>
                )}
                <div className="listing-top">
                  <div className="badge-row">
                    <span className={`badge ${m.item_type === 'rent' ? 'badge-indigo' : m.item_type === 'buy' ? 'badge-blue' : 'badge-teal'}`}>
                      {m.item_type === 'rent' ? 'For Rent' : m.item_type === 'buy' ? 'Wanted' : 'For Sale'}
                    </span>
                    {m.isDemo && <span className="badge badge-sample">Example Preview</span>}
                  </div>
                  <div className="badge-row">
                    <span className="price tabular">{m.price > 0 ? `${formatINR(m.price)}${m.item_type === 'rent' ? '/mo' : ''}` : 'Ask Price'}</span>
                    <button type="button" className={`icon-bookmark-btn ${bookmarks.isSaved(m.id) ? 'saved' : ''}`} onClick={() => bookmarks.toggle(m.id)} title="Save item">
                      <IconBookmark size={15} filled={bookmarks.isSaved(m.id)} />
                    </button>
                  </div>
                </div>
                <h3>{m.title}</h3>
                <p className="meta-line">
                  <IconMapPin size={14} /> {resolveCanonicalArea(m.area).area}, {m.city || 'Bengaluru'} · {m.condition}
                </p>
                <p className="desc">{m.description}</p>
                <span className="mini-tag" style={{ alignSelf: 'flex-start' }}>{m.category}</span>
                {m.isDemo ? (
                  <button className="btn-ghost btn-block" onClick={() => setPreviewItem(m)}>Inspect Details</button>
                ) : waUrl ? (
                  <a className="btn-primary btn-block" href={waUrl} target="_blank" rel="noopener noreferrer">
                    <IconMessageCircle size={15} /> WhatsApp Seller
                  </a>
                ) : (
                  <button className="btn-ghost btn-block" disabled>No WhatsApp</button>
                )}
              </article>
            );
          })
        )}
      </div>
      )}
      <PaginationBar page={page} totalItems={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} />

      {previewItem && (
        <div className="modal-backdrop" onClick={() => setPreviewItem(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2>{previewItem.title}</h2>
              <button className="icon-close" onClick={() => setPreviewItem(null)}><IconX size={18} /></button>
            </div>
            <div className="form-stack">
              <div className="badge-row">
                <span className="badge badge-teal">{previewItem.category}</span>
                <span className="badge badge-neutral">{previewItem.condition}</span>
                {previewItem.isDemo && <span className="badge badge-sample">Example Preview</span>}
              </div>
              <div className="price tabular" style={{ fontSize: '1.3rem' }}>
                {previewItem.price > 0 ? `${formatINR(previewItem.price)}${previewItem.item_type === 'rent' ? '/mo' : ''}` : 'Ask Price'}
              </div>
              <p className="meta-line"><IconMapPin size={14} /> {resolveCanonicalArea(previewItem.area).area}, {previewItem.city || 'Bengaluru'}</p>
              <p className="desc">{previewItem.description}</p>
              <button className="btn-ghost btn-block" onClick={() => setPreviewItem(null)}>Close Preview</button>
            </div>
          </div>
        </div>
      )}

      {showPost && (
        <div className="modal-backdrop" onClick={() => setShowPost(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2>Post Equipment or Space</h2>
              <button className="icon-close" onClick={() => setShowPost(false)}><IconX size={18} /></button>
            </div>
            <form onSubmit={handlePost} className="form-stack">
              <div className="form-grid-2">
                <select value={itemType} onChange={(e) => setItemType(e.target.value)}>
                  <option value="sell">For Sale</option>
                  <option value="rent">For Rent / Lease</option>
                  <option value="buy">Wanted to Buy</option>
                </select>
                <select value={category} onChange={(e) => setCategory(e.target.value)}>
                  {MARKET_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                </select>
              </div>
              <input placeholder="Title (e.g. Woodpecker Scaler — lightly used)" value={title} onChange={(e) => setTitle(e.target.value)} required />
              <div className="form-grid-2">
                <input type="number" min="0" placeholder={itemType === 'rent' ? 'Rent ₹/month' : 'Price ₹'} value={price} onChange={(e) => setPrice(e.target.value)} required />
                <select value={condition} onChange={(e) => setCondition(e.target.value)}>
                  <option>Like New</option>
                  <option>Lightly Used</option>
                  <option>Good</option>
                  <option>Needs Servicing</option>
                  <option>Ready to Move</option>
                </select>
              </div>
              <div className="form-grid-2">
                <AreaAutocomplete value={area} onChange={setArea} placeholder="Area (e.g. HSR Layout)" required />
                <input placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} required />
              </div>
              <div className="form-grid-2">
                <input placeholder="Your Name" value={sellerName} onChange={(e) => setSellerName(e.target.value)} required />
                <input type="tel" placeholder="WhatsApp Number" value={phone} onChange={(e) => setPhone(e.target.value)} required />
              </div>
              <div className="form-stack">
                <input type="text" placeholder="Optional Photo URL (https://...) or upload below" value={imageUrl.startsWith('data:image/webp') ? 'WebP photo attached' : imageUrl} onChange={(e) => setImageUrl(e.target.value)} readOnly={imageUrl.startsWith('data:image/webp')} />
                <div className="btn-group">
                  <label className="btn-ghost btn-sm" style={{ cursor: 'pointer' }}>
                    {compressingImg ? 'Compressing...' : 'Upload Photo (Auto WebP)'}
                    <input type="file" accept="image/*" onChange={handlePhotoUpload} hidden disabled={compressingImg} />
                  </label>
                  {imageUrl && (
                    <button type="button" className="btn-link" onClick={() => setImageUrl('')}>Clear photo</button>
                  )}
                </div>
              </div>
              <textarea rows="3" placeholder="Brand, purchase year, warranty, included accessories, pickup notes..." value={desc} onChange={(e) => setDesc(e.target.value)} required />
              <button type="submit" className="btn-primary btn-block" disabled={submitting}>
                {submitting ? 'Publishing...' : 'Publish Listing (Free)'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
