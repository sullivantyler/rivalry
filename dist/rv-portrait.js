// Portrait and name helpers for the player card. Presentation only: no scoring, projection or API logic.
const SUFFIX=/^(jr\.?|sr\.?|ii|iii|iv|v)$/i;

// Transparent full-body PNG from ESPN, keyed by the espn_id on the Sleeper player record.
// Returns null when there is no id; the card then keeps its silhouette.
export function portraitUrl(player) {
  const id=player?.espn_id;
  return /^\d+$/.test(String(id??''))?`https://a.espncdn.com/i/headshots/nfl/players/full/${id}.png`:null;
}

export function missingPortraitMetadataIds(players={}) {
  return Object.entries(players).filter(([,player])=>player?.position!=='DEF'&&
    (player?.espn_id==null||player?.number==null)).map(([id])=>id);
}

// "Josh Allen" -> {first:"Josh", last:"Allen"}; "Marvin Harrison Jr." -> {first:"Marvin", last:"Harrison Jr."}
export function splitName(name='') {
  const parts=String(name).trim().split(/\s+/).filter(Boolean);
  if(parts.length<2)return {first:'',last:parts[0]||''};
  let cut=parts.length-1;
  if(SUFFIX.test(parts[cut])&&cut>1)cut--;
  return {first:parts.slice(0,cut).join(' '),last:parts.slice(cut).join(' ')};
}

const CODES={questionable:'Q',doubtful:'D',out:'OUT',ir:'IR',pup:'PUP',sus:'SUS',na:'NA'};
export function injuryCode(status) {
  const key=String(status??'').trim().toLowerCase();
  return key?CODES[key]||String(status).slice(0,3).toUpperCase():null;
}

// Stand-in shown until a cutout loads, or when none exists. Team-tinted via currentColor opacity.
export const SILHOUETTE='<svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path d="M-6 200c2-44 36-62 70-70l12-5h48l12 5c34 8 68 26 70 70Z" fill="#fff" fill-opacity=".20"/><path d="M80 104h40v30c-9 11-31 11-40 0Z" fill="#fff" fill-opacity=".13"/><path d="M62 76c0-28 16-48 38-48s38 20 38 48c0 24-14 40-38 40S62 100 62 76Z" fill="#fff" fill-opacity=".23"/><path d="M60 72c2-30 18-46 40-46s38 16 40 46c-10-14-24-20-40-20s-30 6-40 20Z" fill="#fff" fill-opacity=".17"/></svg>';

const SLOTS={SUPER_FLEX:'SFLX',FLEX:'FLX',REC_FLEX:'FLX',WRRB_FLEX:'FLX',WRRB_WRT:'FLX',BN:'BN',DEF:'DEF'};
export const slotLabel=slot=>SLOTS[slot]||String(slot||'').slice(0,4);
