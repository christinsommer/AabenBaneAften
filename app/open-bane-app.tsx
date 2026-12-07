"use client";
import {ArrangementNavigation,TournamentWorkspace} from './tournament-workspace';
import {arrangementHref} from '../lib/arrangements';
import { FindReplacementButton } from './find-replacement-button';
import {SpouseSearch} from './spouse-search';
import {ForbiddenPairsForm} from './forbidden-pairs-form';
import {AdminMfaReset} from './admin-mfa-reset';
import {MfaScreen,MfaSettings,type MfaPrompt} from './mfa-screen';
import {BirthYearPrompt,BirthYearReminder} from './birth-year-prompt';
import {RegistrationPrivacy,PrivacyGate,NewsletterPreferences} from './privacy-ui';
import PrivacyAdmin,{PrivacyBadge} from './privacy-admin';
import { OptimizerDefaultsForm } from './optimizer-defaults-form';
import { CourtOrderForm } from './court-order-form';
import { OptimizerPrioritiesForm } from './optimizer-priorities-form';
import { OptimizerResourcesForm } from './optimizer-resources-form';
import { PlayTimesForm } from './play-times-form';
import { EditSignupButton } from './edit-signup-button';
import { playTimeLabel, courtScheduleDescription } from '../lib/play-schedule';
import { RegistrationDefaultsForm } from './registration-defaults-form';
import { EmailPlanButton } from './email-plan-button';
import { planLink } from '../lib/plan-link';
import { bccMailtoHref } from '../lib/mailto';
import { PastPlan } from './past-plan';
import { copenhagenDate } from '../lib/calendar';
import { unusedImportedCourts } from "../lib/unused-courts";
import { unfulfilledWishes } from "../lib/unfulfilled-wishes";
import rulesContent from "../lib/rules-content.json";
import { includeIntermediateTimes, signupSelectionError } from "../lib/signup";
import { ContactVisibilityField } from '../components/contact-visibility-field';
import { AlertDialog, AlertDialogTrigger, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter } from '../components/ui/alert-dialog';
import { PlayerContact } from '../components/player-contact';
import { ImportedPlanTable } from "./imported-plan";
import { OptimizerPanel } from "./optimizer-panel";
import { PlanEditor } from './plan-editor';
import {ageFromBirthYear, birthYearOptions} from '../lib/birth-year';
import { MatchCalendarButton } from "../components/match-calendar-button";
import { isPlayersImportedMatch } from "../lib/kampplan-filter";
import { useEffect, useRef, useState } from "react";
import { appRequest, requireLoginSession } from "../lib/app-request";
import { loginConfig } from "../lib/login-config";
import { firstMatchInstant, waitlistIsOpen, registrationDateParts, canEditSignup, planningMessage } from "../lib/registration";
import { InstallApp } from "../components/install-app";
import { levelScore } from '../lib/ranking';
import { RankingField } from '../components/ranking-field';
import {
  CalendarDays,
  CalendarX2,
  ChevronRight,
  ChevronDown,
  Info,
  UserRound,
  X,
  BookOpen,
  Check,
  Clock3,
  Download,
  FileText,
  Lock,
  LogOut,
  Mail,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Settings,
  Trash2,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";


const niceDate = (v: string) =>
  new Intl.DateTimeFormat("da-DK", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(`${v}T12:00:00`));
const fullDate = (v: string) => new Intl.DateTimeFormat("da-DK", {weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(new Date(`${v}T12:00:00`));
const deadlineLabel = (v: string) => new Intl.DateTimeFormat("da-DK", {timeZone:"Europe/Copenhagen",weekday:"long",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date(v)).replace(/(\d{2})[.](\d{2})(?!\d)/g, '$1:$2');

const toMinutes = (time: string) => {
  const [hours, mins] = time.split(":").map(Number);
  return hours * 60 + mins;
};
const timesOverlap = (first: string, second: string) =>
  toMinutes(first) < toMinutes(second) + 60 &&
  toMinutes(second) < toMinutes(first) + 60;
const possibleReplacements = (items: any[], matches: any[], match: any, userLevel: string) =>
  items.filter((player: any) => {
    const availability = JSON.parse(player.availability);
    const levelFits = Math.abs(levelScore(player.level) - levelScore(userLevel)) <= 1;
    const hasOverlap = matches.some(
      (other: any) =>
        JSON.parse(other.playerIds).includes(player.id) &&
        timesOverlap(other.startTime, match.startTime),
    );
    return availability.includes(match.startTime) && levelFits && !hasOverlap;
  });

type AuthMode = "login" | "register" | "forgot" | "reset";

export default function OpenBaneApp() {
  const [data, setData] = useState<any>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [mode, setMode] = useState<AuthMode>("login");
  const [openProfile, setOpenProfile] = useState(false);
  const [resetToken, setResetToken] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [registrationNotice, setRegistrationNotice] = useState("");
  const [mfaPrompt,setMfaPrompt]=useState<MfaPrompt|null>(null);
  const [recoveryCodes,setRecoveryCodes]=useState<string[]|null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const token = new URLSearchParams(window.location.search).get("reset") ?? "";
    if (token) {
      setMode("reset");
      setResetToken(token);
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);
  async function load(requireSession = false) {
    try {
      const j = await appRequest();
      if (requireSession) requireLoginSession(j);
      setData(j);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Kunne ikke indlæse appen");
      return false;
    }
  }
  async function refresh() {
    setRefreshing(true);
    setBusy(true);
    setError("");
    try {
      await load();
    } finally {
      setRefreshing(false);
      setBusy(false);
    }
  }
  async function act(payload: Record<string, unknown>, onError?: (message:string)=>void) {
    setBusy(true);
    setError("");
    try {
      const j = await appRequest(payload);
      if(j.mfa){setMfaPrompt(j.mfa);setData({authenticated:false});setOpenProfile(false);return true;}
      if(j.recoveryCodes)setRecoveryCodes(j.recoveryCodes);
      if(payload.action==='mfa_verify'||payload.action==='logout'||payload.action==='logout_all')setMfaPrompt(null);
      if (payload.action === "register") {
        setRegistrationNotice("Du er nu oprettet. Tjek din mail om du har modtaget en bekræftelse. Hvis ikke, så kontakt administrator.");
      }
      if (payload.action === "logout" || payload.action === 'logout_all') setRegistrationNotice("");
      if (payload.action === "register") setOpenProfile(true);
      if (payload.action === "logout" || payload.action === 'logout_all' || payload.action === "login") setOpenProfile(false);
      // Login still verifies that the browser sends the newly issued cookie.
      if (payload.action === "login" || payload.action === 'mfa_verify' || payload.action === "register" || typeof j.authenticated !== "boolean") {
        if (!await load(payload.action === "login" || payload.action === 'mfa_verify' || payload.action === "register")) return false;
      } else {
        setData(j);
      }
      if (j.warning) setError(j.warning);
      return true;
    } catch (e) {
      const message=e instanceof Error ? e.message : "Noget gik galt";
      setError(message);
      onError?.(message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    load();
    const reloadAfterPrivacyChange = () => { void load(); };
    window.addEventListener('privacy-updated', reloadAfterPrivacyChange);
    window.addEventListener('session-expired', reloadAfterPrivacyChange);
    return () => {
      window.removeEventListener('privacy-updated', reloadAfterPrivacyChange);
      window.removeEventListener('session-expired', reloadAfterPrivacyChange);
    };
  }, []);
  useEffect(() => {
    if (!data?.authenticated) return;
    const frame = requestAnimationFrame(() => window.scrollTo({top:0,left:0,behavior:'instant'}));
    return () => cancelAnimationFrame(frame);
  }, [data?.authenticated]);
  useEffect(() => {
    if (!data?.authenticated || busy) return;
    let active = true;
    let pending = false;
    let lastAttempt = Date.now();
    const updateSchedule = async () => {
      if (document.visibilityState === 'hidden' || pending || Date.now() - lastAttempt < 15000) return;
      pending = true;
      lastAttempt = Date.now();
      try {
        const next = await appRequest();
        if (active) setData(next);
      } catch { /* Keep the current screen during temporary background errors. */ }
      finally { pending = false; }
    };
    const timer = window.setInterval(updateSchedule, 60000);
    window.addEventListener('focus', updateSchedule);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('focus', updateSchedule); };
  }, [data?.authenticated, busy]);
  if(mfaPrompt||recoveryCodes)return <MfaScreen prompt={mfaPrompt} recoveryCodes={recoveryCodes} act={act} busy={busy} error={error} onContinue={()=>setRecoveryCodes(null)}/>;
  if (!data)
    return (
      <main className="grid min-h-screen place-items-center bg-[#f4f6fa]">
        {error ? (
          <div className="max-w-md space-y-4 p-6 text-center">
            <p role="alert" className="text-red-700">{error}</p>
            <Button type="button" disabled={busy} onClick={refresh}>Prøv igen</Button>
          </div>
        ) : <RefreshCw aria-label="Indlæser" className="animate-spin text-[#13375e]" />}
      </main>
    );
  if (!data.authenticated || mode === "reset")
    return (
      <AuthScreen
        schedule={data}
        mode={mode}
        setMode={setMode}
        act={act}
        busy={busy}
        error={error}
        event={data.event}
        resetToken={resetToken}
      />
    );
  return <>
    <PrivacyGate key={data.user.id} id={data.user.id}>{data.user.birthYear==null&&<BirthYearPrompt key={data.user.id} act={act} busy={busy}/>}</PrivacyGate>
    {registrationNotice && <div role="status" className="mx-auto max-w-5xl px-2 pt-4 sm:px-4"><p className="rounded-lg border border-green-200 bg-green-50 p-4 text-green-900">{registrationNotice}</p></div>}
    {data.arrangement?.format==='new_year'
      ? <TournamentWorkspace key={`${data.arrangement.id}:${data.event?.id??'empty'}`} data={data} act={act} busy={busy} error={error} refresh={refresh}
          header={<MemberHeader title={data.arrangement.name} user={data.user} act={act} busy={busy} openProfile={openProfile} subtitle={data.event?niceDate(data.event.date):undefined}/>}
          members={<MembersPanel data={data} act={act} busy={busy}/>}
          settings={<><p className="my-3">Medlemsadgang og standardindstillinger er fælles. Baner, spilletider og tilmeldingsstandard herunder gælder Åben Bane Aften; turneringens egne tider og baner angives under Opsætning.</p>{data.user.isSuperAdmin&&<AdminManagers data={data} act={act} busy={busy}/>}<RegistrationDefaultsForm defaults={data.registrationDefaults} act={act} busy={busy}/><CourtOrderForm defaults={data.courtOrder} act={act} busy={busy}/><PlayTimesForm defaults={data.playTimes} act={act} busy={busy}/></>}
          superadmin={<SuperAdminPanel data={data} act={act} busy={busy}/>}
          privacy={<PrivacyAdmin/>} newsletter={<PrivacyAdmin mode="newsletter"/>}/>
      : !data.event
      ? <EmptyCalendarDashboard data={data} act={act} busy={busy} error={error} openProfile={openProfile} />
      : <Dashboard data={data} act={act} busy={busy} error={error} openProfile={openProfile} refresh={refresh} refreshing={refreshing} />}
  </>;
}

function AuthScreen({ mode, setMode, act, busy, error, event, resetToken, schedule }: any) {
  const [notice, setNotice] = useState("");

  async function handleForgotSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const memberNo = String(form.get("memberNo") ?? "").trim();
    if (!memberNo) return;
    const ok = await act({ action: "request_pin_reset", memberNo });
    if (ok) {
      setNotice("Hvis medlemsnummeret har en profil med e-mail, er der sendt et reset-link. Tjek også spam. Linket gælder i 30 minutter.");
      setMode("login");
    }
  }

  async function handleResetSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const pin = String(form.get("pin") ?? "");
    const confirmPin = String(form.get("confirmPin") ?? "");
    if (pin !== confirmPin) {
      setNotice("De to PIN-koder stemmer ikke overens.");
      return;
    }
    const ok = await act({ action: "reset_pin", token: resetToken, pin, confirmPin });
    if (ok) {
      setMode("login");
      setNotice("Din pinkode er nu ændret. Du kan logge ind med den nye kode.");
    }
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    act(Object.fromEntries(new FormData(e.currentTarget).entries()));
  }

  return (
    <main className={`login-page login-mode-${mode}`}>
      <div className="login-shell">
        <section className="login-brand" aria-label="Åben Bane HIK">
          <h1 className="sr-only">Åben Bane</h1>
          <img src="/brand/login-hero.webp" width="464" height="426" fetchPriority="high"
            alt="Åben Bane · HIK Tennis. Spilleglæde · Gode kampe · Fællesskab."
            className="login-hero" />
        </section>
        <div className="login-content">
        <section className="login-card" aria-label="Login og profil">
          {notice && (
            <p className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>
          )}

          {mode === "forgot" && (
            <div>
              <h2 className="text-2xl font-bold">Glemt pinkode</h2>
              <p className="mt-1 text-slate-500">Skriv dit medlemsnummer, så vi sender et link til den e-mail, der er knyttet til din profil.</p>
              <form onSubmit={handleForgotSubmit} className="mt-7 grid gap-4">
                <Field name="memberNo" label="HIK-medlemsnummer" autoComplete="username" />
                {error && (
                  <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>
                )}
                <div className="flex gap-3">
                  <Button type="button" variant="outline" className="flex-1" onClick={() => { setMode("login"); setNotice(""); }}>
                    Tilbage
                  </Button>
                  <Button disabled={busy} className="flex-1 bg-[#13375e] hover:bg-[#0d2947]">
                    {busy ? "Sender…" : "Send reset-link"}
                  </Button>
                </div>
              </form>
            </div>
          )}

          {mode === "reset" && (
            <div>
              <h2 className="text-2xl font-bold">Ny pinkode</h2>
              <p className="mt-1 text-slate-500">Vælg en ny personlig kode, og skriv den to gange.</p>
              <form onSubmit={handleResetSubmit} className="mt-7 grid gap-4">
                <input type="hidden" name="token" value={resetToken} />
                <Field name="pin" label="Ny pinkode (4–8 cifre)" type="password" inputMode="numeric" />
                <Field name="confirmPin" label="Gentag ny pinkode" type="password" inputMode="numeric" />
                {error && (
                  <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>
                )}
                <div className="flex gap-3">
                  <Button type="button" variant="outline" className="flex-1" onClick={() => { setMode("login"); setNotice(""); }}>
                    Tilbage til login
                  </Button>
                  <Button disabled={busy} className="flex-1 bg-[#13375e] hover:bg-[#0d2947]">
                    {busy ? "Gemmer…" : "Gem ny kode"}
                  </Button>
                </div>
              </form>
            </div>
          )}

          {mode !== "forgot" && mode !== "reset" && (
            <div>
              <h2 className="text-2xl font-bold">
                {mode === "login" ? "Log ind" : "Opret profil"}
              </h2>
              <form onSubmit={submit} onKeyDown={e => {
                if (mode !== 'login' || e.key !== 'Enter' || e.nativeEvent.isComposing || !(e.target instanceof HTMLInputElement)) return;
                e.preventDefault();
                if (!busy && !e.repeat) e.currentTarget.requestSubmit();
              }} className="mt-7 grid gap-4">
                <input type="hidden" name="action" value={mode} />
                {mode === "register" && (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <Field name="firstName" label="Fornavn" autoComplete="given-name" maxLength={100} />
                      <Field name="lastName" label="Efternavn" autoComplete="family-name" maxLength={100} />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <Field name="phone" label="Mobilnummer (valgfrit)" required={false} />
                      <Field name="email" label="E-mail" type="email" />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <SelectField name="gender" label="Køn" options={["K", "M"]} />
                      <RankingField id="register-level" />
                    </div>
                  </>
                )}
                <Field key={mode} name="memberNo" label="HIK-medlemsnummer" autoComplete="username" placeholder="Dit HIK-medlemsnummer" inputMode={mode === "login" ? loginConfig.memberNoInputMode : undefined} />
                <Field
                  name="pin"
                  label="Pinkode (4–8 cifre)"
                  placeholder="Din pinkode"
                  type="password"
                  inputMode={mode === "login" ? loginConfig.pinInputMode : "numeric"}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                />
                {mode === "register" && <RegistrationPrivacy/>}
                {error && (
                  <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                    {error}
                  </p>
                )}
                <Button
                  type="submit"
                  disabled={busy}
                  className="login-submit"
                >
                  {busy ? "Vent…" : mode === "login" ? "Log ind" : "Opret profil"}<span aria-hidden="true">→</span>
                </Button>
                {mode === "login" && (
                  <button
                    type="button"
                    className="login-forgot"
                    onClick={() => { setMode("forgot"); setNotice(""); }}
                  >
                    Glemt pinkode?
                  </button>
                )}
              </form>
              {mode === "register" && <p className="mt-6 text-center text-sm">
                Har du allerede en profil? <button type="button" disabled={busy} className="underline underline-offset-4"
                  onClick={() => { setMode("login"); setNotice(""); }}>Log ind</button>
              </p>}
            </div>
          )}
        </section>
        {mode === "login" && <section className="login-register">
          <h2>Ny på Åben Bane?</h2>
          <p>Din profil er separat fra dit login til Halbooking.</p>
          <Button type="button" variant="outline" disabled={busy} onClick={() => {
            setMode("register"); setNotice("");
            document.querySelector('.login-card')?.scrollIntoView({block:'start'});
          }}>Opret profil <span aria-hidden="true">→</span></Button>
        </section>}
        <div className="login-bottom">
        <RulesDialog login event={event} schedule={schedule} />
        <footer className="login-footer">
          <p>Ikke en officiel HIK-app</p>
          <nav aria-label="Information og kontakt">
            <a href="/privacy">Privatliv</a><span aria-hidden="true">·</span>
            <a href="/cookies">Cookies</a><span aria-hidden="true">·</span>
            <a href="mailto:aabenbaneaften@hik.dk">Kontakt</a>
          </nav>
        </footer>
        </div>
        </div>
      </div>

    </main>
  );
}

function Disclaimer() {
  return (
    <footer className="mx-auto mt-6 max-w-5xl px-2 text-center text-sm leading-6 text-slate-500">
      Dette er ikke en officiel HIK-app. Appen er lavet af administratoren for
      Åben Bane Aften. Kommentarer bedes sendt til{" "}
      <a
        className="font-semibold text-[#13375e] underline underline-offset-2"
        href="mailto:aabenbaneaften@hik.dk"
      >
        aabenbaneaften@hik.dk
      </a>
      .
    </footer>
  );
}

function registrationDateLabel(value:string) {
  return deadlineLabel(value).replace(/(\d{2}[.:]\d{2})$/, 'kl. $1');
}

function RulesBody({event, schedule}:{event?:any;schedule?:any}) {
  return <div className="space-y-5 text-sm leading-6 text-slate-700">{rulesContent.map(section=><section key={section.title}>
    <h3 className="font-bold text-slate-950">{section.title}</h3>
    {section.paragraphs.map((paragraph,index)=><p key={index} className="mt-2 whitespace-pre-line">{section.title==='Tilmelding'&&index===0&&event
      ? 'Tilmelding åbner '+registrationDateLabel(event.registrationOpensAt)+'. Tilmeldingsfrist '+registrationDateLabel(event.registrationClosesAt)+'. Tilmeldte kan ændre deres ønsker efter fristen, indtil planlægningen starter.'
      : section.title==='Baner og tider'&&index===0&&schedule?.courtOrder&&schedule?.playTimes ? courtScheduleDescription(schedule.courtOrder,schedule.playTimes) : paragraph}</p>)}
  </section>)}</div>;
}

function RegistrationStatus({data}:{data:any}) {
  return <div className="signup-registration-status">    <p>Tilmelding åbner {registrationDateLabel(data.event.registrationOpensAt)}</p>
</div>;
}

function RegistrationOverview({data}:{data:any}) {
  const ownMatches=(data.matches??[]).filter((match:any)=>JSON.parse(match.playerIds).includes(data.user?.id));
  return <div className="grid gap-3">
    <WaitlistDialog inline items={data.waitlist??[]} matches={data.matches??[]} userMatches={ownMatches} userLevel={data.user?.selfLevel}/>
    {data.event.status==='published'&&<div className="flex flex-wrap items-center gap-2"><Badge>Kampplan klar</Badge><FindReplacementButton candidates={data.replacements??[]}/></div>}
  </div>;
}

function RulesDialog({ light = false, login = false, children, className, event, schedule }: { light?: boolean; login?: boolean; children?:React.ReactNode; className?:string; event?:any; schedule?:any }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          className={
            className ?? (login ? "login-rules" : light
              ? "mt-7 border-white/50 bg-white/10 text-white hover:bg-white/20 hover:text-white"
              : "border-[#aebbd0] text-[#13375e]")
          }
        >
          {children ?? (login ? <><FileText aria-hidden="true" className="login-rules-icon"/><span><strong>Forklaring og regler</strong><small>Læs mere om Åben Bane, spilleregler og hvordan du kommer i gang.</small></span><span aria-hidden="true">›</span></> : "Forklaring og regler")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-2xl text-[#13375e]">
            Forklaring og regler
          </DialogTitle>
          <DialogDescription>
            Sådan fungerer tilmelding og kampfordeling til Åben Bane Aften.
          </DialogDescription>
        </DialogHeader>
        <RulesBody event={event} schedule={schedule}/>
      </DialogContent>
    </Dialog>
  );
}

function WaitlistDialog({ items, matches, userMatches, userLevel, children, className, inline = false }: any) {
  const possibleFor = (match: any) =>
    possibleReplacements(items, matches, match, userLevel);
  const content = <>{!items.length ? (
          <p className="rounded-xl bg-slate-50 p-5 text-center text-slate-600">
            Der er ingen på ventelisten endnu.
          </p>
        ) : (
          <div className="space-y-5">
            {userMatches.map((match: any) => {
              const candidates = possibleFor(match);
              return (
                <section
                  key={match.id}
                  className="rounded-2xl border border-[#a9c9b6] bg-[#f0f3f8] p-4"
                >
                  <h3 className="font-bold text-[#13375e]">
                    Mulige afløsere til kl. {playTimeLabel(match.startTime)} · bane{" "}
                    {match.court}
                  </h3>
                  {!candidates.length ? (
                    <p className="mt-2 text-sm text-slate-600">
                      Ingen på ventelisten passer til både tiden og dit niveau.
                    </p>
                  ) : (
                    <div className="mt-3 space-y-2">
                      {candidates.map((player: any) => (
                        <WaitlistPlayer key={player.id} player={player} compact />
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
            <section>
              <h3 className="mb-2 font-bold text-slate-950">
                Hele ventelisten
              </h3>
              <div className="space-y-2">
                {items.map((player: any) => (
                  <WaitlistPlayer key={player.id} player={player} />
                ))}
              </div>
            </section>
          </div>
        )}</>;
  if (inline) return <details className="signup-members signup-waitlist">
    <summary><Users aria-hidden="true"/><strong>Se venteliste ({items.length})</strong><ChevronDown aria-hidden="true"/></summary>
    <div className="px-4 pb-4"><p className="mb-3 text-sm text-slate-600">Kontakt helst en spiller på samme niveau, hvis du har brug for en afløser.</p>{content}</div>
  </details>;
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          className={className ?? "mt-7 border-white/50 bg-white/10 text-white hover:bg-white/20 hover:text-white"}
        >
          {children ?? <><Users className="mr-2 h-4 w-4" />Se venteliste ({items.length})</>}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-2xl text-[#13375e]">
            Venteliste
          </DialogTitle>
          <DialogDescription>
            Kontakt helst en spiller på samme niveau, hvis du har brug for en
            afløser.
          </DialogDescription>
        </DialogHeader>
        {content}
      </DialogContent>
    </Dialog>
  );
}

function WaitlistPlayer({ player, compact = false }: any) {
  const availability = JSON.parse(player.availability).map(
    (time: string) => playTimeLabel(time),
  );
  return (
              <div
                className="flex flex-col gap-2 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="flex items-center gap-3">
                    <Badge className="bg-[#e8edf5] text-[#13375e]">
                      {player.level}
                    </Badge>
                    <span className="font-semibold">{player.name}</span>
                  </div>
                  {!compact && (
                    <p className="mt-2 text-sm text-slate-500">
                      Kan spille: {availability.join(", ")}
                    </p>
                  )}
                </div>
                <a
                  href={`mailto:${player.email}`}
                  className="inline-flex items-center gap-2 break-all font-semibold text-[#13375e] underline underline-offset-2"
                >
                  <Mail className="h-4 w-4 shrink-0" />
                  {player.email}
                </a>
              </div>
  );
}

function MemberHeader({user,act,busy,openProfile=false,subtitle,title='Åben Bane Aften'}:{user:any;act:AppAction;busy:boolean;openProfile?:boolean;subtitle?:string;title?:string}) {
  const [profileOpen,setProfileOpen]=useState(openProfile);
  useEffect(()=>{if(openProfile)setProfileOpen(true);},[openProfile]);
  return <header className="member-header"><div className="member-header-inner">
    <div className="member-brand"><img src="/brand/icon-192.png" alt="" width="64" height="64"/><div><p>{title==='Nytårsturnering'?<>Nytårs<wbr/>turnering</>:title}</p>{subtitle&&<small>{subtitle}</small>}</div></div>
    <div className="member-header-actions">
    <Button type="button" variant="ghost" size="icon" className="member-profile-button" aria-label="Log ud" title="Log ud" disabled={busy} onClick={()=>act({action:'logout'})}><LogOut aria-hidden="true"/></Button>
    <div className="member-profile-control">
    <Dialog open={profileOpen} onOpenChange={setProfileOpen}>
      <DialogTrigger asChild><Button type="button" variant="ghost" size="icon" className="member-profile-button" aria-label="Åbn profil"><UserRound aria-hidden="true"/></Button></DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl"><DialogHeader><DialogTitle>Din profil</DialogTitle><DialogDescription>Ret dine oplysninger, kontaktindstillinger og login.</DialogDescription></DialogHeader>
        <ProfilePanel key={user.id} user={user} act={act} busy={busy}/>
        <Button variant="outline" disabled={busy} onClick={()=>act({action:'logout'})}><LogOut aria-hidden="true"/>Log ud</Button>
      </DialogContent>
    </Dialog>
    <span className="member-greeting">Hej {user.firstName || user.name?.split(' ')[0]}</span>
    </div>
    </div>
  </div></header>;
}

function SignupInfo({title,children}:{title:string;children:React.ReactNode}) {
  return <Dialog><DialogTrigger asChild><button type="button" className="signup-info" aria-label={title}><Info aria-hidden="true"/></button></DialogTrigger>
    <DialogContent><DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription asChild><div className="space-y-3">{children}</div></DialogDescription></DialogHeader></DialogContent>
  </Dialog>;
}

function SignupDeadline({event}:{event:any}) {
  return <div className="signup-deadline"><Clock3 aria-hidden="true"/><div><span>Tilmeldingsfrist{Date.now()>Date.parse(event.registrationClosesAt)?' var':''}:</span><strong>{deadlineLabel(event.registrationClosesAt)}</strong>
    {event.registrationOverride!=='auto'&&<small>{event.registrationOverride==='open'?'Åben efter administratorens beslutning':'Lukket af administratoren'}</small>}</div></div>;
}

function Dashboard({ data, act, busy, error, openProfile, refresh, refreshing }: any) {
  const userMatches = data.matches.filter((m: any) =>
    JSON.parse(m.playerIds).includes(data.user.id),
  );
  const now = new Date();
  const reminderStart = new Date(`${data.event.date}T16:00:00`);
  const reminderEnd = new Date(`${data.event.date}T23:00:00`);
  const showReminder =
    userMatches.length > 0 && now >= reminderStart && now <= reminderEnd;
  return (
    <main className="member-app min-h-screen">
      <MemberHeader user={data.user} act={act} busy={busy} openProfile={openProfile} subtitle={niceDate(data.event.date)} />
      <ArrangementNavigation current="aaben-bane-aften"/>
      <div className="member-shell mx-auto max-w-7xl">
        {error && (
          <p className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700">
            {error}
          </p>
        )}
        {showReminder && (
          <p className="mb-5 rounded-xl border border-[#aebbd0] bg-white p-4 font-semibold text-[#13375e]">
            Påmindelse: Du spiller i dag{" "}
            {userMatches
              .map(
                (match: any) =>
                  `kl. ${playTimeLabel(match.startTime)} på bane ${match.court}`,
              )
              .join(" og ")}
            .
          </p>
        )}
        <Tabs defaultValue={typeof window !== 'undefined' && planLink(window.location.search).open ? 'plan' : userMatches.length ? "plan" : "signup"}>
          <TabsList className="member-tabs">
            <TabsTrigger value="signup" className="px-3 py-2">
              <CalendarDays className="mr-2 h-4 w-4" />
              Tilmelding
            </TabsTrigger>
            <TabsTrigger value="plan" className="px-3 py-2">
              <Trophy className="mr-2 h-4 w-4" />
              Kampplan
            </TabsTrigger>
            <TabsTrigger value="event" className="px-3 py-2">Event</TabsTrigger>
            <TabsTrigger value="rules" className="member-rules-tab">Forklaring og regler</TabsTrigger>
            {data.user.role === "admin" && (
              <TabsTrigger value="admin" className="px-3 py-2">
                <ShieldCheck className="mr-2 h-4 w-4" />
                Admin
                <CrReviewCount players={data.players} />
              </TabsTrigger>
            )}
            {data.user.isSuperAdmin&&<TabsTrigger value="superadmin">SuperAdmin</TabsTrigger>}
          </TabsList>
          <TabsContent value="rules" className="rounded-2xl bg-white p-5"><h2 className="mb-4 text-xl font-bold">Forklaring og regler</h2><RulesBody event={data.event} schedule={data}/></TabsContent>{data.user.isSuperAdmin&&<TabsContent value="superadmin"><SuperAdminPanel data={data} act={act} busy={busy}/></TabsContent>}
          <TabsContent value="signup" className="space-y-4">
            {data.user.birthYear==null&&<BirthYearReminder act={act} busy={busy}/>}
            <SignupPanel key={`${data.event.id}:${JSON.stringify(data.times)}`} data={data} act={act} busy={busy} />
            <CalendarList dates={(data.calendarDates ?? []).filter((day:CalendarDate)=>day.id===data.event.id || day.date>data.event.date)} currentId={data.event.id} />
          </TabsContent>
          <TabsContent value="plan">
            <PlanPanel data={data} userMatches={userMatches} act={act} busy={busy} />
          </TabsContent>
          <TabsContent value="event"><EventPanel /></TabsContent>
          {data.user.role === "admin" && (
            <TabsContent value="admin">
              <AdminPanel data={data} act={act} busy={busy} refresh={refresh} refreshing={refreshing} />
            </TabsContent>
          )}
        </Tabs>

        <InstallApp />
        <Disclaimer />
      </div>
    </main>
  );
}

type CalendarDate = {id:number;date:string;status:string;isTest:boolean;testActive:boolean};
type AppAction = (body: Record<string, unknown>) => Promise<boolean>;

function CalendarList({dates,currentId,act,busy=false}: {dates:CalendarDate[];currentId?:number;act?:AppAction;busy?:boolean}) {
  const [newDate,setNewDate] = useState("");
  const [removing,setRemoving] = useState<CalendarDate|null>(null);
  const [message,setMessage] = useState("");
  async function add(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();setMessage("");
    if(act && await act({action:"add_date",date:newDate})){setNewDate("");setMessage("Datoen er tilføjet.");}
  }
  async function remove() {
    if(!act||!removing)return;
    if(await act({action:"remove_date",eventId:removing.id})){setRemoving(null);setMessage("Datoen er fjernet fra listen. Historikken er bevaret.");}
  }
  return <Card className="border-[#dce9e1]">
    <CardHeader><CardTitle>Spilledage</CardTitle><CardDescription>{dates.length} datoer på listen. {act ? "Tilføj nye spilledage, eller fjern datoer fra listen. Tilmeldinger og kampe bevares i historikken." : "Spilledagene fastlægges af administratoren."}</CardDescription></CardHeader>
    <CardContent className="space-y-4">
      {act && <form onSubmit={add} className="flex flex-wrap items-end gap-3">
        <div className="grid gap-2"><Label htmlFor="new-event-date">Ny spilledag</Label><Input id="new-event-date" type="date" required value={newDate} onChange={event=>setNewDate(event.target.value)} /></div>
        <Button disabled={busy||!newDate}>Tilføj dato</Button>
        <p className="w-full text-sm text-slate-600">Du kan også tilføje andre ugedage. Tilmeldingen åbner som standard to dage før kl. 12:00 og lukker dagen før kl. 12:00, dansk tid.</p>
      </form>}
      {message && <p role="status" className="text-sm text-[#13375e]">{message}</p>}
      <details open={Boolean(act)}>
        <summary className="cursor-pointer font-semibold text-[#13375e]">Se datolisten</summary>
        {!dates.length && <p className="mt-3 text-sm text-slate-600">Der er ingen datoer på listen.</p>}
        <ul className={`mt-3 grid gap-2 ${act ? '' : 'sm:grid-cols-2'}`}>
          {dates.map(day=><li key={day.id} className="min-w-0 rounded-xl border p-3">
            <div className="flex items-center justify-between gap-2">
            <div><p className="text-sm font-medium capitalize">{fullDate(day.date)}</p>
              <div className="mt-1 flex flex-wrap gap-1">{day.id===currentId&&<Badge>Aktuel runde</Badge>}{day.isTest&&<Badge variant="outline">Test</Badge>}{day.status==="cancelled"&&<Badge variant="outline">Aflyst</Badge>}</div>
            </div>
            {act&&<Button type="button" variant="ghost" size="sm" disabled={busy||day.testActive} title={day.testActive?"Afslut testfasen først":undefined} aria-label={`Fjern ${fullDate(day.date)}`} onClick={()=>setRemoving(day)}><Trash2 className="mr-1 h-4 w-4"/>Fjern</Button>}
            </div>
            {act && day.date < copenhagenDate() && !day.testActive && <PastPlan eventId={day.id}/>}
          </li>)}
        </ul>
      </details>
      <Dialog open={removing!==null} onOpenChange={open=>{if(!open)setRemoving(null);}}>
        <DialogContent><DialogHeader><DialogTitle>Fjern dato fra listen?</DialogTitle><DialogDescription>{removing&&fullDate(removing.date)} fjernes fra spilledagene. Eksisterende tilmeldinger og kampe bevares i historikken. Datoen kan tilføjes igen senere.</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" disabled={busy} onClick={()=>setRemoving(null)}>Annuller</Button><Button disabled={busy} onClick={remove}>Fjern dato</Button></DialogFooter></DialogContent>
      </Dialog>
    </CardContent>
  </Card>;
}

function EventPanel() {
  return <Tabs defaultValue="new-year" className="space-y-4">
    <TabsList aria-label="Events">
      <TabsTrigger value="new-year">Nytårsturnering</TabsTrigger>
    </TabsList>
    <TabsContent value="new-year" className="rounded-2xl bg-white p-5">
      <h2 className="text-xl font-bold">Nytårsturnering</h2>
      <p className="mt-2 text-sm text-slate-600">Skift til Nytårsturnering for tilmelding, kampplan og administration.</p>
      <a href={arrangementHref('nytaarsturnering')} className="mt-3 inline-block rounded-lg bg-[#13375e] px-4 py-2 font-semibold text-white">Åbn Nytårsturnering</a>
    </TabsContent>
  </Tabs>;
}

function EmptyCalendarDashboard({data,act,busy,error,openProfile}: {
  data:{user:MemberProfile & {id:number;role:string;isSuperAdmin?:boolean};calendarDates:CalendarDate[];players?:MemberProfile[]};
  act:AppAction;busy:boolean;error:string;openProfile:boolean;
}) {
  return <main className="member-app min-h-screen"><MemberHeader user={data.user} act={act} busy={busy} openProfile={openProfile} />
    <ArrangementNavigation current="aaben-bane-aften"/>
    <div className="mx-auto max-w-5xl space-y-5 px-3 py-4">
      <div className="flex items-center justify-between"><h1 className="text-2xl font-bold">Åben Bane</h1><Button variant="outline" onClick={()=>act({action:"logout"})}><LogOut className="mr-2 h-4 w-4"/>Log ud</Button></div>
      <p className="rounded-xl bg-white p-4">Der er ingen kommende spilledage på listen. Administratoren skal tilføje flere datoer. Du kan stadig ændre din profil.</p>
      {error&&<p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">{error}</p>}
      <Tabs defaultValue="dates">
        <TabsList><TabsTrigger value="dates"><CalendarDays className="mr-2 h-4 w-4"/>Tilmeldinger</TabsTrigger>{data.user.role==="admin" && <TabsTrigger value="members">Admin · Medlemmer<CrReviewCount players={data.players}/></TabsTrigger>}{data.user.role==='admin'&&<><TabsTrigger value="privacy" className="h-auto flex-col gap-1 py-2"><span>Privatliv & inaktive profiler</span><PrivacyBadge/></TabsTrigger><TabsTrigger value="newsletter">Nyhedsmails</TabsTrigger></>}{data.user.isSuperAdmin&&<TabsTrigger value="superadmin">SuperAdmin</TabsTrigger>}<TabsTrigger value="rules" className="member-rules-tab">Forklaring og regler</TabsTrigger></TabsList><TabsContent value="rules" className="rounded-2xl bg-white p-5"><h2 className="mb-4 text-xl font-bold">Forklaring og regler</h2><RulesBody schedule={data}/></TabsContent>{data.user.isSuperAdmin&&<TabsContent value="superadmin"><SuperAdminPanel data={data} act={act} busy={busy}/></TabsContent>}{data.user.role==='admin'&&<><TabsContent value="privacy"><PrivacyAdmin/></TabsContent><TabsContent value="newsletter"><PrivacyAdmin mode="newsletter"/></TabsContent></>}
        <TabsContent value="dates">{data.user.birthYear==null&&<BirthYearReminder act={act} busy={busy}/>}<CalendarList dates={data.calendarDates.filter(day=>day.date>=copenhagenDate())}/></TabsContent>
        <TabsContent value="profile"><ProfilePanel user={data.user} act={act} busy={busy}/></TabsContent>
        {data.user.role==="admin" && <TabsContent value="members"><CalendarList dates={data.calendarDates} act={act} busy={busy}/><MembersPanel data={data} act={act} busy={busy}/></TabsContent>}
      </Tabs>
    </div><Disclaimer/>
  </main>;
}

type MemberProfile = {
  role?: string;
  spouse?: {id:number;name:string}|null;
  spouseNo?: number | null;
  spouseMode?: number | null;
  emailVisible?: boolean;
  phoneVisible?: boolean;
  birthYear?: number | null;
  phone?: string;
  phoneCountryCode?: string;
  christinRanking?: number | null;
  crReviewedAt?: string | null;
  createdAt?: string;
  gender: "M" | "K";
  firstName: string;
  lastName: string;
  memberNo: string;
  email: string;
  selfLevel: string;
};

const CR_LABELS = ["", "A+", "A", "A-", "B+", "B", "B-", "C+", "C", "C-"];

function ProfilePanel({ user, act, busy, adminMode=false, members=[] }: {
  user: MemberProfile;
  act: (body: Record<string, unknown>) => Promise<boolean>;
  busy: boolean;
  adminMode?: boolean;
  members?: MemberProfile[];
}) {
  const [saved, setSaved] = useState(false);
  const [birthYear, setBirthYear] = useState(user.birthYear?.toString() ?? '');
  const [savedBirthYear, setSavedBirthYear] = useState(user.birthYear);
  // The prompt can save while this form is already mounted. Update only this
  // field so a later profile save cannot overwrite the newly saved year.
  if (savedBirthYear !== user.birthYear) {
    setSavedBirthYear(user.birthYear);
    setBirthYear(user.birthYear?.toString() ?? '');
  }
  const [email, setEmail] = useState(user.email);
  const [currentPin, setCurrentPin] = useState('');
  const [spousePlayerId, setSpousePlayerId] = useState<number | null | undefined>(undefined);
  const emailChanged = email.trim().toLowerCase() !== user.email.trim().toLowerCase();
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaved(false);
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    if (await act({ ...values, ...(!adminMode && spousePlayerId !== undefined ? {spousePlayerId} : {}), emailVisible: values.emailVisible === "on", phoneVisible: values.phoneVisible === "on", action: "update_profile" })) {
      setSaved(true);
      setCurrentPin('');
      setSpousePlayerId(undefined);
    }
  }
  return (
    <Card className="max-w-2xl border-[#dce9e1]">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Settings className="h-5 w-5" />{adminMode ? "Medlemsoplysninger" : "Min profil"}</CardTitle>
        <CardDescription>Kontrollér og opdatér dine oplysninger.</CardDescription>
      </CardHeader>
      <CardContent>
        {!adminMode&&<NewsletterPreferences key={user.email}/>}
        <form onSubmit={submit} onChange={() => setSaved(false)} className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field name="firstName" label="Fornavn" defaultValue={user.firstName} autoComplete="given-name" maxLength={100} />
            <Field name="lastName" label="Efternavn" defaultValue={user.lastName} autoComplete="family-name" maxLength={100} />
          </div>
          <Field name="memberNo" label="Medlemsnummer" defaultValue={user.memberNo} readOnly />
          <div className="grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
            <Field name="email" label="E-mailadresse" type="email" value={email} onChange={(event:React.ChangeEvent<HTMLInputElement>)=>setEmail(event.target.value)} autoComplete="email" maxLength={254} />
            <ContactVisibilityField name="emailVisible" label="E-mailadresse" defaultChecked={user.emailVisible ?? true} />
          </div>
          {emailChanged && <div className="space-y-2">
            <Field name="currentPin" label="Bekræft med din egen kode" type="password" inputMode="numeric" autoComplete="current-password" maxLength={8} value={currentPin} onChange={(event:React.ChangeEvent<HTMLInputElement>)=>setCurrentPin(event.target.value)} />
            <p className="text-sm text-slate-600">{adminMode ? 'Brug din egen administratorkode. Medlemmet logges ud på alle enheder.' : 'Dine andre enheder logges ud, når du ændrer e-mailadressen.'}</p>
          </div>}
          <div className="grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_auto]"><div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3">
            <Field name="phoneCountryCode" label="Landekode" defaultValue={user.phoneCountryCode ?? "+45"} autoComplete="tel-country-code" pattern="\+[1-9][0-9]{0,2}" maxLength={4} />
            <Field name="phone" label="Telefonnummer (valgfrit)" type="tel" inputMode="numeric" autoComplete="tel-national" defaultValue={user.phone??""} required={false} pattern="[0-9]*" maxLength={15} />
          </div><ContactVisibilityField name="phoneVisible" label="Telefonnummer" defaultChecked={user.phoneVisible ?? true} /></div>
          <div className="grid gap-2">
            <Label htmlFor="profile-gender">Køn</Label>
            <select id="profile-gender" name="gender" defaultValue={user.gender} required className="h-10 rounded-md border border-input bg-transparent px-3">
              <option value="M">M – Mand</option>
              <option value="K">K – Kvinde</option>
            </select>
          </div>
          <RankingField id="profile-level" defaultValue={user.selfLevel} />
          <div className="grid gap-2">
            <Label htmlFor={adminMode ? 'edit-member-birth-year' : 'profile-birth-year'}>Fødselsår (valgfrit)</Label>
            <select id={adminMode ? 'edit-member-birth-year' : 'profile-birth-year'} name="birthYear" value={birthYear} onChange={e => setBirthYear(e.target.value)} className="h-10 rounded-md border border-input bg-transparent px-3">
              <option value="">Ikke angivet</option>
              {birthYearOptions().map(year => <option key={year} value={year}>{year}</option>)}
            </select>
            {birthYear && <p className="text-sm text-slate-600">Beregnet alder: {ageFromBirthYear(Number(birthYear))} år.</p>}
          </div>
          {adminMode && <div className="grid gap-2"><Label htmlFor="edit-member-cr">CR</Label><select id="edit-member-cr" name="christinRanking" defaultValue={user.christinRanking??""} className="h-10 rounded-md border px-3"><option value="">Ikke vurderet</option>{[1,2,3,4,5,6,7,8,9].map(cr=><option key={cr} value={cr}>{`${cr}  ${CR_LABELS[cr]}`}</option>)}</select></div>}
          {!adminMode && <SpouseSearch initial={user.spouse ?? null} disabled={busy} onChange={id => {setSpousePlayerId(id);setSaved(false);}} />}
          {adminMode && <>
            <div className="grid gap-2"><Label htmlFor="edit-spouse-no">Spouse No.</Label>
              <select id="edit-spouse-no" name="spouseNo" defaultValue={user.spouseNo ?? ''} className="h-10 min-w-0 rounded-md border px-3">
                <option value="">Ingen partner</option>
                {members.filter(p => p.memberNo !== user.memberNo).slice().sort((a,b) => (a.firstName+' '+a.lastName).localeCompare(b.firstName+' '+b.lastName,'da')).map(p =>
                  <option key={p.memberNo} value={p.memberNo} disabled={!/^\d+$/.test(p.memberNo) || !Number.isSafeInteger(Number(p.memberNo)) || Number(p.memberNo) <= 0}>{p.firstName} {p.lastName} ({p.memberNo})</option>)}
              </select>
            </div>
            <div className="grid gap-2"><Label htmlFor="edit-spouse-mode">Spillebetingelse</Label>
              <select id="edit-spouse-mode" name="spouseMode" defaultValue={user.spouseMode ?? ''} className="h-10 rounded-md border px-3">
                <option value="">Ingen betingelse</option><option value="1">Spille samtidigt (højst ½ times forskydning)</option><option value="2">Spille sammen med</option>
              </select>
            </div>
          </>}
          <Button disabled={busy} className="bg-[#13375e]">{busy ? "Gemmer…" : "Gem profil"}</Button>
          {saved && <p role="status" className="text-sm font-semibold text-[#13375e]">Din profil er gemt.</p>}
        </form>
        {!adminMode && <section className="mt-6 space-y-2 border-t pt-4">
          <h2 className="font-semibold">Login og enheder</h2>
          <p className="text-sm text-slate-600">Log ud på alle enheder, inklusive denne.</p>
          <Button type="button" variant="outline" disabled={busy} onClick={()=>act({action:'logout_all'})}>Log ud på alle enheder</Button>
        </section>}
        {!adminMode && user.role==='admin' && <MfaSettings act={act} busy={busy}/>}
      </CardContent>
    </Card>
  );
}

function EditMemberDialog({player,act,busy,members}:{player:MemberProfile & {id:number};act:AppAction;busy:boolean;members:MemberProfile[]}) {
  const [open,setOpen]=useState(false);
  const [error,setError]=useState('');
  async function save(values:Record<string,unknown>) {
    setError('');
    const success=await act({...values,action:'update_member',playerId:player.id,spouseNo:values.spouseNo === '' ? null : Number(values.spouseNo),spouseMode:values.spouseMode === '' ? null : Number(values.spouseMode),christinRanking:values.christinRanking===''?null:Number(values.christinRanking)});
    if(success)setOpen(false);else setError('Oplysningerne blev ikke gemt. Kontrollér felterne.');
    return success;
  }
  return <Dialog open={open} onOpenChange={setOpen}><DialogTrigger asChild><Button variant="outline" className="size-10 p-0 sm:w-auto sm:px-3" aria-label={`Ret ${player.firstName} ${player.lastName}`} title="Ret medlem" disabled={busy}><Pencil className="size-4 sm:mr-1"/><span className="sr-only sm:not-sr-only">Ret medlem</span></Button></DialogTrigger><DialogContent className="max-h-[90dvh] overflow-y-auto"><DialogHeader><DialogTitle>Ret {player.firstName} {player.lastName}</DialogTitle><DialogDescription>Medlemsnummeret kan ikke ændres. CR redigeres særskilt og er kun synlig for administratorer.</DialogDescription></DialogHeader><ProfilePanel user={player} act={save} busy={busy} adminMode members={members}/>{error&&<p role="alert" className="text-sm text-red-700">{error}</p>}</DialogContent></Dialog>;
}

function SignupPanel({ data, act, busy }: any) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmError, setConfirmError] = useState('');
  const [confirmBusy, setConfirmBusy] = useState(false);
  const confirmPending = useRef(false);
  async function confirmWish(save: boolean) {
    if (confirmPending.current || busy) return;
    confirmPending.current = true;
    setConfirmBusy(true);
    setConfirmError('');
    try {
      const success = await (save ? saveWish() : removeSignup());
      if (success) setConfirmOpen(false);
      else setConfirmError(save ? 'Ønskerne blev ikke gemt. Prøv igen.' : 'Ønskerne blev ikke fjernet. Prøv igen.');
    } catch {
      setConfirmError('Handlingen kunne ikke gennemføres. Prøv igen.');
    } finally {
      confirmPending.current = false;
      setConfirmBusy(false);
    }
  }
  const registeredMembers: {id:number;name:string}[] = [...(data.registeredMembers ?? [])].sort((a,b) => a.name.localeCompare(b.name,'da'));
  const current = data.signup?.status === "not_registered" ? null : data.signup;
  const [editingWishes, setEditingWishes] = useState(!current || current.status === 'cancelled' || !current.nHours);
  const [selected, setSelected] = useState<string[]>(
    (current?.szPossible ?? []).filter((time:string)=>data.times.includes(time)),
  );
  const [hours, setHours] = useState(current?.nHours > 0 ? current.nHours : 1);
  const [invites, setInvites] = useState(["", "", ""]);
  const [inviteChecks, setInviteChecks] = useState<Array<{ status: string; name?: string; error?: string }>>([
    { status: "idle" },
    { status: "idle" },
    { status: "idle" },
  ]);
  const [saved, setSaved] = useState(false);
  const [removed, setRemoved] = useState(false);
  const [inviteSent, setInviteSent] = useState(false);
  const invitations = (data.requests ?? []).filter(
    (request: any) => request.isInvited && !request.accepted,
  );
  const ownRequests = (data.requests ?? []).filter(
    (request: any) => request.isCreator,
  );
  const canEdit = canEditSignup(data.event, current ? {status:current.status,requestedHours:current.nHours} : null, now);
  const roundStart = data.firstMatchAt ?? firstMatchInstant(data.event.date, data.times);
  const roundDate = new Date(`${data.event.date}T12:00:00Z`);
  const roundTime = new Date(roundStart).toLocaleTimeString('en-GB', {hour:'2-digit', minute:'2-digit', hourCycle:'h23', timeZone:'Europe/Copenhagen'});
  const confirmationText = `Du har nu ønsket at spille ${hours} ${hours === 1 ? 'time' : 'timer'} ${roundDate.toLocaleDateString('da-DK', {weekday:'long', timeZone:'Europe/Copenhagen'})} d. ${roundDate.toLocaleDateString('da-DK', {day:'2-digit', month:'long', timeZone:'Europe/Copenhagen'})}.\nRunden starter kl. ${roundTime}.`;
  const canJoinWaitlist = current?.status !== 'active' && waitlistIsOpen(data.event, roundStart, now);
  const canChoose = canEdit || canJoinWaitlist;
  const canChangeWishes = canChoose && editingWishes && !busy;
  const wishesChanged = editingWishes && (current && current.status !== 'cancelled'
    ? hours !== current.nHours || selected.length !== (current.szPossible?.length ?? 0) || selected.some(time => !current.szPossible?.includes(time))
    : selected.length > 0);
  async function joinWaitlist() {
    const error = signupSelectionError(selected, hours);
    if (error) { setSelectionError(error); setConfirmError(''); setConfirmOpen(true); return; }
    const expanded = includeIntermediateTimes(selected, data.times);
    if (await act({action:'join_waitlist',eventId:data.event.id,nHours:hours,nPossible:expanded.length,szPossible:expanded})) {
      setSelected(expanded);
      setSaved(false);
      setRemoved(false);
      setEditingWishes(false);
    }
  }
  async function saveWish() {
    const error = signupSelectionError(selected, hours);
    if (error) { setSelectionError(error); return false; }
    setSaved(false);
    setRemoved(false);
    const expanded = includeIntermediateTimes(selected, data.times);
    if (
      await act({
        action: "signup",
        eventId: data.event.id,
        szPossible: expanded,
        nPossible: expanded.length,
        nHours: hours,
      })
    ) {
      setSelected(expanded);
      setSaved(true);
      setEditingWishes(false);
      return true;
    }
    return false;
  }
  async function removeSignup() {
    setSaved(false);
    if (await act({ action: "cancel_signup", eventId:data.event.id })) {
      setSelected([]);
      setHours(1);
      setRemoved(true);
      setEditingWishes(true);
      return true;
    }
    return false;
  }
  async function sendInvites() {
    setInviteSent(false);
    if (await act({ action: "request_match", memberNos: invites }))
      setInviteSent(true);
  }
  async function lookupInvite(index: number, memberNo: string) {
    const value = memberNo.trim();
    if (!value) return;
    setInviteChecks((checks) =>
      checks.map((check, i) => (i === index ? { status: "loading" } : check)),
    );
    try {
      const response = await fetch("/api/app", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "lookup_member", memberNo: value }),
      });
      const result = await response.json() as
        | { found: true; name: string }
        | { found: false; error?: string };
      setInviteChecks((checks) =>
        checks.map((check, i) =>
          i === index
            ? result.found
              ? { status: "found", name: result.name }
              : { status: "missing", error: result.error ?? "Medlemsnummeret blev ikke fundet." }
            : check,
        ),
      );
    } catch {
      setInviteChecks((checks) =>
        checks.map((check, i) =>
          i === index ? { status: "missing", error: "Nummeret kunne ikke kontrolleres. Prøv igen." } : check,
        ),
      );
    }
  }
  const savedWishes = !!current && current.status !== 'cancelled' && current.nHours > 0 && !editingWishes;
  const ownMatches = (data.matches ?? []).filter((match:any)=>JSON.parse(match.playerIds).includes(data.user?.id));
  const hasPublishedMatch = data.event.status==='published' && (ownMatches.length>0 || (data.importedMatches??[]).some((row:Record<string,unknown>)=>isPlayersImportedMatch(row,data.user?.name??'')));
  const membersList = <details className="signup-members"><summary><Users aria-hidden="true"/><strong>Se tilmeldte ({registeredMembers.length})</strong><ChevronDown aria-hidden="true"/></summary>
    {registeredMembers.length ? <ul>{registeredMembers.map(member=><li key={member.id}>{member.name}</li>)}</ul> : <p>Ingen medlemmer er tilmeldt endnu.</p>}
  </details>;
  if(hasPublishedMatch) return <section className="signup-layout"><div className="signup-card signup-published">
    <div className="signup-heading"><span className="signup-heading-icon"><CalendarX2 aria-hidden="true"/></span><h2>AFBUD</h2><SignupInfo title="Afbud efter kampplan"><p>Din plads fjernes ikke automatisk. Aftal en afløser, og brug de eksisterende funktioner under Kampplan.</p></SignupInfo></div>
    <RegistrationStatus data={data}/>
    <p>Kampplanen er klar. Hvis du ikke kan spille, så følg disse trin:</p>
    {data.event.planningInProgress&&<p role="status" className="signup-notice">{planningMessage}</p>}
    <WaitlistDialog items={data.waitlist??[]} matches={data.matches??[]} userMatches={ownMatches} userLevel={data.user?.selfLevel} className="signup-step">
      <span className="signup-step-number">1</span><span><strong>Se ventelisten</strong><small>Tjek, om der er spillere på ventelisten, der kan overtage din tid.</small></span><ChevronRight aria-hidden="true"/>
    </WaitlistDialog>
    <FindReplacementButton candidates={data.replacements??[]} className="signup-step"><span className="signup-step-number">2</span><span><strong>Find en afløser</strong><small>Find en ledig spiller, som har ønsket flere timer.</small></span><ChevronRight aria-hidden="true"/></FindReplacementButton>
    <RulesDialog event={data.event} schedule={data} className="signup-primary"><BookOpen aria-hidden="true"/>Se, hvordan du gør<ChevronRight aria-hidden="true"/></RulesDialog>
    <div className="signup-court-art" aria-hidden="true"/>
  </div><div className="signup-secondary"><RegistrationOverview data={data}/>{membersList}</div></section>;
  return <section className="signup-layout">
    <div className={'signup-card '+(savedWishes?'signup-saved':'signup-editor')}>
      {savedWishes ? <>
        <div className="signup-success"><span><Check aria-hidden="true"/></span><div><h2>{current.status==='waitlist'?'DU ER PÅ VENTELISTE':'DU ER TILMELDT'}</h2><p>Dine spilleønsker er gemt.</p></div></div>
        <RegistrationStatus data={data}/>
        {data.event.planningInProgress&&<p role="status" className="signup-notice">{planningMessage}</p>}
        <div className="signup-summary-row"><Clock3 aria-hidden="true"/><div><span>Antal timer</span><strong>{current.nHours} {current.nHours===1?'time':'timer'}</strong></div></div>
        <div className="signup-summary-row"><CalendarDays aria-hidden="true"/><div><h3>Dine valgte tider</h3><ul className="signup-selected-times" tabIndex={0} aria-label="Dine valgte tider">{[...(current.szPossible??[])].sort().map((time:string)=><li key={time}>{playTimeLabel(time)}</li>)}</ul></div></div>
        <SignupDeadline event={data.event}/>
        <Button className="signup-primary" disabled={busy||!canChoose} onClick={()=>{setEditingWishes(true);setSaved(false);setSelectionError(null);}}><Pencil aria-hidden="true"/>Ret mine ønsker<ChevronRight aria-hidden="true"/></Button>
        <Button variant="outline" className="signup-cancel" disabled={busy||!canEdit} onClick={removeSignup}><X aria-hidden="true"/>Meld afbud<ChevronRight aria-hidden="true"/></Button>
      </> : <>
        <div className="signup-heading"><span className="signup-heading-icon"><CalendarDays aria-hidden="true"/></span><h2>TILMELDING</h2></div>
        <RegistrationStatus data={data}/>
        {data.event.planningInProgress&&<p role="status" className="signup-notice">{planningMessage}</p>}
        {removed&&<p role="status" className="signup-notice">Dine ønsker er fjernet. Din status er Afbud.</p>}
        <fieldset className="signup-hours"><legend><span className="signup-hours-heading">Vælg antal timer<SignupInfo title="Om dine spilleønsker"><p>Vælg 1–3 timer og alle de tidspunkter, hvor du kan spille. Gem derefter dine ønsker.</p><p>Vælger du to timer i træk, medtages tilgængelige mellemliggende tider automatisk.</p></SignupInfo></span></legend><div>{[1,2,3].map(value=><button type="button" key={value} disabled={!canChangeWishes} aria-pressed={hours===value} onClick={()=>{setSaved(false);setRemoved(false);setHours(value);}}><span className="signup-hour-marker">{hours===value&&<Check aria-hidden="true"/>}</span><strong>{value} {value===1?'time':'timer'}</strong></button>)}</div></fieldset>
        <div className="signup-times-heading"><h3>Vælg de tider, du kan spille</h3><SignupInfo title="Sådan vælger du tider"><p>Vælg mindst 2 tider for 1 time, 4 tider for 2 timer og 6 tider for 3 timer. Der skal også være nok tider uden overlap til dine ønskede timer.</p><p>Baner ved hele timer: {(data.courtOrder?.whole??[]).join(', ')}. Baner ved halve timer: {(data.courtOrder?.half??[]).join(', ')}.</p></SignupInfo></div>
        <div className="signup-times" role="group" aria-label="Mulige spilletider i tidsrækkefølge" tabIndex={0}>
          {[...data.times].sort().map((time:string)=><label key={time} className={selected.includes(time)?'is-selected':''}><Checkbox disabled={!canChangeWishes} checked={selected.includes(time)} onCheckedChange={yes=>{setSaved(false);setRemoved(false);setSelected(yes?[...selected,time]:selected.filter(value=>value!==time));}}/><strong>{playTimeLabel(time)}</strong></label>)}
        </div>
        <div className="signup-save-area"><SignupDeadline event={data.event}/>
            <AlertDialog open={confirmOpen} onOpenChange={open => { if (!confirmPending.current) { setSelectionError(open ? signupSelectionError(selected, hours) : null); setConfirmOpen(open); setConfirmError(''); } }}>
            {editingWishes && <AlertDialogTrigger asChild><Button
              disabled={busy || !canEdit}
              className="signup-primary signup-save"
            >
              {busy ? "Gemmer…" : "Gem mine ønsker"}<ChevronRight aria-hidden="true"/>
            </Button></AlertDialogTrigger>}
            <AlertDialogContent onEscapeKeyDown={event => { if (confirmPending.current) event.preventDefault(); }}>
              <AlertDialogHeader>
                <AlertDialogTitle>{selectionError ? 'Kontrollér dine tider' : 'Bekræft dine ønsker'}</AlertDialogTitle>
                <AlertDialogDescription className="whitespace-pre-line">{selectionError ?? confirmationText}</AlertDialogDescription>
              </AlertDialogHeader>
              {confirmError && <p role="alert" className="text-sm text-red-700">{confirmError}</p>}
              <AlertDialogFooter>
                {!selectionError && <Button variant="outline" disabled={busy || confirmBusy} onClick={() => void confirmWish(false)}>Fortryd</Button>}
                <Button className="bg-[#13375e]" disabled={busy || confirmBusy || (!selectionError && !canEdit)} onClick={() => selectionError ? setConfirmOpen(false) : void confirmWish(true)}>OK</Button>
              </AlertDialogFooter>
            </AlertDialogContent>
            </AlertDialog>
          {canJoinWaitlist&&<Button variant="outline" className="signup-cancel" disabled={busy} onClick={()=>void joinWaitlist()}>Sæt mig på venteliste<ChevronRight aria-hidden="true"/></Button>}
          {current&&current.status!=='cancelled'&&current.nHours>0&&<Button variant="ghost" disabled={busy||!canEdit} onClick={removeSignup}>Fjern mine ønsker</Button>}
        </div>
      </>}
      {saved&&<p role="status" className="sr-only">Dine ønsker er gemt.</p>}
    </div>
    <div className="signup-secondary"><RegistrationOverview data={data}/>{savedWishes&&membersList}{!savedWishes&&<>{wishesChanged&&<p role="status" className="signup-unsaved">Dine ændringer er ikke gemt.</p>}{membersList}</>}
      {savedWishes&&now>Date.parse(data.event.registrationClosesAt)&&canJoinWaitlist&&<Button variant="outline" disabled={busy} onClick={()=>void joinWaitlist()}>Sæt mig på venteliste</Button>}
    </div>
  </section>;
}

function PlanPanel({ data, userMatches, act, busy }: any) {
  const [onlyMine, setOnlyMine] = useState(() => typeof window !== 'undefined' && planLink(window.location.search).onlyMine);
  const calendarDate = onlyMine && data.event.status === "published" ? data.event.date : undefined;
  const filterButton = <Button variant={onlyMine ? "default" : "outline"} aria-pressed={onlyMine} onClick={() => setOnlyMine(!onlyMine)}>{onlyMine ? "Vis alle kampe" : "Vis kun mine kampe"}</Button>;
  const name = (id: number) =>
    data.names.find((p: any) => p.id === id)?.name ?? "Slettet medlem";
  const importedRows = Array.isArray(data.importedMatches) ? data.importedMatches : [];
  const linkedDate = typeof window !== 'undefined' ? planLink(window.location.search).date : null;
  if (linkedDate && linkedDate !== data.event.date) return <p role="status" className="rounded-xl border bg-white p-4">Linket gælder en anden spilledag end den aktuelle. <Button variant="link" onClick={() => { window.location.href = '/?view=plan&mine=1'; }}>Vis den aktuelle kampplan</Button></p>;

  if (data.event.status !== 'published' || (!data.matches.length && !importedRows.length))
    return (
      <Card className="border-dashed border-[#a9c9b6] bg-white/70">
        <CardContent className="grid min-h-64 place-items-center p-8 text-center">
          <div>
            <Clock3 className="mx-auto h-10 w-10 text-[#13375e]" />
            <h2 className="mt-4 text-xl font-bold">
              Kampplanen er ikke offentliggjort endnu
            </h2>
            <p className="mt-2 text-slate-500">
              Den kommer senest fredag kl. 12:00.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  if (importedRows.length > 0) return <div className="space-y-2">{filterButton}<ImportedPlanTable contacts={data.planContacts} calendarDate={calendarDate} calendarPlayers={data.names} rows={onlyMine ? importedRows.filter((row: Record<string, unknown>) => isPlayersImportedMatch(row, data.user.name)) : importedRows} /></div>;
  return (
    <div className="space-y-6">
      {filterButton}
      {onlyMine && userMatches.length === 0 && <p className="text-sm text-slate-500">Der er ingen kampe til dig i kampplanen.</p>}
      {userMatches.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {userMatches.map((m: any) => (
            <PlayerMatchCard
              key={m.id}
              match={m}
              name={name}
              calendarDate={calendarDate}
              data={data}
              act={act}
              busy={busy}
            />
          ))}
        </div>
      )}
      {!onlyMine && data.matches.length > 0 && (
        <Card className="border-[#dce9e1]">
          <CardHeader>
            <CardTitle>Alle fredagens kampe</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {data.matches.map((m: any) => (
                <MatchCard key={m.id} match={m} name={name} contacts={data.planContacts} />
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function PlayerMatchCard({ match, name, data, act, busy, calendarDate }: any) {
  const substitution = (data.substitutions ?? []).find(
    (item: any) =>
      item.matchId === match.id && item.outgoingPlayerId === data.user.id,
  );
  const candidates = possibleReplacements(
    data.waitlist ?? [],
    data.matches,
    match,
    data.user.selfLevel,
  );
  return (
    <div className="space-y-3 rounded-2xl border border-[#13375e] bg-[#f0f3f8] p-3">
      <MatchCard match={match} name={name} contacts={data.planContacts} highlight calendarDate={calendarDate} calendarPlayers={data.names} />
      {!substitution ? (
        <Dialog>
          <DialogTrigger asChild>
            <Button
              disabled={busy}
              variant="outline"
              className="w-full border-[#13375e] bg-white text-[#13375e]"
            >
              Jeg kan ikke spille – find afløser
            </Button>
          </DialogTrigger>
          <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-xl">
            <DialogHeader>
              <DialogTitle className="text-2xl text-[#13375e]">Venteliste</DialogTitle>
              <DialogDescription>
                Se, hvem der aktuelt står på ventelisten til denne spillerunde.
              </DialogDescription>
            </DialogHeader>
            {!((data.waitlist ?? []).length) ? (
              <p className="rounded-xl bg-slate-50 p-5 text-center text-slate-600">
                Der er ingen på ventelisten endnu.
              </p>
            ) : (
              <div className="space-y-3">
                {((data.waitlist ?? []).filter((player: any) =>
                  possibleReplacements((data.waitlist ?? []), data.matches, match, data.user.selfLevel)
                    .some((candidate: any) => candidate.id === player.id)
                )).length ? (
                  ((data.waitlist ?? []).filter((player: any) =>
                    possibleReplacements((data.waitlist ?? []), data.matches, match, data.user.selfLevel)
                      .some((candidate: any) => candidate.id === player.id)
                  )).map((player: any) => (
                    <div key={player.id} className="rounded-xl border border-slate-200 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <Badge className="bg-[#e8edf5] text-[#13375e]">{player.level}</Badge>
                        <span className="font-semibold">{player.name}</span>
                      </div>
                      <a href={`mailto:${player.email}`} className="mt-2 inline-block text-sm text-[#13375e] underline">
                        {player.email}
                      </a>
                    </div>
                  ))
                ) : (
                  <p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-600">
                    Ingen på ventelisten passer til både tiden og dit niveau.
                  </p>
                )}
              </div>
            )}
          </DialogContent>
        </Dialog>
      ) : substitution.status === "unresolved" ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-bold">Administratoren har fået besked.</p>
          <p className="mt-1">Du kan stadig prøve at finde en afløser igen.</p>
          <Button
            disabled={busy}
            size="sm"
            variant="outline"
            className="mt-3 bg-white"
            onClick={() => act({ action: "resume_substitute_search", matchId: match.id })}
          >
            Prøv igen
          </Button>
        </div>
      ) : (
        <div className="rounded-xl bg-white p-4">
          <p className="font-bold text-[#13375e]">Find en afløser</p>
          <p className="mt-1 text-sm text-slate-600">
            Det er dit eget ansvar at kontakte spilleren. Vælg først personen
            som afløser i appen, når vedkommende selv har sagt ja. Derefter
            ændres kampplanen med det samme.
          </p>
          {!candidates.length ? (
            <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
              Der er ingen på ventelisten, som passer til både tiden og dit niveau.
            </p>
          ) : (
            <div className="mt-3 space-y-3">
              {candidates.map((player: any) => (
                <div key={player.id} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold">{player.name} · niveau {player.level}</p>
                      {player.email ? (
                        <a className="text-sm text-[#13375e] underline" href={`mailto:${player.email}`}>
                          {player.email}
                        </a>
                      ) : (
                        <p className="text-sm text-slate-500">Ingen e-mail oplyst</p>
                      )}
                    </div>
                    <div className="w-full sm:w-auto sm:max-w-56">
                      <p className="mb-2 text-sm font-semibold text-amber-900">
                        Dit eget ansvar: Tryk først, når {player.name} har sagt ja.
                      </p>
                      <Button
                        disabled={busy}
                        size="sm"
                        className="w-full bg-[#13375e]"
                        onClick={() => act({ action: "confirm_substitute", matchId: match.id, replacementPlayerId: player.id })}
                      >
                        Vælg som afløser
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
          <Button
            disabled={busy}
            variant="ghost"
            className="mt-3 w-full text-amber-900"
            onClick={() => act({ action: "mark_substitute_unresolved", matchId: match.id })}
          >
            Jeg kan ikke finde en afløser – giv administrator besked
          </Button>
        </div>
      )}
    </div>
  );
}
function MatchCard({ match, name, highlight, calendarDate, calendarPlayers, contacts = [] }: any) {
  const ids = JSON.parse(match.playerIds);
  return (
    <article
      className={`rounded-2xl border p-4 ${highlight ? "border-[#13375e] bg-[#f0f3f8]" : "border-slate-200 bg-white"}`}
    >
      <div className="flex items-center justify-between">
        <Badge variant="outline">Bane {match.court}</Badge>
        <span className="font-bold text-[#13375e]">
          Kl. {playTimeLabel(match.startTime)}
        </span>
        {calendarDate && <MatchCalendarButton match={{ date: calendarDate, startTime: match.startTime, court: match.court, players: ids.map((id: number) => calendarPlayers?.find((player: { id: number }) => player.id === id) ?? name(id)) }} />}
      </div>
      <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <div>
          <p className="font-semibold"><PlayerContact name={name(ids[0])} contact={contacts.find((p: {id: number}) => p.id === ids[0])} /></p>
          <p className="font-semibold"><PlayerContact name={name(ids[1])} contact={contacts.find((p: {id: number}) => p.id === ids[1])} /></p>
        </div>
        <span className="text-xs font-black text-slate-400">VS</span>
        <div className="text-right">
          <p className="font-semibold"><PlayerContact name={name(ids[2])} contact={contacts.find((p: {id: number}) => p.id === ids[2])} /></p>
          <p className="font-semibold"><PlayerContact name={name(ids[3])} contact={contacts.find((p: {id: number}) => p.id === ids[3])} /></p>
        </div>
      </div>
    </article>
  );
}

function RegistrationScheduleForm({ event, act, busy }: any) {
  const opens = registrationDateParts(event.registrationOpensAt);
  const closes = registrationDateParts(event.registrationClosesAt);
  return <form className="space-y-3 border-t pt-4" onSubmit={async e => {
    e.preventDefault();
    await act({ ...Object.fromEntries(new FormData(e.currentTarget)), action: 'set_registration_schedule', eventId: event.id });
  }}>
    <p className="text-sm text-slate-600">Tidsplan for denne spillerunde. Alle tider er dansk tid og bruges, når “Følg tidsplan” er valgt.</p>
    <div className="grid gap-4 sm:grid-cols-2">
      {([{ name: 'opens', label: 'Tilmelding åbner', value: opens }, { name: 'closes', label: 'Tilmelding lukker', value: closes }]).map(({ name, label, value }) => <fieldset key={name} disabled={busy} className="space-y-2">
        <legend className="text-sm font-semibold">{label}</legend>
        <label className="grid gap-1 text-sm">Dato<Input type="date" name={`${name}Date`} defaultValue={value.date} required /></label>
        <label className="grid gap-1 text-sm">Klokkeslæt<Input type="text" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" maxLength={5} placeholder="hh:mm" title="24-timers ur, fx 06:30 eller 18:00" name={`${name}Time`} defaultValue={new Date(name === 'opens' ? event.registrationOpensAt : event.registrationClosesAt).toLocaleTimeString('en-GB',{timeZone:'Europe/Copenhagen',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})} required /></label>
      </fieldset>)}
    </div>
    <Button type="submit" disabled={busy}>{busy ? 'Gemmer…' : 'Gem tidsplan'}</Button>
  </form>;
}

function AdminPanel({ data, act, busy, refresh, refreshing }: any) {
  const [editing, setEditing] = useState<number | null>(null);
  const [listView, setListView] = useState<"current" | "history">("current");
  const [uploadError, setUploadError] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  const [planEditPending, setPlanEditPending] = useState(false);
  const draftMatches = data.adminMatches ?? [];
  const importedRows = Array.isArray(data.importedMatches) ? data.importedMatches : [];
  const hasImportedPlan = importedRows.length > 0;
  const unusedCourts = unusedImportedCourts(importedRows, data.times, data.slots);
  const wishes = unfulfilledWishes(importedRows, data.signups ?? []);
  const openSubstitutions = (data.substitutions ?? []).filter(
    (item: any) => item.status !== "replaced",
  );
  return (
    <Tabs defaultValue="signups" className="space-y-6">
      <TabsList aria-label="Admin" className="flex h-auto w-full flex-wrap justify-start gap-1 bg-[#e7f0e9] p-1 group-data-[orientation=horizontal]/tabs:h-auto [&>button]:h-auto">
        <TabsTrigger value="privacy" className="flex-col gap-1 py-2"><span>Privatliv & inaktive profiler</span><PrivacyBadge/></TabsTrigger><TabsTrigger value="newsletter">Nyhedsmails</TabsTrigger>
        <TabsTrigger value="signups" className="min-h-9 px-2.5">Tilmeldinger</TabsTrigger>
        <TabsTrigger value="matches" className="min-h-9 px-2.5">Kampplan Admin</TabsTrigger>
        <TabsTrigger value="members" className="min-h-9 px-2.5">Medlemmer<CrReviewCount players={data.players}/></TabsTrigger>
        <TabsTrigger value="dates" className="min-h-9 px-2.5">Spilledage</TabsTrigger>
        <TabsTrigger value="settings" className="min-h-9 px-2.5">Indstillinger</TabsTrigger>
      </TabsList><TabsContent value="privacy"><PrivacyAdmin/></TabsContent><TabsContent value="newsletter"><PrivacyAdmin mode="newsletter"/></TabsContent>
      <TabsContent value="dates" className="space-y-6">
      <CalendarList dates={data.calendarDates ?? []} currentId={data.event.id} act={act} busy={busy} />
      </TabsContent>
      <TabsContent value="signups" className="space-y-6">
      <Card className="border-[#dce9e1]">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle>Åbn og luk tilmeldingen</CardTitle>
            <Button type="button" variant="outline" disabled={busy} onClick={refresh} aria-label="Genindlæs tilmeldinger" aria-busy={refreshing}>
              <RefreshCw className={`mr-2 h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
              {refreshing ? "Genindlæser…" : "Refresh"}
            </Button>
          </div>
          <CardDescription>Gælder {niceDate(data.event.date)} for alle medlemmer. Manuel åbning og lukning tilsidesætter de normale tidspunkter.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p role="status" className="font-semibold">Tilmelding: {data.isOpen ? "Åben" : "Lukket"} · {data.event.registrationOverride === "auto" ? "Følger tidsplanen" : "Manuelt styret"}</p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy} variant={data.event.registrationOverride === "open" ? "default" : "outline"} aria-pressed={data.event.registrationOverride === "open"} onClick={() => act({action:"set_registration",mode:"open"})}>Åbn tilmelding</Button>
            <Button disabled={busy} variant={data.event.registrationOverride === "closed" ? "default" : "outline"} aria-pressed={data.event.registrationOverride === "closed"} onClick={() => act({action:"set_registration",mode:"closed"})}>Luk tilmelding</Button>
            <Button disabled={busy} variant={data.event.registrationOverride === "auto" ? "default" : "outline"} aria-pressed={data.event.registrationOverride === "auto"} onClick={() => act({action:"set_registration",mode:"auto"})}>Følg tidsplan</Button>
          </div>
          <RegistrationScheduleForm key={`${data.event.id}-${data.event.registrationOpensAt}-${data.event.registrationClosesAt}`} event={data.event} act={act} busy={busy} />
          {data.event.testActive && <Dialog>
            <DialogTrigger asChild><Button variant="outline" disabled={busy}>Afslut testfase</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Afslut testfasen?</DialogTitle><DialogDescription>Testrunden lukkes og bevares i historikken. Forsiden viser derefter den næste almindelige spillerunde.</DialogDescription></DialogHeader>
              <DialogFooter><DialogClose asChild><Button variant="outline">Annuller</Button></DialogClose><Button disabled={busy} onClick={() => act({action:"end_test"})}>Afslut testfase</Button></DialogFooter>
            </DialogContent>
          </Dialog>}
        </CardContent>
      </Card>
      <PlayerLists data={data} view={listView} setView={setListView} act={act} busy={busy} />
      </TabsContent>
      <TabsContent value="matches" forceMount className="space-y-6 data-[state=inactive]:hidden">
      <OptimizerPanel key={`optimizer-${data.event.id}`} event={data.event} rows={importedRows} wishes={wishes} isOpen={data.isOpen} busy={busy || planEditPending} refresh={refresh} />
      <p className="text-sm text-slate-600">{data.signups.filter((s:any)=>s.signup.nHours>0&&s.signup.status!=='cancelled'&&data.players.find((p:any)=>p.id===s.player.id)?.birthYear==null).length} deltagere mangler fødselsår. Beregningen kan fortsætte; aldershensyn bruges kun, hvor de nødvendige aldre er kendt.</p>
      {!!openSubstitutions.length && (
        <Card className="border-amber-300 bg-amber-50">
          <CardHeader>
            <CardTitle>Afløsere – kræver opmærksomhed</CardTitle>
            <CardDescription className="text-amber-950/75">
              Spillere, der søger en afløser til en offentliggjort kamp.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {openSubstitutions.map((item: any) => {
              const match = draftMatches.find((entry: any) => entry.id === item.matchId);
              return (
                <div key={item.id} className="rounded-xl border border-amber-200 bg-white p-4">
                  <p className="font-bold">{item.outgoingName}</p>
                  <p className="text-sm text-slate-700">
                    {match ? `Kl. ${playTimeLabel(match.startTime)} · bane ${match.court}` : "Kampen kunne ikke findes"}
                  </p>
                  <Badge className={`mt-2 ${item.status === "unresolved" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-900"}`}>
                    {item.status === "unresolved" ? "Kan ikke finde afløser" : "Søger afløser"}
                  </Badge>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
      <div className="flex flex-wrap gap-3">
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
          <label htmlFor="import-kampplan" className="text-sm font-medium text-slate-700">
            Importér kampplan
          </label>
          <input
            id="import-kampplan"
            type="file"
            disabled={busy || isImporting || planEditPending}
            accept=".xlsx,.xls"
            className="block max-w-[220px] text-sm text-slate-600 file:mr-2 file:rounded-md file:border-0 file:bg-[#13375e] file:px-2 file:py-1 file:text-white"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              setIsImporting(true);
              setUploadError("");
              try {
                const XLSX = await import("xlsx");
                const { parseWorkbookKampplanRows } = await import("../lib/kampplan-import");
                const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
                const rows = parseWorkbookKampplanRows(workbook);
                if (!rows.length) {
                  setUploadError("Ingen gældige rækker blev fundet i Kampplan-arket.");
                  return;
                }
                const ok = await act({ action: "import_kampplan", schedule: rows });
                if (ok) {
                  event.target.value = "";
                }
              } catch (error) {
                setUploadError(error instanceof Error ? error.message : "Kampplanen kunne ikke importeres.");
              } finally {
                setIsImporting(false);
              }
            }}
          />
        </div>
        <Button
          disabled={busy || planEditPending || (!draftMatches.length && !data.importedMatches?.length)}
          variant="outline"
          onClick={() => act({ action: "publish" })}
        >
          Offentliggør kampplan
        </Button>
        <Button
          variant="outline"
          disabled={busy || planEditPending || (!draftMatches.length && !data.importedMatches?.length)}
          onClick={() => {
            if (window.confirm("Fjern kampplanen for denne spilledag? Tilmeldingerne bevares."))
              void act({ action: "remove_kampplan" });
          }}
        >
          Fjern kampplan
        </Button>
        <EmailPlanButton key={data.event.id} eventId={data.event.id} date={data.event.date} signups={data.signups} disabled={busy || planEditPending || data.event.status !== 'published' || (!draftMatches.length && !data.importedMatches?.length)} />
      </div>
      {isImporting && (
        <p className="rounded-xl border border-[#dce9e1] bg-[#f0f3f8] p-3 text-sm font-medium text-[#13375e]">
          Læser kampplanen…
        </p>
      )}
      {uploadError && (
        <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {uploadError}
        </p>
      )}
      {Array.isArray(data.importedMatches) && data.importedMatches.length > 0 && (
        <PlanEditor contacts={data.planContacts} key={`plan-editor-${data.event.id}`} event={data.event} rows={data.importedMatches} scores={data.adminPlanScores}
          weights={data.optimizerWeights} busy={busy} isOpen={data.isOpen} refresh={refresh} onPendingChange={setPlanEditPending} />
      )}
      <Card className="border-[#dce9e1]">
        <CardHeader>
          <CardTitle>Baner, der ikke bruges</CardTitle>
          <CardDescription>
            {hasImportedPlan ? "Disse baner er uden kamp i den indlæste kampplan og kan derfor aflyses i banebookingen." : "Indlæsning af kampplan mangler."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!hasImportedPlan ? null : !unusedCourts.length ? (
            <p className="rounded-xl bg-[#f0f3f8] p-4 font-semibold text-[#13375e]">
              Alle reserverede baner bruges.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {unusedCourts.map((slot: any) => (
                <div
                  key={slot.time}
                  className="rounded-2xl border border-slate-200 bg-slate-50 p-4"
                >
                  <p className="font-bold text-[#13375e]">
                    {playTimeLabel(slot.time)}
                  </p>
                  <p className="mt-1 text-sm text-slate-700">
                    {slot.courts
                      .map((court: number) => `Bane ${court}`)
                      .join(", ")}
                  </p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
      <Card className="border-[#dce9e1]">
        <CardHeader>
          <CardTitle>Ikke opfyldte ønsker</CardTitle>
          <CardDescription>{hasImportedPlan
            ? 'Timeønsker, som den viste kampplan ikke opfylder. Andre løsninger kan muligvis opfylde flere ønsker.'
            : 'Indlæsning af kampplan mangler.'}</CardDescription>
        </CardHeader>
        <CardContent>
          {hasImportedPlan && (!wishes.length ? <p>Alle timeønsker er opfyldt.</p> : <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead><tr>{['Navn', 'Ønskede timer', 'Tildelte timer', 'Manglende timer', 'Mulige starttider', 'Tildelte starttider', 'Status', 'Bemærkning'].map(label =>
                <th key={label} className="px-2 py-2">{label}</th>)}</tr></thead>
              <tbody>{wishes.map(wish => <tr key={wish.id} className="border-t">
                <td className="px-2 py-2 font-semibold">{wish.name}</td>
                <td className="px-2 py-2">{wish.requested}</td><td className="px-2 py-2">{wish.assigned ?? 'Ukendt'}</td>
                <td className="px-2 py-2">{wish.missing ?? 'Ukendt'}</td>
                <td className="px-2 py-2">{wish.availability.join(', ')}</td>
                <td className="px-2 py-2">{wish.assignedTimes.join(', ') || '–'}</td>
                <td className="px-2 py-2">{wish.status}</td><td className="px-2 py-2">{wish.note}</td>
              </tr>)}</tbody>
            </table>
          </div>)}
        </CardContent>
      </Card>
      </TabsContent>
      <TabsContent value="members" className="space-y-6">
      <MembersPanel data={data} act={act} busy={busy} />
      </TabsContent>
      <TabsContent value="settings" className="space-y-6">
      {data.user.isSuperAdmin && <AdminManagers data={data} act={act} busy={busy} />}
      <RegistrationDefaultsForm key={JSON.stringify(data.registrationDefaults)} defaults={data.registrationDefaults} act={act} busy={busy} />
      <CourtOrderForm key={JSON.stringify(data.courtOrder)} defaults={data.courtOrder} act={act} busy={busy} />
      <PlayTimesForm key={JSON.stringify(data.playTimes)} defaults={data.playTimes} act={act} busy={busy} />
      </TabsContent>
    </Tabs>
  );
}

function AdminManagers({ data, act, busy }: any) {
  const admins = data.players.filter((p: any) => p.role === "admin" && !p.isSuperAdmin);
  const adminCount = data.players.filter((p: any) => p.role === 'admin').length;
  const candidates = data.players.filter((p: any) => p.role !== "admin");
  const [selected, setSelected] = useState("");
  const [adminPin, setAdminPin] = useState("");
  async function changeAdmin(playerId: number, makeAdmin: boolean) {
    const result = await act({action:'set_admin',playerId,makeAdmin,adminPin});
    setAdminPin('');
    return result;
  }
  async function addAdmin() {
    if (
      await changeAdmin(Number(selected), true)
    )
      setSelected("");
  }
  return (
    <Card className="border-[#dce9e1]">
      <CardHeader>
        <CardTitle>Administratorer</CardTitle>
        <CardDescription>
          Du kan udpege op til tre ekstra administratorer. De skal først have
          oprettet en almindelig spillerprofil.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <label className="mb-4 block text-sm font-medium">
          Bekræft rolleændringer med din egen kode
          <Input type="password" inputMode="numeric" autoComplete="current-password" value={adminPin} onChange={event=>setAdminPin(event.target.value)} maxLength={8} className="mt-2 max-w-sm" />
        </label>
        <div className="mb-4 space-y-2">
          {admins.map((p: any) => (
            <div
              key={p.id}
              className="flex items-center justify-between gap-3 rounded-xl border p-3"
            >
              <div>
                <p className="font-semibold">
                  {p.name}
                  {p.id === data.user.id ? " · Dig" : ""}
                </p>
                <p className="text-sm text-slate-500">
                  Medlemsnr. #{p.memberNo}
                </p>
              </div>
              {p.id !== data.user.id && (
                <Button
                  disabled={busy || !adminPin || adminCount <= 1}
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    changeAdmin(p.id, false)
                  }
                >
                  Fjern som administrator
                </Button>
              )}
            </div>
          ))}
        </div>
        <p className="mb-3 text-sm font-medium text-slate-600">
          {adminCount} af 4 administratorpladser er i brug.
        </p>
        {adminCount < 4 && (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Select value={selected} onValueChange={setSelected}>
              <SelectTrigger className="sm:max-w-sm">
                <SelectValue placeholder="Vælg en registreret spiller" />
              </SelectTrigger>
              <SelectContent>
                {candidates.map((p: any) => (
                  <SelectItem key={p.id} value={String(p.id)}>
                    {p.name} · #{p.memberNo}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              disabled={busy || !selected || !adminPin}
              onClick={addAdmin}
              className="bg-[#13375e]"
            >
              Gør til administrator
            </Button>
          </div>
        )}
        {!candidates.length && adminCount < 4 && (
          <p className="text-sm text-slate-500">
            Der kommer flere valgmuligheder, når andre spillere har oprettet
            deres profil.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function PlayerLists({ data, view, setView, act, busy }: any) {
  const statuses: Record<string,string> = { active: "Tilmeldt", waitlist: "Venteliste", cancelled: "Afbud", not_registered: "Ikke tilmeldt" };
  const sortedRows = (view === "current" ? data.signups.map((row:any)=>({...row,event:data.event})) : [...data.signupHistory])
    .sort((a:any,b:any)=>a.player.name.trim().localeCompare(b.player.name.trim(), "da", { sensitivity: "base" }));
  const rows = sortedRows.filter((row:any)=>row.signup.status !== "not_registered");
  const notRegistered = sortedRows.filter((row:any)=>row.signup.status === "not_registered");
  return <Card className="gap-3 border-[#a9c9b6] py-3">
    <CardHeader className="flex flex-row items-center justify-between gap-3 px-3">
      <CardTitle>Spillerlister</CardTitle>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={busy || !rows.length}
        className="h-8 border-[#13375e] text-[#13375e]"
        onClick={async () => {
          const response = await fetch("/api/app", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ action: "export_signups" }),
          });

          if (!response.ok) {
            const body = await response.json().catch(() => ({})) as { error?: string };
            throw new Error(body.error || "Eksporten kunne ikke genereres.");
          }

          const blob = await response.blob();
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = url;
          link.download = "AabenBane.xlsx";
          document.body.appendChild(link);
          link.click();
          link.remove();
          URL.revokeObjectURL(url);
        }}
      >
        <Download className="mr-2 h-4 w-4" />
        Eksportér
      </Button>
    </CardHeader>
    <CardContent className="px-3">
      <div className="mb-2 flex gap-1 rounded-lg bg-[#edf1f7] p-1">
        {[["current",`Denne fredag (${data.signups.filter((row:any)=>row.signup.status !== "not_registered").length})`],["history",`Tidligere (${data.signupHistory.length})`]].map(([value,label])=><button key={value} onClick={()=>setView(value)} className={`rounded-md px-3 py-1 text-xs font-semibold ${view===value ? "bg-white text-[#13375e] shadow-sm" : "text-slate-600"}`}>{label}</button>)}
      </div>
      {!rows.length ? <p className="py-3 text-sm text-slate-500">Der er ingen tilmeldinger på listen endnu.</p> : <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead><tr className="border-b text-slate-500">{["Status","Navn","CR","Timer","Antal mulige tider","Ønskede tider","Tilmeldingsrækkefølge"].map(label=><th key={label} className="px-2 py-0.5 font-medium">{label}</th>)}</tr></thead>
          <tbody>{rows.map(({signup,player,event}:any)=><tr key={`${event.id}-${player.id}`} className="border-b last:border-0">
            <td className="px-2 py-0.5"><div className="flex items-center gap-1"><select aria-label={`Status for ${player.name}`} title={!signup.id ? "Medlemmet skal først angive timer og mulige tider." : undefined} value={signup.status} disabled={busy || !signup.id} style={{ fontSize: "inherit" }} className="h-6 rounded border bg-white px-1 py-0 text-xs leading-tight" onChange={e=>act({action:"set_signup_status",signupId:signup.id,status:e.target.value})}>
              {Object.entries(statuses).filter(([value])=>value!=="not_registered").map(([value,label])=><option key={value} value={value}>{label}</option>)}
            </select><EditSignupButton signup={signup} eventId={event.id} name={player.name} times={data.times} busy={busy} disabled={view!=='current'||!signup.id} act={act}/></div></td>
            <td className="whitespace-nowrap px-2 py-0.5 font-semibold">{player.name}</td>
            <td className="whitespace-nowrap px-2 py-0.5">{player.christinRanking == null ? "–" : `${player.christinRanking} ${CR_LABELS[player.christinRanking]}`}</td>
            <td className="px-2 py-0.5">{signup.nHours}</td>
            <td className="px-2 py-0.5">{signup.nPossible}</td>
            <td className="whitespace-nowrap px-2 py-0.5">{signup.szPossible.join(", ")}</td>
            <td className="px-2 py-0.5">{signup.nHours > 0 ? signup.signupOrder ?? "–" : "–"}</td>
          </tr>)}</tbody>
        </table>
      </div>}
      {view === "current" && <section className="mt-4 border-t pt-3" aria-label="Ikke tilmeldt">
        <h3 className="mb-2 text-sm font-semibold">Ikke tilmeldt ({notRegistered.length})</h3>
        {!notRegistered.length ? <p className="text-xs text-slate-500">Alle medlemmer har registreret en tilmelding eller et afbud.</p> : <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead><tr className="border-b text-slate-500">{["Status","Navn","CR","Timer","Antal mulige tider","Ønskede tider","Tilmeldingsrækkefølge"].map(label=><th key={label} className="px-2 py-0.5 font-medium">{label}</th>)}</tr></thead>
            <tbody>{notRegistered.map(({player}:any)=><tr key={player.id} className="border-b last:border-0">
              <td className="whitespace-nowrap px-2 py-0.5">Ikke tilmeldt</td>
              <td className="whitespace-nowrap px-2 py-0.5 font-semibold">{player.name}</td>
              <td className="whitespace-nowrap px-2 py-0.5">{player.christinRanking == null ? "–" : `${player.christinRanking} ${CR_LABELS[player.christinRanking]}`}</td>
              <td className="px-2 py-0.5">0</td><td className="px-2 py-0.5">0</td>
              <td className="px-2 py-0.5">–</td><td className="px-2 py-0.5">–</td>
            </tr>)}</tbody>
          </table>
        </div>}
      </section>}
    </CardContent>
  </Card>;
}
function EditMatch({ match, data, act, done }: any) {
  const [ids, setIds] = useState<number[]>(JSON.parse(match.playerIds)),
    [court, setCourt] = useState(String(match.court)),
    [time, setTime] = useState(match.startTime),
    [locked, setLocked] = useState(match.locked);
  return (
    <div className="rounded-2xl border-2 border-[#13375e] bg-[#f6f8fb] p-4">
      <p className="mb-3 font-bold text-[#13375e]">Rediger kamp</p>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Tidspunkt</Label>
          <Select value={time} onValueChange={value=>{setTime(value);setCourt('');}}>
            <SelectTrigger className="mt-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {data.times.map((t: string) => (
                <SelectItem key={t} value={t}>
                  {playTimeLabel(t)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor={`court-${match.id}`}>Bane</Label>
          <select id={`court-${match.id}`} className="mt-1 h-10 w-full rounded-md border px-3" value={court} onChange={e=>setCourt(e.target.value)}>
            <option value="">Vælg bane</option>
            {(data.slots ?? []).filter((s:{startTime:string})=>s.startTime===time).map((s:{court:number})=><option key={s.court} value={String(s.court)}>Bane {s.court}</option>)}
          </select>
        </div>
      </div>
      <p className="mb-1 mt-4 text-sm font-semibold">Spillere</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {ids.map((id, i) => (
          <Select
            key={i}
            value={String(id)}
            onValueChange={(v) =>
              setIds(ids.map((x, n) => (n === i ? Number(v) : x)))
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {data.players.map((p: any) => (
                <SelectItem key={p.id} value={String(p.id)}>
                  {p.name} · {p.adminLevel ?? p.selfLevel}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ))}
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm">
        <Checkbox
          checked={locked}
          onCheckedChange={(v) => setLocked(Boolean(v))}
        />
        <Lock className="h-4 w-4" />
        Lås kampen
      </label>
      <div className="mt-4 flex gap-2">
        <Button
          size="sm"
          onClick={async () => {
            await act({
              action: "update_match",
              id: match.id,
              court,
              startTime: time,
              playerIds: ids,
              locked,
            });
            done();
          }}
        >
          Gem ændringer
        </Button>
        <Button size="sm" variant="ghost" onClick={done}>
          Annuller
        </Button>
      </div>
    </div>
  );
}
function Field({ label, ...props }: any) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={props.name}>{label}</Label>
      <Input id={props.name} required {...props} />
    </div>
  );
}
function SelectField({ name, label, options }: any) {
  return (
    <div className="grid gap-2">
      <Label>{label}</Label>
      <select
        name={name}
        required
        defaultValue=""
        className="h-10 rounded-md border border-input bg-transparent px-3"
      >
        <option value="" disabled>
          Vælg
        </option>
        {options.map((o: string) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </div>
  );
}







function CrReviewCount({players = []}: {players?: MemberProfile[]}) {
  const count = players.filter(player => !player.crReviewedAt).length;
  return count > 0 ? <Badge className="ml-2 bg-amber-100 text-amber-900" aria-label={`${count} medlemmer med CR til gennemgang`}>{count} nye</Badge> : null;
}

function CrReviewControl({player,act,busy}: {player:MemberProfile & {id:number;name:string};act:AppAction;busy:boolean}) {
  const [cr, setCr] = useState(player.christinRanking == null ? '' : String(player.christinRanking));
  const changed = cr !== (player.christinRanking == null ? '' : String(player.christinRanking));
  return <form className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5" onSubmit={event => {
    event.preventDefault();
    if (cr) void act({action:'approve_cr',playerId:player.id,christinRanking:Number(cr)});
  }}>
    <Label className="text-xs" htmlFor={`cr-${player.id}`}>CR</Label>
    <select id={`cr-${player.id}`} aria-label={`CR for ${player.name}`} disabled={busy} value={cr} onChange={event=>setCr(event.target.value)} className="h-10 min-w-0 rounded-md border px-1.5 text-base sm:text-sm">
      <option value="">Vælg CR</option>{[1,2,3,4,5,6,7,8,9].map(value=><option key={value} value={value}>{`${value}  ${CR_LABELS[value]}`}</option>)}
    </select>
    {(!player.crReviewedAt || changed) ? <Button type="submit" className="h-10 px-2 text-xs" aria-label={changed ? 'Gem og godkend CR' : 'Godkend CR'} disabled={busy || !cr}><span className="sm:hidden">Godkend</span><span className="hidden sm:inline">{changed ? 'Gem og godkend CR' : 'Godkend CR'}</span></Button> : <span className="text-xs text-green-800" title="CR godkendt"><Check className="size-4" aria-hidden="true"/><span className="sr-only">CR godkendt</span></span>}
  </form>;
}

function MembersPanel({data,act,busy}:any) {
  const [search, setSearch] = useState('');
  const query = search.trim().toLocaleLowerCase('da-DK');
  const allMembersEmail = bccMailtoHref(data.players.map((player: {email?:string}) => player.email));
  const sortedMembers = [...(data.players ?? [])].filter(player => `${player.firstName} ${player.lastName}`.toLocaleLowerCase('da-DK').includes(query)).sort((a, b) => Number(Boolean(a.crReviewedAt)) - Number(Boolean(b.crReviewedAt)) || a.name.localeCompare(b.name, 'da'));
  return (
      <Card className="border-[#dce9e1]">
        <CardHeader><div className="flex flex-wrap items-center justify-between gap-3"><CardTitle>Medlemmer og CR<CrReviewCount players={data.players}/></CardTitle>
          {allMembersEmail ? <Button asChild variant="outline"><a href={allMembersEmail}><Mail className="mr-2 size-4" aria-hidden="true"/>E-mail alle medlemmer</a></Button> : <Button variant="outline" disabled>E-mail alle medlemmer</Button>}
        </div><CardDescription>Sletning håndteres under Privatliv &amp; inaktive profiler.</CardDescription><CardDescription>Medlemmer med CR til gennemgang står øverst. Godkend den automatiske CR, eller ret værdien og vælg “Gem og godkend CR”. Medlemmet kan tilmelde sig imens. CR er kun synlig for administratorer.</CardDescription></CardHeader>
        <CardContent className="space-y-2 px-3 sm:px-6">
          <Label htmlFor="member-search">Fornavn Efternavn</Label>
          <p className="text-sm">{data.players.filter((p:any)=>p.birthYear!=null).length} af {data.players.length} medlemmer har angivet fødselsår.</p>
          <details><summary className="cursor-pointer text-sm font-medium">Mangler fødselsår ({data.players.filter((p:any)=>p.birthYear==null).length})</summary><ul className="space-y-2 py-2">{data.players.filter((p:any)=>p.birthYear==null).map((p:any)=><li key={p.id} className="flex items-center justify-between gap-2 text-sm"><span>{p.name} · #{p.memberNo}</span><EditMemberDialog player={p} act={act} busy={busy} members={data.players}/></li>)}</ul></details>
          <Input id="member-search" type="search" placeholder="Søg efter navn…" value={search} onChange={event => setSearch(event.target.value)} />
          {!sortedMembers.length && <p role="status" className="text-sm text-slate-600">Ingen medlemmer matcher søgningen.</p>}
          {sortedMembers.map((player: MemberProfile & {id:number;name:string;christinRanking:number|null}) => <div key={player.id} className="min-w-0 space-y-1.5 rounded-lg border px-2.5 py-2">
            <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="text-sm font-semibold leading-5 [overflow-wrap:anywhere]">{player.firstName} {player.lastName}</p><p className="text-xs leading-4 text-slate-600">#{player.memberNo} · Egen ranking: {player.selfLevel}</p></div>
            {!player.crReviewedAt && <Badge className="shrink-0 bg-amber-100 px-1.5 text-[10px] text-amber-900">CR til gennemgang</Badge>}</div>
            <div className="flex items-center gap-1.5">
            <CrReviewControl key={`${player.id}:${player.christinRanking}:${player.crReviewedAt}`} player={player} act={act} busy={busy}/>
            <div className="flex shrink-0 gap-1">
            <EditMemberDialog player={player} act={act} busy={busy} members={data.players}/>
            </div></div>
            <details className="text-xs text-slate-600"><summary className="cursor-pointer py-1 leading-5">Kontakt og oplysninger</summary>
              <div className="space-y-1 pb-1 pt-1 [overflow-wrap:anywhere]"><p>{player.email || 'Ingen e-mailadresse'}</p>
              {player.phone && <p>{player.phoneCountryCode ?? '+45'} {player.phone}</p>}
              {player.createdAt && <p>Oprettet {new Date(player.createdAt.includes('T') ? player.createdAt : player.createdAt.replace(' ', 'T') + 'Z').toLocaleDateString('da-DK', {timeZone:'Europe/Copenhagen'})}</p>}
              </div>
            </details>
          </div>)}
        </CardContent>
      </Card>
  );
}

function SuperAdminPanel({data,act,busy}:any){
 const [testEmailResult,setTestEmailResult]=useState('');
 if(!data.user.isSuperAdmin)return null;
 return <section className="space-y-6" aria-label="SuperAdmin"><h2 className="text-2xl font-bold">SuperAdmin</h2>
      <ForbiddenPairsForm key={JSON.stringify(data.forbiddenMemberPairs)} pairs={data.forbiddenMemberPairs??[]} members={data.players??[]} act={act} busy={busy}/>
      <AdminMfaReset members={data.players??[]} ownId={data.user.id} act={act} busy={busy}/>
      {data.event&&<OptimizerDefaultsForm
        action="set_event_optimizer_weights"
        title="Optimerings-faktorer"
        savedText="Optimerings-faktorerne er gemt."
        description={`Faktorerne gælder ${data.arrangement?.name??'Åben Bane Aften'} den ${niceDate(data.event.date)}.`}
        descriptions={data.optimizerDescriptions}
        key={`${data.event.id}:${JSON.stringify(data.optimizerWeights)}`}
        defaults={data.optimizerWeights}
        act={body=>act({...body,eventId:data.event.id})}
        busy={busy}
      />}
      <OptimizerPrioritiesForm key={JSON.stringify(data.optimizerPriorities)} defaults={data.optimizerPriorities} act={act} busy={busy} />
      <OptimizerResourcesForm key={JSON.stringify(data.optimizerResources)} defaults={data.optimizerResources} act={act} busy={busy} />
      {data.event&&data.arrangement?.format!=='new_year'&&<ChatGptProposal data={data} act={act} busy={busy}/>}
      <OptimizerDefaultsForm descriptions={data.optimizerDescriptions} key={JSON.stringify(data.optimizerDefaults)} defaults={data.optimizerDefaults} act={act} busy={busy} />
      <Card className="border-[#dce9e1]">
        <CardHeader>
          <CardTitle>Test e-mail</CardTitle>
          <CardDescription>
            Kontrollér e-mailfunktionen, før kampplanen sendes til spillerne.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-slate-700">Modtager: {data.user.email || "Ingen e-mailadresse angivet"}</p>
          <Button
            disabled={busy}
            variant="outline"
            onClick={async () => {
              setTestEmailResult("");
              if (await act({ action: "send_test_email" })) {
                setTestEmailResult(`Testmailen er sendt til ${data.user.email}.`);
              }
            }}
          >
            <Mail className="mr-2 h-4 w-4" />
            Send testmail
          </Button>
          {testEmailResult && (
            <p className="rounded-xl bg-[#f0f3f8] p-3 text-sm font-semibold text-[#13375e]">
              {testEmailResult}
            </p>
          )}
        </CardContent>
      </Card>
</section>;
}

function ChatGptProposal({data,act,busy}:any){
  const [kampplanPrompt,setKampplanPrompt]=useState('');
  const [promptError,setPromptError]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    fetch('/api/superadmin/prompt',{cache:'no-store',signal:controller.signal}).then(response=>{
      if(!response.ok)throw Error('Prompten kunne ikke hentes. Genindlæs siden og prøv igen.');
      return response.text();
    }).then(text=>{if(!text.trim())throw Error('Promptfilen er tom.');setKampplanPrompt(text);}).catch(error=>{
      if(!controller.signal.aborted)setPromptError(error instanceof Error?error.message:'Prompten kunne ikke hentes.');
    });
    return()=>controller.abort();
  },[]);
  return <Card className="border-[#dce9e1]"><CardHeader><CardTitle>ChatGPT-forslag til kampplan</CardTitle><CardDescription>Alternativ manuel arbejdsgang med den lokale promptskabelon.</CardDescription></CardHeader><CardContent className="space-y-3">
    {kampplanPrompt?<Button disabled={busy} className="bg-[#13375e]" onClick={async()=>{
      const tab=window.open('about:blank','_blank');if(tab)tab.opener=null;
      try{if(await act({action:'remove_kampplan',eventId:data.event.id})){
        const url='https://chatgpt.com/?q='+encodeURIComponent(kampplanPrompt);
        if(tab)tab.location.href=url;else window.location.href=url;
      }else tab?.close();}catch{tab?.close();}
    }}><Sparkles className="mr-2 h-4 w-4"/>Foreslå kampe</Button>:<Button disabled>{promptError?'Foreslå kampe':'Henter prompt…'}</Button>}
    {promptError&&<p role="alert" className="text-sm text-red-700">{promptError}</p>}
    <p className="text-sm text-slate-600">Åbner ChatGPT i en ny fane med prompten. Vedhæft selv den eksporterede Excel-fil med tilmeldingerne. Download derefter KampPlan.xlsx fra ChatGPT, og importér den under Kampplan Admin.</p>
    <details className="text-sm text-slate-600"><summary className="cursor-pointer">Hvis prompten ikke kommer med, kan du kopiere den her</summary><textarea aria-label="Prompt til kampplan" readOnly value={kampplanPrompt} onFocus={event=>event.currentTarget.select()} className="mt-2 h-60 w-full rounded-md border p-3"/></details>
  </CardContent></Card>;
}
