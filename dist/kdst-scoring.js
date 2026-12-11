const dstDirect={sack:'def_sacks',int:'def_interceptions',ff:'def_fumbles_forced',fum_rec:'fumble_recovery_opp',def_td:'def_tds',st_td:'special_teams_tds',safe:'def_safeties',def_st_ff:'def_st_ff',st_ff:'st_ff',def_st_fum_rec:'def_st_fum_rec',st_fum_rec:'st_fum_rec',def_st_td:'def_st_td',fum_rec_td:'fum_rec_td',def_2pt:'def_2pt'};
const kickerDirect={fgm_0_19:'fg_made_0_19',fgm_20_29:'fg_made_20_29',fgm_30_39:'fg_made_30_39',fgm_40_49:'fg_made_40_49',fgm_50_59:'fg_made_50_59',fgm_60p:'fg_made_60_',fgmiss_0_19:'fg_missed_0_19',fgmiss_20_29:'fg_missed_20_29',fgmiss_30_39:'fg_missed_30_39',fgmiss_40_49:'fg_missed_40_49',xpm:'pat_made',xpmiss:'pat_missed'};
const otherDst=/^(def_|st_|pts_allow|yds_allow|blk_kick|qb_hit|sack_yd|int_ret_yd|fum_ret_yd|fum_rec_td|fg_ret_yd|kr_yd|pr_yd|bonus_def)/;
const otherK=/^(fgm|fgmiss|xpm|xpmiss)/;
const activeCache=new WeakMap();
function activeRules(settings){
  if(!settings||typeof settings!=='object')return [];
  let rules=activeCache.get(settings);
  if(!rules){rules=Object.entries(settings).filter(([,weight])=>Number.isFinite(Number(weight))&&Number(weight));activeCache.set(settings,rules);}
  return rules;
}
function tier(points,prefix,value){
  if(!Number.isFinite(value))return {points:0,missing:true};
  // Projection means can be fractional even though game totals are integers.
  // Round only for the coverage check; sampled outcomes are scored separately.
  const count=Math.round(value);
  const bins=prefix==='pts_allow'?[[0,0,'0'],[1,6,'1_6'],[7,13,'7_13'],[14,20,'14_20'],[21,27,'21_27'],[28,34,'28_34'],[35,Infinity,'35p']]
    :[[0,100,'0_100'],[101,199,'100_199'],[200,299,'200_299'],[300,349,'300_349'],[350,399,'350_399'],[400,449,'400_449'],[450,499,'450_499'],[500,549,'500_549'],[550,Infinity,'550p']];
  const suffix=bins.find(([low,high])=>count>=low&&count<=high)?.[2];
  return {points:suffix==null?0:Number(points[`${prefix}_${suffix}`]||0),missing:suffix==null};
}
export function scoreKdst(stats,settings,position){
  const direct=position==='K'?kickerDirect:dstDirect;
  const relevant=position==='K'?otherK:otherDst;
  const rules=activeRules(settings);
  let points=0;const unsupported=[],missing=[];
  for(const [rule,weight] of rules){
    if(!relevant.test(rule)&&!Object.hasOwn(direct,rule))continue;
    const field=direct[rule];
    if(field){if(!Number.isFinite(stats?.[field]))missing.push(rule);else points+=Number(weight)*stats[field];}
    else if(position==='DEF'&&rule==='blk_kick'){
      if(Number.isFinite(stats?.blk_kick))points+=Number(weight)*stats.blk_kick;
      else {const fields=['def_punt_blocks','def_pat_blocks','def_fg_blocks'];
        if(fields.some(f=>!Number.isFinite(stats?.[f])))missing.push(rule);
        else points+=Number(weight)*fields.reduce((sum,f)=>sum+stats[f],0);}
    }else if(position==='DEF'&&rule==='pts_allow'){
      if(!Number.isFinite(stats?.pointsAllowed))missing.push(rule);else points+=Number(weight)*stats.pointsAllowed;
    }else if(position==='DEF'&&rule==='yds_allow'){
      if(!Number.isFinite(stats?.yardsAllowed))missing.push(rule);else points+=Number(weight)*stats.yardsAllowed;
    }else if(position==='DEF'&&/^(pts_allow|yds_allow)_/.test(rule)){
      // Tier groups are scored once after all settings have been inspected.
    }else unsupported.push(rule);
  }
  if(position==='DEF')for(const [prefix,field] of [['pts_allow','pointsAllowed'],['yds_allow','yardsAllowed']]){
    if(rules.some(([key])=>key.startsWith(prefix+'_'))){
      const result=tier(settings,prefix,stats?.[field]);
      if(result.missing)missing.push(prefix);else points+=result.points;
    }
  }
  if(position==='K'){
    // Sleeper aggregate and distance rules can stack when both are enabled.
    for(const [rule,fields] of [['fgm',['fg_made_0_19','fg_made_20_29','fg_made_30_39','fg_made_40_49','fg_made_50_59','fg_made_60_']],['fgm_50p',['fg_made_50_59','fg_made_60_']],['fgmiss',['fg_missed_0_19','fg_missed_20_29','fg_missed_30_39','fg_missed_40_49','fg_missed_50_59','fg_missed_60_']],['fgmiss_50p',['fg_missed_50_59','fg_missed_60_']]]){
      if(!Number(settings?.[rule]))continue;
      if(fields.some(f=>!Number.isFinite(stats?.[f])))missing.push(rule);
      else points+=Number(settings[rule])*fields.reduce((sum,f)=>sum+stats[f],0);
      const index=unsupported.indexOf(rule);if(index>=0)unsupported.splice(index,1);
    }
  }
  return {points:Math.round(points*100)/100,status:missing.length||unsupported.length?'partial':'complete',missing:[...new Set(missing)],unsupported:[...new Set(unsupported)],
    caveat:position==='DEF'?'Historical defensive points and yards allowed use Sleeper weekly stats where verified. Unsupported scoring settings remain outside the total.':'Team kicking totals do not verify which individual kicker took the attempts.'};
}
