// Suara adzan bawaan (file lokal di audio/voices/). Adzan Subuh punya daftar sendiri.
export const VOICES = {
  adzan: [
    { id: 'alafasi', label: 'Mishary Alafasi' },
    { id: 'makkah', label: 'Makkah' },
    { id: 'qatami', label: 'Nasser Alqatami' },
    { id: 'arkani', label: 'Ibrahim Al-Arkani' }
  ],
  subuh: [
    { id: 'subuh-chebae', label: 'Subuh · Malek Chebae' },
    { id: 'subuh-fajr2', label: 'Subuh · Alternatif' }
  ]
};
export const DEFAULT_VOICE = { adzan: 'alafasi', subuh: 'subuh-chebae' };
export const voiceIds = (kind) => VOICES[kind].map((v) => v.id);
export const voiceLabel = (kind, id) => (VOICES[kind].find((v) => v.id === id) || VOICES[kind][0]).label;
export const voiceUrl = (id) => `audio/voices/${id}.mp3`;
export const ALL_VOICE_URLS = [...VOICES.adzan, ...VOICES.subuh].map((v) => voiceUrl(v.id));
