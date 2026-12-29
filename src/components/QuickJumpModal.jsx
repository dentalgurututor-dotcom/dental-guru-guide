import { useEffect, useMemo, useRef, useState } from 'react';
import {
  IconAward,
  IconBell,
  IconBrain,
  IconBriefcase,
  IconBuilding,
  IconCalculator,
  IconChair,
  IconClipboardCheck,
  IconFileText,
  IconGraduationCap,
  IconHome,
  IconMessageCircle,
  IconSearch,
  IconShoppingBag,
  IconInbox,
  IconStethoscope,
  IconSyringe,
  IconTooth,
  IconX,
} from './Icons';

export default function QuickJumpModal({ user, onClose, onNavigate }) {
  const [query, setQuery] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const commands = useMemo(() => {
    const base = [
      { id: 'home', label: 'Home Dashboard', group: 'Core', icon: IconHome, tab: 'home' },
      { id: 'cohorts', label: 'Immersion Cohorts & Batches', group: 'Discover', icon: IconStethoscope, tab: 'cohorts' },
      { id: 'jobs', label: 'Open Jobs & Visiting MDS', group: 'Discover', icon: IconBriefcase, tab: 'jobs' },
      { id: 'clinics', label: 'Verified Clinics Directory', group: 'Discover', icon: IconBuilding, tab: 'clinics', sub: 'directory' },
      { id: 'chair_rental', label: 'Off-Peak Chair Rental (0% Fee)', group: 'Discover', icon: IconChair, tab: 'clinics', sub: 'rental' },
      { id: 'calc', label: 'My Clinic Cost Calculator (Not Rent)', group: 'Clinic Ops', icon: IconCalculator, tab: 'tools', sub: 'calc' },
      { id: 'la_dose', label: 'LA & Weight-Based Dose Calc', group: 'Chairside', icon: IconSyringe, tab: 'tools', sub: 'la_dose' },
      { id: 'followup', label: 'Follow-Up & Recall Queue (Local)', group: 'Chairside', icon: IconBell, tab: 'tools', sub: 'followup' },
      { id: 'checklist', label: 'Daily Autoclave & Ops Checklist', group: 'Clinic Ops', icon: IconClipboardCheck, tab: 'tools', sub: 'checklist' },
      { id: 'pack', label: 'Clinic Survival Pack (₹299)', group: 'Clinic Ops', icon: IconFileText, tab: 'tools', sub: 'pack' },
      { id: 'academy', label: 'Assistant Academy (EN / KN / HI)', group: 'Learn', icon: IconGraduationCap, tab: 'learn', sub: 'assistant' },
      { id: 'quiz', label: 'Daily Clinical Drill Quiz', group: 'Learn', icon: IconBrain, tab: 'learn', sub: 'quiz' },
      { id: 'fdi', label: 'FDI Adult Tooth Chart (11–48)', group: 'Learn', icon: IconTooth, tab: 'learn', sub: 'fdi' },
      { id: 'mentor', label: 'Ask a Mentor Q&A', group: 'Learn', icon: IconMessageCircle, tab: 'learn', sub: 'mentor' },
      { id: 'market', label: 'Equipment & Clinic Space Market', group: 'Exchange', icon: IconShoppingBag, tab: 'market' },
    ];
    if (user?.role === 'clinic') {
      base.push({ id: 'my_clinic', label: 'Clinic Applicant Inbox & Payouts', group: 'Account', icon: IconInbox, tab: 'my_clinic' });
    } else if (user) {
      base.push({ id: 'requests', label: 'My Requests & Applications', group: 'Account', icon: IconAward, tab: 'requests' });
    }
    const q = query.trim().toLowerCase();
    if (!q) return base;
    return base.filter((c) => c.label.toLowerCase().includes(q) || c.group.toLowerCase().includes(q));
  }, [query, user]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card cmd-modal" onClick={(e) => e.stopPropagation()}>
        <div className="cmd-search-bar">
          <IconSearch size={17} />
          <input ref={inputRef} placeholder="Jump to tool, page, or dental chart..." value={query} onChange={(e) => setQuery(e.target.value)} />
          <button type="button" className="icon-close" onClick={onClose}><IconX size={16} /></button>
        </div>
        <div className="cmd-list">
          {commands.length === 0 ? (
            <p className="muted small" style={{ padding: '18px 12px', textAlign: 'center' }}>No matching pages.</p>
          ) : (
            commands.map((cmd) => {
              const Icon = cmd.icon;
              return (
                <button
                  key={cmd.id}
                  type="button"
                  className="cmd-item"
                  onClick={() => {
                    onNavigate(cmd.tab, cmd.sub);
                    onClose();
                  }}
                >
                  <span className="cmd-icon"><Icon size={16} /></span>
                  <span className="cmd-label">{cmd.label}</span>
                  <span className="cmd-group">{cmd.group}</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
