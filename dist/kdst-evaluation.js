export function decisionMetrics(rows,key='predicted'){
 const weeks=[...new Set(rows.map(row=>row.week))];let concordant=0,pairs=0,topActual=0,topBaseline=0,topWeeks=0;
 for(const week of weeks){
  const games=rows.filter(row=>row.week===week);if(games.length<2)continue;
  for(let i=0;i<games.length;i++)for(let j=i+1;j<games.length;j++){
   const actual=Math.sign(games[i].actual-games[j].actual),predicted=Math.sign(games[i][key]-games[j][key]);
   if(!actual||!predicted)continue;pairs++;if(actual===predicted)concordant++;
  }
  const best=[...games].sort((a,b)=>b[key]-a[key])[0];
  const baseline=[...games].sort((a,b)=>b.baseline-a.baseline)[0];
  topActual+=best.actual;topBaseline+=baseline.actual;topWeeks++;
 }
 const covered=rows.filter(row=>Number.isFinite(row.floor)&&Number.isFinite(row.ceiling));
 return {pairwiseRankingAccuracy:pairs?concordant/pairs:null,pairs,topWeekCount:topWeeks,topPickActualMean:topWeeks?topActual/topWeeks:null,baselineTopPickActualMean:topWeeks?topBaseline/topWeeks:null,
  intervalCoverage:covered.length?covered.filter(row=>row.actual>=row.floor&&row.actual<=row.ceiling).length/covered.length:null,intervalN:covered.length};
}
