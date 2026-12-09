export type OptimizerFormat = 'weekly' | 'new_year';
export type TournamentTiming={roundCount:number;matchMinutes:number;intervalMinutes:number};
export const defaultTournamentTiming:TournamentTiming={roundCount:3,matchMinutes:35,intervalMinutes:5};
export function tournamentTiming(value:unknown=defaultTournamentTiming):TournamentTiming {
  if(!value||typeof value!=='object')throw new Error('Angiv antal runder, spilletid og opvarmnings-/skiftetid.');
  const timing=value as TournamentTiming;
  if(!Number.isInteger(timing.roundCount)||timing.roundCount<2||timing.roundCount>32||
    !Number.isInteger(timing.matchMinutes)||timing.matchMinutes<1||timing.matchMinutes>240||
    !Number.isInteger(timing.intervalMinutes)||timing.intervalMinutes<0||timing.intervalMinutes>60)
    throw new Error('Vælg 2–32 runder, 1–240 minutters spil og 0–60 minutters opvarmning/skift.');
  return {roundCount:timing.roundCount,matchMinutes:timing.matchMinutes,intervalMinutes:timing.intervalMinutes};
}

// Protocol 3 carries the administrator's timing through the entire calculation.
export function matchFormat(value: unknown = 'weekly',timing?:TournamentTiming) {
  if(value === undefined || value === 'weekly') return {matchMinutes:60,changeoverMinutes:0,maxRestMinutes:30,singlesAfter:'20:30',equalAllocation:false} as const;
  if(value === 'new_year') {
    const config=tournamentTiming(timing);
    return {matchMinutes:config.matchMinutes,changeoverMinutes:config.intervalMinutes,
      maxRestMinutes:config.matchMinutes+2*config.intervalMinutes,singlesAfter:null,equalAllocation:true} as const;
  }
  throw new Error('Ukendt kampformat.');
}

export function assertFormatResult(input:{format?:OptimizerFormat},result:{formatProtocol?:number;allocatedMatches?:number|null;fallbackFromThreeInfeasible?:boolean}) {
  if(input.format!=='new_year')return;
  if(result.formatProtocol!==3)throw new Error('Beregningstjenesten skal opdateres til turneringsformatet.');
  if(![2,3].includes(result.allocatedMatches??0)||result.allocatedMatches===2&&result.fallbackFromThreeInfeasible!==true)
    throw new Error('Beregningen dokumenterer ikke en gyldig fordeling med tre eller to kampe til alle.');
}
