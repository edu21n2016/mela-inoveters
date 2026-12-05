// Fallback list, shown only when the real nearby places cannot be loaded (no internet, or
// location is off). Names are generic and phone numbers are placeholders.
// TODO(team): replace with the real health centres and police stations you partner with.
// at = [lng, lat]
export const SAMPLE_PLACES = [
  { id: 's1', kind: 'health', name: { en: 'Arat Kilo Health Centre (sample)', am: 'አራት ኪሎ ጤና ጣቢያ (ናሙና)' }, area: { en: 'Arat Kilo', am: 'አራት ኪሎ' }, subcity: { en: 'Arada', am: 'አራዳ' }, at: [38.7642, 9.0336], phone: '+251900000011' },
  { id: 's2', kind: 'health', name: { en: 'Piassa Health Centre (sample)', am: 'ፒያሳ ጤና ጣቢያ (ናሙና)' }, area: { en: 'Piassa', am: 'ፒያሳ' }, subcity: { en: 'Arada', am: 'አራዳ' }, at: [38.7524, 9.0352], phone: '+251900000012' },
  { id: 's3', kind: 'hospital', name: { en: 'Referral Hospital, one-stop centre (sample)', am: 'ሪፈራል ሆስፒታል፣ የተቀናጀ አገልግሎት (ናሙና)' }, area: { en: 'Lideta', am: 'ልደታ' }, subcity: { en: 'Lideta', am: 'ልደታ' }, at: [38.7468, 9.0196], phone: '+251900000013' },
  { id: 's4', kind: 'police', name: { en: 'Arat Kilo Police Station (sample)', am: 'አራት ኪሎ ፖሊስ ጣቢያ (ናሙና)' }, area: { en: 'Arat Kilo', am: 'አራት ኪሎ' }, subcity: { en: 'Arada', am: 'አራዳ' }, at: [38.7619, 9.0318], phone: '+251900000020' },
  { id: 's5', kind: 'police', name: { en: 'Piassa Police Station (sample)', am: 'ፒያሳ ፖሊስ ጣቢያ (ናሙና)' }, area: { en: 'Piassa', am: 'ፒያሳ' }, subcity: { en: 'Arada', am: 'አራዳ' }, at: [38.7508, 9.0336], phone: '+251900000021' },
];

// Free legal help has no "nearest": EWLA is one line for everyone.
export const EWLA_PLACE = { id: 'ewla', kind: 'legal', name: { en: 'EWLA Legal Aid', am: 'EWLA የሕግ ድጋፍ' }, area: { en: 'Head office: Bulgaria Mazoria, behind St. Michael Church (near the African Union), Addis Ababa', am: 'ዋና ቢሮ፦ ቡልጋሪያ ማዞሪያ፣ ከቅዱስ ሚካኤል ቤተ ክርስቲያን ጀርባ (በአፍሪካ ህብረት አካባቢ)፣ አዲስ አበባ' }, at: null, phone: '+251115508394' };
// From EWLA's public notices (2024). TODO(team): confirm the address and offices with EWLA.

// Metres between two [lng, lat] points (good enough inside a city).
export function metres(a, b) {
  const x = (b[0] - a[0]) * 111_320 * Math.cos(((a[1] + b[1]) / 2) * (Math.PI / 180));
  const y = (b[1] - a[1]) * 110_540;
  return Math.hypot(x, y);
}
