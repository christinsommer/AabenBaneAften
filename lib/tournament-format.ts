import {tournamentRoundTimes} from './arrangements';

export type TournamentConfig = {firstStart:string; endTime:string; courts:number[]};

export function tournamentConfig(value: unknown): TournamentConfig {
  if (!value || typeof value !== 'object') throw new Error('Angiv turneringens tider og baner.');
  const input = value as Record<string,unknown>;
  if (typeof input.firstStart !== 'string' || typeof input.endTime !== 'string' ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.endTime)) throw new Error('Angiv gyldige tidspunkter.');
  const rounds = tournamentRoundTimes(input.firstStart);
  if (input.endTime < rounds[2].endTime) throw new Error('Der skal være plads til alle tre runder.');
  if (!Array.isArray(input.courts) || !input.courts.length || input.courts.length > 10 ||
    input.courts.some(court=>!Number.isSafeInteger(court) || court<1 || court>99) ||
    new Set(input.courts).size !== input.courts.length) throw new Error('Vælg 1–10 forskellige baner med numre fra 1 til 99.');
  return {firstStart:input.firstStart,endTime:input.endTime,courts:[...input.courts]};
}
