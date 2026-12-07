export type OptimizerFormat = 'weekly' | 'new_year';

// Protocol 1 defines these two explicit formats in both TypeScript and C#.
export function matchFormat(value: unknown = 'weekly') {
  if(value === undefined || value === 'weekly') return {matchMinutes:60,changeoverMinutes:0,maxRestMinutes:30,singlesAfter:'20:30',equalAllocation:false} as const;
  if(value === 'new_year') return {matchMinutes:25,changeoverMinutes:5,maxRestMinutes:35,singlesAfter:null,equalAllocation:true} as const;
  throw new Error('Ukendt kampformat.');
}

export function assertFormatResult(input:{format?:OptimizerFormat},result:{formatProtocol?:number;allocatedMatches?:number|null;fallbackFromThreeInfeasible?:boolean}) {
  if(input.format!=='new_year')return;
  if(result.formatProtocol!==1)throw new Error('Beregningstjenesten skal opdateres til turneringsformatet.');
  if(![2,3].includes(result.allocatedMatches??0)||result.allocatedMatches===2&&result.fallbackFromThreeInfeasible!==true)
    throw new Error('Beregningen dokumenterer ikke en gyldig fordeling med tre eller to kampe til alle.');
}
