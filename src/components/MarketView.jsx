import { useMemo, useState } from 'react';
import { supabase } from '../supabaseClient';
import {
  MARKET_CATEGORIES,
  buildWhatsAppUrl,
  formatINR,
  normalizePhone,
  safeHttpUrl,
} from '../config';
import { EXAMPLE_MARKETPLACE } from '../data/contentData';
import {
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

  const liveItems = items || [];
  const source = liveItems.length > 0 ? liveItems : showSamples ? EXAMPLE_MARKETPLACE : [];
  const usingSamples = liveItems.length === 0 && showSamples;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return source.filter((m) => {
      if (typeFilter !== 'all' && m.item_type !== typeFilter) return false;
      if (catFilter && m.category !== catFilter) return false;
      if (q) {
        const hit =
          m.title?.toLowerCase().includes(q) ||
          m.area?.toLowerCase().includes(q) ||
          m.city?.toLowerCase().includes(q) ||
          m.category?.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [source, typeFilter, catFilter, query]);

  async function handlePost(e) {
    e.preventDefault();
    if (!v2Ready || !supabase) {
      notify('Run supabase_migration_v2.sql in Supabase SQL Editor first to enable Marketplace posts.', 'error');
      return;
    }
    const cleanImg = imageUrl.trim() ? safeHttpUrl(imageUrl.trim()) : null;
    if (imageUrl.trim() && !cleanImg) {
      notify('Image URL must start with https:// or http://', 'error');
      return;
    }
    setSubmitting(true);
    const { error } = await supabase.from('marketplace_items').insert([
      {
        seller_id: user?.id || null,
        seller_name: sellerName.trim(),
        seller_phone: normalizePhone(phone),
        item_type: itemType,
        category,
        title: title.trim(),
        description: desc.trim(),
        price: Number(price || 0),
        condition,
        area: area.trim(),
        city: city.trim() || 'Bengaluru',
        image_url: cleanImg,
        status: 'open',
      },
    ]);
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

  return (
    <div className="section-stack">
      <div className="view-hero-bar">
        <div>
          <h2 className="view-title">Used Equipment &amp; Clinic Space Board</h2>
          <p className="muted">Direct dentist-to-dentist buying, selling &amp; clinic leases — zero listing commission.</p>
        </div>
        <button className="btn-primary btn-sm" onClick={() => setShowPost(true)}>
          <IconPlus size={15} /> Post Listing
        </button>
      </div>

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

      <div className="card-grid">
        {filtered.length === 0 ? (
          <div className="empty-card">
            <IconShoppingBag size={28} className="empty-icon" />
            <h3>No equipment or space listings match</h3>
            <p className="muted">Be the first to list spare handpieces, RVG sensors, chairs, or clinic rooms.</p>
            <button className="btn-primary" onClick={() => setShowPost(true)}>Post Free Listing</button>
          </div>
        ) : (
          filtered.map((m) => {
            const safeImg = safeHttpUrl(m.image_url);
            const waUrl = m.seller_phone
              ? buildWhatsAppUrl(m.seller_phone, `Hi ${m.seller_name}, I saw "${m.title}" on Dental Guru Guide (${m.area}). Is it still available?`)
              : null;
            return (
              <article key={m.id} className={`card listing-card ${m.isDemo ? 'demo-card' : ''}`}>
                {safeImg && (
                  <div className="mkt-img-wrap">
                    <img src={safeImg} alt={m.title} loading="lazy" />
                  </div>
                )}
                <div className="listing-top">
                  <div className="badge-row">
                    <span className={`badge ${m.item_type === 'rent' ? 'badge-indigo' : m.item_type === 'buy' ? 'badge-blue' : 'badge-teal'}`}>
                      {m.item_type === 'rent' ? 'For Rent' : m.item_type === 'buy' ? 'Wanted' : 'For Sale'}
                    </span>
                    {m.isDemo && <span className="badge badge-sample">Example Preview</span>}
                  </div>
                  <span className="price">{m.price > 0 ? `${formatINR(m.price)}${m.item_type === 'rent' ? '/mo' : ''}` : 'Ask Price'}</span>
                </div>
                <h3>{m.title}</h3>
                <p className="meta-line">
                  <IconMapPin size={14} /> {m.area}, {m.city || 'Bengaluru'} · {m.condition}
                </p>
                <p className="desc">{m.description}</p>
                <span className="mini-tag" style={{ alignSelf: 'flex-start' }}>{m.category}</span>
                {m.isDemo ? (
                  <button className="btn-ghost btn-block" disabled>Sample Listing</button>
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
                <input placeholder="Area (e.g. HSR Layout)" value={area} onChange={(e) => setArea(e.target.value)} required />
                <input placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} required />
              </div>
              <div className="form-grid-2">
                <input placeholder="Your Name" value={sellerName} onChange={(e) => setSellerName(e.target.value)} required />
                <input type="tel" placeholder="WhatsApp Number" value={phone} onChange={(e) => setPhone(e.target.value)} required />
              </div>
              <input type="url" placeholder="Optional Photo URL (https://...)" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} />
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
