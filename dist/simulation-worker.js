import { simulate } from "./analytics.js";
import { weeklyScenarios } from "./weekly-scenarios.js";
self.onmessage=({data})=>{
  try {
    const {teams,future,spots,locks,playoff}=data;
    const baseline=simulate(teams,future,spots,{},42,3000,playoff);
    const sim=Object.keys(locks).length ? simulate(teams,future,spots,locks,42,3000,playoff) : baseline;
    self.postMessage({baseline,sim,rooting:weeklyScenarios(data)});
  } catch(error) {
    self.postMessage({error:error.message});
  }
};
