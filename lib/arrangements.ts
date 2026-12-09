import {tournamentTiming,type TournamentTiming} from './match-format.ts';
export const defaultArrangementId = 1;
export const defaultArrangementSlug = 'aaben-bane-aften';

export type ArrangementFormat = 'weekly' | 'new_year';
export type ArrangementSelection = {slug: string; eventId?: number};
export class ArrangementContextError extends Error {}

// Registration format is separate from the solver's equal-allocation policy.
export const arrangementFormats = {
  weekly: {registrationMode:'preferences', matchMinutes:60, changeoverMinutes:0, rounds:null},
  new_year: {registrationMode:'simple', matchMinutes:35, changeoverMinutes:5, rounds:3},
} as const;

export function arrangementSelection(query: URLSearchParams): ArrangementSelection {
  if(query.getAll('arrangement').length>1||query.getAll('eventId').length>1)throw new ArrangementContextError('Vælg ét arrangement og én spilledag.');
  const slug = query.get('arrangement') ?? defaultArrangementSlug;
  if (!/^[a-z][a-z0-9-]{0,63}$/.test(slug)) throw new ArrangementContextError('Ugyldigt arrangement.');
  const rawId = query.get('eventId');
  if (rawId === null) return {slug};
  if (!/^[1-9]\d*$/.test(rawId) || !Number.isSafeInteger(Number(rawId)))
    throw new ArrangementContextError('Ugyldig spilledag.');
  return {slug, eventId:Number(rawId)};
}

export function arrangementHref(slug: string, eventId?: number) {
  const query = new URLSearchParams({arrangement:slug});
  if (eventId !== undefined) query.set('eventId', String(eventId));
  const selected = arrangementSelection(query);
  return `/?${new URLSearchParams({arrangement:selected.slug, ...(selected.eventId === undefined ? {} : {eventId:String(selected.eventId)})})}`;
}

export function tournamentRoundTimes(firstStart: string,timing?:TournamentTiming) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(firstStart)) throw new Error('Vælg en gyldig starttid.');
  const [hours, minutes] = firstStart.split(':').map(Number);
  const first = hours * 60 + minutes;
  const format = tournamentTiming(timing);
  const end = first + (format.roundCount - 1) * (format.matchMinutes + format.intervalMinutes) + format.matchMinutes;
  if (end >= 24 * 60) throw new Error('Turneringen skal afsluttes samme dag.');
  const clock = (value: number) => `${String(Math.floor(value / 60)).padStart(2,'0')}:${String(value % 60).padStart(2,'0')}`;
  return Array.from({length:format.roundCount}, (_, index) => {
    const start = first + index * (format.matchMinutes + format.intervalMinutes);
    return {startTime:clock(start), endTime:clock(start + format.matchMinutes)};
  });
}

export function simpleRegistrationInput(body: Record<string, unknown>) {
  for (const field of ['nHours','requestedHours','nPossible','szPossible','availability','requestedMatches']) {
    if (Object.hasOwn(body, field)) throw new Error('Dette arrangement bruger tilmelding uden ønsker om tider eller antal kampe.');
  }
  if (body.participating !== true && body.participating !== false) throw new Error('Vælg tilmelding eller afbud.');
  return {participating:body.participating};
}

export function canWithdrawSimpleRegistration(
  event: {status:string; planningInProgress:boolean},
  signup: {status:string} | null,
) {
  // The registration deadline does not prevent withdrawal. Publication does:
  // publishing clears planningInProgress, but must not reopen self-service.
  return event.status === 'draft' && !event.planningInProgress &&
    !!signup && (signup.status === 'active' || signup.status === 'waitlist');
}
