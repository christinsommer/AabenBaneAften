import {and, eq} from 'drizzle-orm';
import {getDb} from '../db';
import {arrangements, events} from '../db/schema';
import {arrangementSelection,ArrangementContextError} from './arrangements';
import {ensureEvent} from './schedule';

// Context is request-local. Never persist an active arrangement in a session:
// separate browser tabs must be able to work on different arrangements.
export async function resolveArrangementContext(query: URLSearchParams, now = new Date()) {
  const selection = arrangementSelection(query);
  const db = getDb();
  const [arrangement] = await db.select().from(arrangements).where(eq(arrangements.slug,selection.slug)).limit(1);
  if (!arrangement) throw new ArrangementContextError('Arrangementet findes ikke.');
  if (selection.eventId !== undefined) {
    const [event] = await db.select().from(events).where(and(
      eq(events.id,selection.eventId), eq(events.arrangementId,arrangement.id), eq(events.archived,false),
    )).limit(1);
    if (!event) throw new ArrangementContextError('Spilledagen findes ikke i det valgte arrangement.');
    return {arrangement,event};
  }
  if (arrangement.format === 'new_year') {
    // Keep a single-day arrangement identifiable after its date has passed.
    const [event] = await db.select().from(events).where(and(
      eq(events.arrangementId,arrangement.id), eq(events.archived,false),
    )).limit(1);
    return {arrangement,event:event ?? null};
  }
  return {arrangement,event:await ensureEvent(now,arrangement.id)};
}
