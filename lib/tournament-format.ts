import {tournamentRoundTimes} from './arrangements.ts';
import {tournamentTiming,type TournamentTiming} from './match-format.ts';

export type TournamentConfig = TournamentTiming & {startTime:string;firstStart:string;endTime:string;courts:number[]};
const minutes=(value:string)=>{const [h,m]=value.split(':').map(Number);return h*60+m;};
export const tournamentClock=(value:number)=>`${String(Math.floor(value/60)).padStart(2,'0')}:${String(value%60).padStart(2,'0')}`;

export function tournamentConfig(value: unknown, options:{allowShortWindow?:boolean}={}): TournamentConfig {
  if (!value || typeof value !== 'object') throw new Error('Angiv turneringens tider og baner.');
  const input = value as Record<string,unknown>;
  const legacy=input.startTime===undefined&&typeof input.firstStart==='string';
  const timing=tournamentTiming(legacy?undefined:input);
  const clock=(time:unknown):time is string=>typeof time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(time);
  if(!clock(input.endTime)||!(legacy?clock(input.firstStart):clock(input.startTime)))throw new Error('Angiv gyldige tidspunkter.');
  const start=legacy?minutes(input.firstStart as string)-timing.intervalMinutes:minutes(input.startTime as string);
  if(start<0||start>=minutes(input.endTime))throw new Error('Start skal ligge før slut på samme dag.');
  const firstStart=tournamentClock(start+timing.intervalMinutes);
  const rounds=tournamentRoundTimes(firstStart,timing);
  if(!options.allowShortWindow&&rounds.at(-1)!.endTime>input.endTime)
    throw new Error('Der skal være plads til alle runder, opvarmning og baneskift inden sluttidspunktet.');
  if (!Array.isArray(input.courts) || !input.courts.length || input.courts.length*timing.roundCount>32 ||
    input.courts.some(court=>!Number.isSafeInteger(court) || court<1 || court>99) ||
    new Set(input.courts).size !== input.courts.length) throw new Error('Vælg forskellige baner fra 1 til 99. Antal baner × antal runder må højst være 32.');
  return {...timing,startTime:tournamentClock(start),firstStart,endTime:input.endTime,courts:[...input.courts] as number[]};
}
