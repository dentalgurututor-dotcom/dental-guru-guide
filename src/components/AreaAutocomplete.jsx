import { useMemo, useState } from 'react';
import { findAreaSuggestions, resolveCanonicalArea } from '../utils/locations';

export default function AreaAutocomplete({
  value,
  pincode = '',
  onChange,
  onPickPincode,
  placeholder = 'Area / Locality (e.g. HSR Layout)',
  required = false,
  disabled = false,
  showHint = true,
  className = '',
}) {
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);

  const suggestions = useMemo(() => findAreaSuggestions(value, 6), [value]);
  const preview = useMemo(() => resolveCanonicalArea(value, pincode), [value, pincode]);

  function pickSuggestion(loc) {
    onChange(loc.name);
    if (onPickPincode && loc.primaryPincode) {
      onPickPincode(loc.primaryPincode);
    }
    setOpen(false);
  }

  function handleBlur() {
    window.setTimeout(() => setOpen(false), 120);
    if (value && value.trim()) {
      const resolved = resolveCanonicalArea(value, pincode);
      if (resolved.area && resolved.area !== value) {
        onChange(resolved.area);
      }
      if (onPickPincode && !String(pincode || '').trim() && resolved.primaryPincode) {
        onPickPincode(resolved.primaryPincode);
      }
    }
  }

  function handleKeyDown(e) {
    if (!open || suggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => (i + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => (i - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === 'Enter' && open && suggestions[activeIdx]) {
      e.preventDefault();
      pickSuggestion(suggestions[activeIdx]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  const showCorrectionHint =
    showHint &&
    String(value || '').trim().length >= 3 &&
    preview.changed &&
    preview.area &&
    (preview.method === 'alias' || preview.method === 'fuzzy' || preview.method === 'pincode');

  return (
    <div className={`area-ac-wrap ${className}`}>
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        autoComplete="off"
        onFocus={() => { setOpen(true); setActiveIdx(0); }}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActiveIdx(0);
        }}
        aria-autocomplete="list"
        aria-expanded={open && suggestions.length > 0}
      />

      {open && suggestions.length > 0 && (
        <ul className="area-ac-menu" role="listbox">
          {suggestions.map((loc, idx) => (
            <li key={loc.key}>
              <button
                type="button"
                className={`area-ac-option ${idx === activeIdx ? 'active' : ''}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pickSuggestion(loc);
                }}
              >
                <strong>{loc.name}</strong>
                {loc.primaryPincode && <span className="area-ac-pin tabular">{loc.primaryPincode}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}

      {showCorrectionHint && (
        <div className="area-ac-hint">
          {preview.method === 'fuzzy' ? 'Spell-check: ' : preview.method === 'pincode' ? `Pin ${pincode}: ` : 'Standardized: '}
          <strong>{preview.area}</strong>
        </div>
      )}
    </div>
  );
}
