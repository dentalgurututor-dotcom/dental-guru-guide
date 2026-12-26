// Pure JS Local Anesthetic Max-Dose Reference Calculator & Follow-Up Date Helpers.
// Reference aid only — clinicians must verify patient health status, hepatic/cardiac limits & carton labels.

export const LA_DRUGS = {
  lido_plain: {
    id: 'lido_plain',
    label: '2% Lignocaine (Plain — No Adrenaline)',
    concMgPerMl: 20,
    maxMgPerKg: 4.4,
    absMaxMg: 300,
    epiUgPerMl: 0,
    epiLabel: 'None',
  },
  lido_80k: {
    id: 'lido_80k',
    label: '2% Lignocaine + Adrenaline 1:80,000',
    concMgPerMl: 20,
    maxMgPerKg: 7.0,
    absMaxMg: 500,
    epiUgPerMl: 12.5,
    epiLabel: '1:80,000',
  },
  lido_100k: {
    id: 'lido_100k',
    label: '2% Lignocaine + Adrenaline 1:100,000',
    concMgPerMl: 20,
    maxMgPerKg: 7.0,
    absMaxMg: 500,
    epiUgPerMl: 10,
    epiLabel: '1:100,000',
  },
  lido_200k: {
    id: 'lido_200k',
    label: '2% Lignocaine + Adrenaline 1:200,000',
    concMgPerMl: 20,
    maxMgPerKg: 7.0,
    absMaxMg: 500,
    epiUgPerMl: 5,
    epiLabel: '1:200,000',
  },
  articaine_100k: {
    id: 'articaine_100k',
    label: '4% Articaine + Adrenaline 1:100,000',
    concMgPerMl: 40,
    maxMgPerKg: 7.0,
    absMaxMg: 500,
    epiUgPerMl: 10,
    epiLabel: '1:100,000',
    pedsWarnUnderKg: 18,
  },
  articaine_200k: {
    id: 'articaine_200k',
    label: '4% Articaine + Adrenaline 1:200,000',
    concMgPerMl: 40,
    maxMgPerKg: 7.0,
    absMaxMg: 500,
    epiUgPerMl: 5,
    epiLabel: '1:200,000',
    pedsWarnUnderKg: 18,
  },
};

export const CARTRIDGE_SIZES_ML = [1.7, 1.8, 2.2];

export function calculateLaMaxDose({
  drugId = 'lido_80k',
  weightKg = 65,
  cartridgeMl = 1.8,
  cardiacLimit = false,
} = {}) {
  const drug = LA_DRUGS[drugId] || LA_DRUGS.lido_80k;
  const w = Number(weightKg);
  const vol = Number(cartridgeMl);
  if (!Number.isFinite(w) || w <= 0 || !Number.isFinite(vol) || vol <= 0) {
    return null;
  }

  const mgPerCartridge = Number((drug.concMgPerMl * vol).toFixed(2));
  const epiUgPerCartridge = Number((drug.epiUgPerMl * vol).toFixed(2));
  const maxByWeightMg = Number((drug.maxMgPerKg * w).toFixed(1));
  const maxDrugMg = Math.min(maxByWeightMg, drug.absMaxMg);
  const drugLimitFactor = maxByWeightMg <= drug.absMaxMg ? 'Weight limit' : 'Adult max cap';

  const maxCartridgesByDrug = maxDrugMg / mgPerCartridge;
  const epiMaxUg = drug.epiUgPerMl > 0 ? (cardiacLimit ? 40 : 200) : null;
  const maxCartridgesByEpi = epiMaxUg !== null ? epiMaxUg / epiUgPerCartridge : Infinity;

  const exactMaxCartridges = Math.min(maxCartridgesByDrug, maxCartridgesByEpi);
  const safeWholeCartridges = Math.max(0, Math.floor(exactMaxCartridges));
  const limitingFactor =
    maxCartridgesByEpi < maxCartridgesByDrug
      ? cardiacLimit
        ? 'Cardiac adrenaline limit (0.04 mg)'
        : 'Adrenaline max limit (0.2 mg)'
      : drugLimitFactor;

  const warnings = [];
  if (drug.pedsWarnUnderKg && w < drug.pedsWarnUnderKg) {
    warnings.push('Articaine is typically avoided in children under 4 years (~<18 kg) — verify pediatric guidelines.');
  }
  if (cardiacLimit && drug.epiUgPerMl === 0) {
    warnings.push('Plain solution selected (no vasoconstrictor) — check local anesthesia duration & bleeding needs.');
  }
  if (cardiacLimit && drug.epiUgPerMl > 0 && safeWholeCartridges <= 1) {
    warnings.push('Low whole-cartridge threshold under the 0.04 mg adrenaline cardiac reference limit.');
  }
  if (w < 20) {
    warnings.push('Pediatric weight range — double-check total mg across all planned quadrants before injection.');
  }

  return {
    drug,
    weightKg: w,
    cartridgeMl: vol,
    cardiacLimit: Boolean(cardiacLimit),
    mgPerCartridge,
    epiUgPerCartridge,
    epiMaxUg,
    maxByWeightMg,
    maxDrugMg,
    maxCartridgesByDrug: Number(maxCartridgesByDrug.toFixed(2)),
    maxCartridgesByEpi: Number.isFinite(maxCartridgesByEpi) ? Number(maxCartridgesByEpi.toFixed(2)) : null,
    exactMaxCartridges: Number(exactMaxCartridges.toFixed(2)),
    safeWholeCartridges,
    maxVolumeMl: Number((exactMaxCartridges * vol).toFixed(1)),
    limitingFactor,
    warnings,
  };
}

export const FOLLOWUP_VISIT_TYPES = [
  { id: 'ext_d1', label: 'Post-Extraction Day-1 Check', offsetDays: 1 },
  { id: 'rct_d3', label: 'Post-RCT Check', offsetDays: 3 },
  { id: 'crown_trial', label: 'Crown Trial / Cementation', offsetDays: 5 },
  { id: 'suture_d7', label: 'Suture Removal (Day-7)', offsetDays: 7 },
  { id: 'implant_rev', label: 'Implant Healing Review', offsetDays: 14 },
  { id: 'scaling_6m', label: '6-Month Scaling Recall', offsetDays: 180 },
];

export function addDaysToIso(isoDateStr, days = 1) {
  const parts = String(isoDateStr || '').split('-').map(Number);
  const dt =
    parts.length === 3 && parts.every(Number.isFinite)
      ? new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]))
      : new Date();
  dt.setUTCDate(dt.getUTCDate() + Number(days || 0));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function buildFollowUpMessage({ name, visitType, clinicName, lang = 'en' }) {
  const nm = name?.trim() || 'there';
  const cl = clinicName?.trim() || 'our clinic';
  const vLabel = FOLLOWUP_VISIT_TYPES.find((v) => v.id === visitType)?.label || 'dental visit';
  if (lang === 'kn') {
    if (visitType === 'scaling_6m') {
      return `ನಮಸ್ಕಾರ ${nm}, ${cl} ನಿಂದ ನೆನಪಿಸುವಿಕೆ: ನಿಮ್ಮ ನಿಯಮಿತ 6 ತಿಂಗಳ ಹಲ್ಲಿನ ತಪಾಸಣೆ/ಸ್ಕೇಲಿಂಗ್ ಸಮಯವಾಗಿದೆ. ಅನುಕೂಲವಾದ ಸಮಯ ತಿಳಿಸಿ.`;
    }
    return `ನಮಸ್ಕಾರ ${nm}, ${cl} ನಿಂದ ವಿಚಾರಣೆ (${vLabel}): ನಿಮ್ಮ ಆರೋಗ್ಯ ಈಗ ಆರಾಮಾಗಿದೆಯೇ? ಊತ ಅಥವಾ ನೋವು ಇದ್ದರೆ ದಯವಿಟ್ಟು ತಿಳಿಸಿ.`;
  }
  if (lang === 'hi') {
    if (visitType === 'scaling_6m') {
      return `नमस्ते ${nm}, ${cl} से रिमाइंडर: आपके नियमित 6 महीने के डेंटल चेक-अप/स्केलिंग का समय हो गया है। अपॉइंटमेंट के लिए समय बताएं।`;
    }
    return `नमस्ते ${nm}, ${cl} से फ़ॉलो-अप (${vLabel}): उम्मीद है आप आराम महसूस कर रहे हैं। किसी सूजन या तेज़ दर्द होने पर तुरंत बताएं।`;
  }
  if (visitType === 'scaling_6m') {
    return `Hello ${nm}, friendly reminder from ${cl}: it's time for your routine 6-month check-up and scaling. Reply with a convenient day if you'd like to book a slot.`;
  }
  return `Hello ${nm}, checking in from ${cl} regarding your ${vLabel}. Hope you're comfortable — please let us know if you notice any swelling, bleeding, or unusual discomfort.`;
}
