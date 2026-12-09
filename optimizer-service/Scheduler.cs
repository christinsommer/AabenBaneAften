using Google.OrTools.Sat;
using System.Diagnostics;

namespace HIkOptimizer;

public record Player(int Id, string MemberNo, int Cr, string Gender, int? Age, string[] Availability, int RequestedHours, int SignupOrder, string Status, long? SpouseNo = null, int? SpouseMode = null);
public record Slot(int Court, string StartTime);
public record Match(int Court, string StartTime, int[] Team1, int[] Team2);
public record HistoryMatch(int[] Team1, int[] Team2);
public record Round(string Date, HistoryMatch[] Matches);
public record Weights(int FactorMatchDifference = 40, int FactorSameTeamLastWeek = 20, int FactorSameTeam3Weeks = 10, int FactorOpponentLastWeek = 5, int FactorDoubleSameSex = 5, int FactorSingle = 10, int Factor3OfAKind = 30, int FactorAge = 0, int FactorSameTeamDifference = 15, int FactorDistanceSameTeamA = 2, int FactorOpponentThisWeek = 5);
public record OptimizerResources(int Cpu = 4, int Seconds = 600);
public record OptimizerPriority(string Id, bool? Enabled);
public record TournamentTiming(int RoundCount = 3, int MatchMinutes = 35, int IntervalMinutes = 5);
public record Input(Player[] Players, Slot[] Slots, Round[] History, Match[] Locked, Weights Weights, OptimizerResources? OptimizerResources = null, string[][]? ForbiddenMemberPairs = null, OptimizerPriority[]? OptimizerPriorities = null, string? Format = null, TournamentTiming? TournamentTiming = null);
public record Stage(string Name, long Value, string Status);
public record Result(Match[] Matches, string Status, Stage[] Stages, long Score, double Seconds, int PriorityProtocol = 1, int FormatProtocol = 3, int? AllocatedMatches = null, bool FallbackFromThreeInfeasible = false);
public sealed class InfeasiblePlanException(string message) : ArgumentException(message);

public static class Scheduler
{
    public static readonly string[] PriorityIds = ["active:1", "active:2", "active:3", "active:signupOrder", "waitlist:1", "waitlist:2", "waitlist:3", "waitlist:signupOrder", "matches", "score", "early", "courts"];
    public static OptimizerPriority[] DefaultPriorities() => PriorityIds.Select(id => new OptimizerPriority(id, true)).ToArray();
    static int Minutes(string time) => TimeOnly.ParseExact(time, "HH:mm").Hour * 60 + TimeOnly.ParseExact(time, "HH:mm").Minute;
    static string Pair(int a, int b) => a < b ? $"{a}:{b}" : $"{b}:{a}";
    static bool PointsTo(Player a, Player b) => a.SpouseNo is not null && long.TryParse(b.MemberNo, out var number) && a.SpouseNo == number;
    static bool Together(Player a, Player b) => a.SpouseMode == 2 && PointsTo(a,b) || b.SpouseMode == 2 && PointsTo(b,a);
    static bool Forbidden(Input input, Player a, Player b) => !Together(a,b) && Math.Abs(a.Cr - b.Cr) > 3 ||
        (input.ForbiddenMemberPairs ?? [])
            .Any(pair => a.MemberNo == pair[0] && b.MemberNo == pair[1] || a.MemberNo == pair[1] && b.MemberNo == pair[0]);

    static void SetHint(CpModel model, CpSolver solver)
    {
        model.ClearHints();
        model.Model.SolutionHint = new PartialVariableAssignment();
        var solution = solver.Response?.Solution ?? throw new InvalidOperationException("CP-SAT returned no assignment.");
        model.Model.SolutionHint.Vars.AddRange(Enumerable.Range(0, solution.Count));
        model.Model.SolutionHint.Values.AddRange(solution);
    }

    public static Result Solve(Input input, double? seconds = null, CancellationToken cancellation = default)
    {
        var resources = input.OptimizerResources ?? new OptimizerResources();
        if (resources.Cpu is < 1 or > 32 || resources.Seconds is < 1 or > 900)
            throw new ArgumentException("CPU skal være 1–32 og tid 1–900 sekunder.");
        if(input.Format is not (null or "weekly" or "new_year"))throw new ArgumentException("Ukendt kampformat.");
        double budget=seconds ?? resources.Seconds;
        if(input.Format!="new_year")return SolveWithResources(input,budget,resources.Cpu,cancellation);
        var timer=Stopwatch.StartNew();
        try {return SolveWithResources(input,budget,resources.Cpu,cancellation,3) with {AllocatedMatches=3};}
        catch(InfeasiblePlanException) {
            // Only a proof of infeasibility permits fallback; timeout/unknown does not.
            var remaining=budget-timer.Elapsed.TotalSeconds;
            if(remaining<0.1)throw new ArgumentException("Tre kampe er umuligt, men tiden rakte ikke til at undersøge to. Prøv igen.");
            try {return SolveWithResources(input,remaining,resources.Cpu,cancellation,2) with {AllocatedMatches=2,FallbackFromThreeInfeasible=true,Seconds=timer.Elapsed.TotalSeconds};}
            catch(InfeasiblePlanException) {throw new ArgumentException("Der kan hverken gives tre eller to kampe til alle. Kontrollér antal deltagere, baner og kampregler.");}
        }
    }

    static Result SolveWithResources(Input input, double seconds, int cpu, CancellationToken cancellation, int? equalMatches = null)
    {
        var priorities = input.OptimizerPriorities ?? DefaultPriorities();
        if (priorities.Length != PriorityIds.Length || priorities.Any(p => p is null || p.Enabled is null || !PriorityIds.Contains(p.Id)) || priorities.Select(p => p.Id).Distinct().Count() != PriorityIds.Length)
            throw new ArgumentException("Prioriteringen skal indeholde alle 12 mål præcis én gang med til/fra-værdier.");
        if (input.Players is null || input.Slots is null || input.History is null || input.Locked is null || input.Weights is null)
            throw new ArgumentException("Ufuldstændige beregningsdata.");
        var players = input.Players;
        bool tournament=input.Format=="new_year";
        var timing=input.TournamentTiming??new TournamentTiming();
        if(tournament&&(timing.RoundCount is < 2 or > 32||timing.MatchMinutes is < 1 or > 240||timing.IntervalMinutes is < 0 or > 60))
            throw new ArgumentException("Ugyldigt antal runder, spilletid eller opvarmnings-/skiftetid.");
        int matchMinutes=tournament?timing.MatchMinutes:60,changeover=tournament?timing.IntervalMinutes:0,
            maxRest=tournament?timing.MatchMinutes+2*timing.IntervalMinutes:30;
        int occupiedMinutes=matchMinutes+changeover;
        if (input.ForbiddenMemberPairs is { } pairs && (pairs.Length > 1000 || pairs.Any(pair => pair is null || pair.Length != 2 || pair.Any(string.IsNullOrWhiteSpace) || pair[0] == pair[1])))
            throw new ArgumentException("Ugyldige spillerpar.");
        if (players.Length > 200 || input.Slots.Length > 32 || input.History.Length > 3 || players.Select(p => p.Id).Distinct().Count() != players.Length)
            throw new ArgumentException("Ugyldigt antal spillere, banetider eller historikrunder.");
        var w = input.Weights;
        if(tournament) {
            var starts=input.Slots.Select(s=>Minutes(s.StartTime)).Distinct().Order().ToArray();
            if(starts.Length!=timing.RoundCount||starts.Skip(1).Where((time,index)=>time-starts[index]!=matchMinutes+changeover).Any()||starts[^1]+matchMinutes>=1440||input.History.Length!=0)
                throw new ArgumentException("Turneringens runder skal følge de angivne spilletider uden fælles historik.");
            if(players.Any(p=>p.RequestedHours!=Math.Min(3,timing.RoundCount)||p.Availability is null||p.Availability.Distinct().Count()!=timing.RoundCount||p.Availability.Any(time=>!input.Slots.Any(s=>s.StartTime==time))))
                throw new ArgumentException("En turneringsdeltager skal være til rådighed i alle runder.");
        }
        if (new[] {w.FactorOpponentThisWeek, w.FactorDistanceSameTeamA, w.FactorMatchDifference, w.FactorSameTeamDifference, w.FactorSameTeamLastWeek, w.FactorSameTeam3Weeks, w.FactorOpponentLastWeek, w.FactorDoubleSameSex, w.FactorSingle, w.Factor3OfAKind, w.FactorAge}.Any(v => Math.Abs((long)v) > 1_000_000))
            throw new ArgumentException("Ugyldige vægte.");
        foreach (var p in players)
            if (p.Cr is < 1 or > 9 || p.RequestedHours is < 1 or > 3 || p.SignupOrder < 1 || p.Gender is not ("M" or "K") || p.Status is not ("active" or "waitlist") || p.Availability is null || p.Age is < 0 or > 120)
                throw new ArgumentException("En spiller mangler gyldige tilmeldings-, CR-, køns- eller aldersoplysninger.");

        var timer = Stopwatch.StartNew();
        foreach (var p in players) {
            if ((p.SpouseNo is not null || p.SpouseMode is not null) &&
                (p.SpouseNo is null or <= 0 || p.SpouseMode is not (1 or 2) || PointsTo(p,p)))
                throw new ArgumentException("Ugyldig partnerbetingelse.");
            if (players.Count(q => PointsTo(p,q)) > 1) throw new ArgumentException("Partnerens medlemsnummer er ikke entydigt.");
        }
        var model = new CpModel();
        var slots = input.Slots.OrderBy(s => s.StartTime).ToArray();
        var byId = players.Select((p, i) => (p.Id, i)).ToDictionary(x => x.Id, x => x.i);
        var x = new BoolVar[players.Length, slots.Length, 2];
        var present = new BoolVar[players.Length, slots.Length];
        var used = new BoolVar[slots.Length];
        var doubles = new BoolVar[slots.Length];
        var score = LinearExpr.NewBuilder();
        var recentPartners = new HashSet<string>();
        var lastPartners = new HashSet<string>();
        var lastOpponents = new HashSet<string>();
        for (int r = 0; r < input.History.Length; r++)
            foreach (var match in input.History[r].Matches)
            {
                foreach (var team in new[] { match.Team1, match.Team2 })
                    if (team.Length == 2) { recentPartners.Add(Pair(team[0], team[1])); if (r == 0) lastPartners.Add(Pair(team[0], team[1])); }
                if (r == 0) foreach (int a in match.Team1) foreach (int b in match.Team2) lastOpponents.Add(Pair(a, b));
            }

        BoolVar Both(BoolVar a, BoolVar b, string name)
        {
            var v = model.NewBoolVar(name);
            model.Add(v <= a); model.Add(v <= b); model.Add(v >= a + b - 1);
            return v;
        }
        for (int s = 0; s < slots.Length; s++)
        {
            used[s] = model.NewBoolVar($"used{s}"); doubles[s] = model.NewBoolVar($"double{s}");
            model.Add(doubles[s] <= used[s]);
            if (tournament || Minutes(slots[s].StartTime) < Minutes("20:30")) model.Add(doubles[s] == used[s]);
            for (int p = 0; p < players.Length; p++)
            {
                present[p, s] = model.NewBoolVar($"p{p}s{s}");
                for (int t = 0; t < 2; t++) x[p, s, t] = model.NewBoolVar($"p{p}s{s}t{t}");
                model.Add(present[p, s] == x[p, s, 0] + x[p, s, 1]);
                if (!players[p].Availability.Contains(slots[s].StartTime)) model.Add(present[p, s] == 0);
            }
            LinearExpr TeamSum(int team, Func<Player, int> value) => LinearExpr.WeightedSum(
                Enumerable.Range(0, players.Length).Select(p => x[p, s, team]), players.Select(value));
            for (int t = 0; t < 2; t++) model.Add(TeamSum(t, _ => 1) == used[s] + doubles[s]);
            var balance = model.NewIntVar(0, 18, $"balance{s}");
            model.AddAbsEquality(balance, TeamSum(0, p => p.Cr) - TeamSum(1, p => p.Cr));
            var women = model.NewIntVar(0, 4, $"women{s}");
            model.Add(women == TeamSum(0, p => p.Gender == "K" ? 1 : 0) + TeamSum(1, p => p.Gender == "K" ? 1 : 0));
            var mix = model.NewIntVar(-1_000_000, 1_000_000, $"mix{s}");
            model.AddAllowedAssignments(new IntVar[] { used[s], doubles[s], women, mix }).AddTuples(new long[,] {
                {0,0,0,0}, {1,0,0,w.FactorSingle}, {1,0,1,w.FactorSingle}, {1,0,2,w.FactorSingle}, {1,1,0,w.FactorDoubleSameSex}, {1,1,1,w.Factor3OfAKind}, {1,1,2,0}, {1,1,3,w.Factor3OfAKind}, {1,1,4,w.FactorDoubleSameSex}
            });
            var twoWomen = model.NewBoolVar($"twoWomen{s}");
            model.Add(women == 2).OnlyEnforceIf(twoWomen); model.Add(women != 2).OnlyEnforceIf(twoWomen.Not());
            model.Add(TeamSum(0, p => p.Gender == "K" ? 1 : 0) == 1).OnlyEnforceIf(new ILiteral[] { doubles[s], twoWomen });
            score.AddTerm(used[s], 100).AddTerm(balance, -w.FactorMatchDifference).AddTerm(mix, -1);
            // Swapping teams cannot change the score. Avoid searching both labels,
            // except where a locked match explicitly fixes them.
            if (!input.Locked.Any(m => m.Court == slots[s].Court && m.StartTime == slots[s].StartTime))
                model.Add(TeamSum(0, p => byId[p.Id] + 1) <= TeamSum(1, p => byId[p.Id] + 1));
            if (w.FactorAge != 0)
            {
                var ageBalance = model.NewIntVar(0, 240, $"ageBalance{s}");
                var rawAgeBalance = model.NewIntVar(0, 240, $"rawAgeBalance{s}");
                model.AddAbsEquality(rawAgeBalance, TeamSum(0, p => p.Age ?? 0) - TeamSum(1, p => p.Age ?? 0));
                var unknownAge = model.NewBoolVar($"unknownAge{s}");
                var unknownCount = TeamSum(0, p => p.Age is null ? 1 : 0) + TeamSum(1, p => p.Age is null ? 1 : 0);
                model.Add(unknownCount > 0).OnlyEnforceIf(unknownAge);
                model.Add(unknownCount == 0).OnlyEnforceIf(unknownAge.Not());
                model.Add(ageBalance == 0).OnlyEnforceIf(unknownAge);
                model.Add(ageBalance == rawAgeBalance).OnlyEnforceIf(unknownAge.Not());
                score.AddTerm(ageBalance, -w.FactorAge);
            }
            for (int p = 0; p < players.Length; p++) for (int q = p + 1; q < players.Length; q++)
            {
                if (Forbidden(input, players[p], players[q])) { model.Add(present[p, s] + present[q, s] <= 1); continue; }
                if (!players[p].Availability.Contains(slots[s].StartTime) || !players[q].Availability.Contains(slots[s].StartTime)) continue;
                if (!Together(players[p],players[q]) && Math.Min(players[p].Cr, players[q].Cr) <= 4 && Math.Abs(players[p].Cr - players[q].Cr) > w.FactorDistanceSameTeamA)
                    for (int t = 0; t < 2; t++) model.Add(x[p, s, t] + x[q, s, t] <= 1);
                var key = Pair(players[p].Id, players[q].Id);
                long partnerPenalty = (lastPartners.Contains(key) ? w.FactorSameTeamLastWeek : 0L)
                    + (Together(players[p],players[q]) ? 0 : (long)w.FactorSameTeamDifference * Math.Abs(players[p].Cr - players[q].Cr))
                    + (recentPartners.Contains(key) ? w.FactorSameTeam3Weeks : 0L)
                    + (w.FactorAge != 0 && players[p].Age.HasValue && players[q].Age.HasValue ? (long)w.FactorAge * Math.Abs(players[p].Age!.Value - players[q].Age!.Value) : 0);
                long opponentPenalty = lastOpponents.Contains(key) ? w.FactorOpponentLastWeek : 0;
                if (partnerPenalty != 0 || opponentPenalty != 0)
                {
                    for (int t = 0; t < 2; t++) score.AddTerm(Both(x[p, s, t], x[q, s, t], $"partners{p}:{q}:{s}:{t}"), opponentPenalty - partnerPenalty);
                    if (opponentPenalty != 0) score.AddTerm(Both(present[p, s], present[q, s], $"opponents{p}:{q}:{s}"), -opponentPenalty);
                }
            }
        }
        for (int p = 0; p < players.Length; p++) for (int q = p + 1; q < players.Length; q++) {
            if (!PointsTo(players[p],players[q]) && !PointsTo(players[q],players[p])) continue;
            if (Together(players[p],players[q])) {
                for (int s = 0; s < slots.Length; s++) for (int t = 0; t < 2; t++)
                    model.Add(x[p,s,t] == x[q,s,t]);
            } else {
                // Match each spouse hour to exactly one hour within 30 minutes.
                // One nearby hour cannot cover two of the other spouse's hours.
                var times = slots.Select(s => s.StartTime).Distinct().ToArray();
                var links = new List<(string A, string B, BoolVar Selected)>();
                foreach (var a in times) foreach (var b in times)
                    if (Math.Abs(Minutes(a) - Minutes(b)) <= 30)
                        links.Add((a,b,model.NewBoolVar($"spouseHour{p}:{q}:{a}:{b}")));
                foreach (var time in times) {
                    var indices = Enumerable.Range(0,slots.Length).Where(s => slots[s].StartTime == time).ToArray();
                    model.Add(LinearExpr.Sum(links.Where(l => l.A == time).Select(l => l.Selected)) == LinearExpr.Sum(indices.Select(s => present[p,s])));
                    model.Add(LinearExpr.Sum(links.Where(l => l.B == time).Select(l => l.Selected)) == LinearExpr.Sum(indices.Select(s => present[q,s])));
                }
            }
        }
        // A pair may partner only once in this plan, except mandatory spouse teams.
        for (int p = 0; p < players.Length; p++) for (int q = p + 1; q < players.Length; q++) {
            if (Together(players[p],players[q]) || Forbidden(input, players[p],players[q])) continue;
            var partnerships = new List<BoolVar>();
            for (int s = 0; s < slots.Length; s++) {
                if (!players[p].Availability.Contains(slots[s].StartTime) || !players[q].Availability.Contains(slots[s].StartTime)) continue;
                for (int t = 0; t < 2; t++) partnerships.Add(Both(x[p,s,t],x[q,s,t],$"uniquePartners{p}:{q}:{s}:{t}"));
            }
            model.Add(LinearExpr.Sum(partnerships) <= 1);
        }
        // Penalize each unordered opponent pair's meetings beyond the first.
        if (w.FactorOpponentThisWeek != 0)
        for (int p = 0; p < players.Length; p++) for (int q = p + 1; q < players.Length; q++) {
            if (Together(players[p],players[q]) || Forbidden(input, players[p],players[q])) continue;
            var meetings = new List<BoolVar>();
            for (int s = 0; s < slots.Length; s++) {
                if (!players[p].Availability.Contains(slots[s].StartTime) || !players[q].Availability.Contains(slots[s].StartTime)) continue;
                for (int t = 0; t < 2; t++) meetings.Add(Both(x[p,s,t],x[q,s,1-t],$"weeklyOpponents{p}:{q}:{s}:{t}"));
            }
            if (meetings.Count == 0) continue;
            var repeats = model.NewIntVar(0, 2, $"opponentRepeats{p}:{q}");
            model.AddMaxEquality(repeats, new LinearExpr[] {LinearExpr.Constant(0), LinearExpr.Sum(meetings) - 1});
            score.AddTerm(repeats, -w.FactorOpponentThisWeek);
        }
        var hours = new IntVar[players.Length];
        var reached = new BoolVar[players.Length, 3];
        for (int p = 0; p < players.Length; p++)
        {
            hours[p] = model.NewIntVar(0, players[p].RequestedHours, $"hours{p}");
            model.Add(hours[p] == LinearExpr.Sum(Enumerable.Range(0, slots.Length).Select(s => present[p, s])));
            if(equalMatches is { } target)model.Add(hours[p]==target);
            // Every configured boundary is a clique of matches occupying play plus changeover time.
            foreach (var time in slots.Select(s => Minutes(s.StartTime)).Distinct())
                model.Add(LinearExpr.Sum(Enumerable.Range(0, slots.Length).Where(s => Minutes(slots[s].StartTime) <= time && Minutes(slots[s].StartTime) + occupiedMinutes > time).Select(s => present[p, s])) <= 1);
            // Distant selected matches require another selected match between them.
            // Bound consecutive starts by play time plus the format's permitted rest.
            for (int a = 0; a < slots.Length; a++) for (int b = a + 1; b < slots.Length; b++)
                if (Minutes(slots[b].StartTime) - Minutes(slots[a].StartTime) > matchMinutes+maxRest)
                    model.Add(present[p, a] + present[p, b] <= 1 + LinearExpr.Sum(
                        Enumerable.Range(0, slots.Length).Where(s =>
                            Minutes(slots[s].StartTime) > Minutes(slots[a].StartTime) &&
                            Minutes(slots[s].StartTime) < Minutes(slots[b].StartTime)).Select(s => present[p, s])));
            for (int h = 0; h < 3; h++)
            {
                reached[p, h] = model.NewBoolVar($"reached{p}:{h}");
                model.Add(hours[p] >= h + 1).OnlyEnforceIf(reached[p, h]);
                model.Add(hours[p] <= h).OnlyEnforceIf(reached[p, h].Not());
            }
        }
        for (int s = 0; s < slots.Length; s++) for (int other = s + 1; other < slots.Length; other++)
            if (slots[s].Court == slots[other].Court && Math.Abs(Minutes(slots[s].StartTime) - Minutes(slots[other].StartTime)) < occupiedMinutes)
                model.Add(used[s] + used[other] <= 1);
        foreach (var locked in input.Locked)
        {
            int s = Array.FindIndex(slots, slot => slot.Court == locked.Court && slot.StartTime == locked.StartTime);
            if (s < 0 || locked.Team1.Length != locked.Team2.Length || locked.Team1.Length is not (1 or 2)) throw new ArgumentException("Ugyldig låst kamp.");
            for (int t = 0; t < 2; t++) foreach (int id in t == 0 ? locked.Team1 : locked.Team2)
            {
                if (!byId.TryGetValue(id, out int p)) throw new ArgumentException("En låst kamp har en spiller uden tilmelding.");
                model.Add(x[p, s, t] == 1);
            }
            model.Add(doubles[s] == (locked.Team1.Length == 2 ? 1 : 0));
        }

        // Build independently selectable goals, then execute the immutable input order.
        var goals = new Dictionary<string, List<(string name, LinearExpr value)>>();
        foreach (string status in new[] { "active", "waitlist" })
        {
            var ordered = Enumerable.Range(0, players.Length).Where(p => players[p].Status == status).OrderBy(p => players[p].SignupOrder).ThenBy(p => players[p].Id).ToArray();
            for (int h = 0; h < 3; h++)
            {
                string id = $"{status}:{h + 1}";
                goals[id] = [(id, LinearExpr.Sum(ordered.Select(p => reached[p, h])))];
            }
            string queue = $"{status}:signupOrder";
            goals[queue] = [(queue, LinearExpr.WeightedSum(ordered.Select(p => hours[p]), Enumerable.Range(0, ordered.Length).Select(i => ordered.Length - i)))];
        }
        goals["matches"] = [("matches", LinearExpr.Sum(used))];
        goals["score"] = [("score", score)];
        var startTimes = slots.Select(s => s.StartTime).Distinct().ToArray();
        LinearExpr AtTime(string time) => LinearExpr.Sum(Enumerable.Range(0, slots.Length)
            .Where(s => slots[s].StartTime == time).SelectMany(s => Enumerable.Range(0, players.Length).Select(p => present[p, s])));
        goals["early"] = [];
        if (startTimes.Length <= 7)
        {
            long radix = slots.Length * 4 + 1, weight = 1;
            var early = LinearExpr.NewBuilder();
            foreach (var time in startTimes.Reverse()) { early.AddTerm(AtTime(time), weight); weight *= radix; }
            goals["early"].Add(("early:all", early));
        }
        else foreach (var time in startTimes) goals["early"].Add(($"early:{time}", AtTime(time)));
        // Rank courts within each start time; this objective must not silently
        // restore the early-time objective when it is disabled or ranked lower.
        int maxCourts = slots.GroupBy(s => s.StartTime).Select(g => g.Count()).DefaultIfEmpty(0).Max();
        goals["courts"] = [("courts", LinearExpr.WeightedSum(used, Enumerable.Range(0, slots.Length)
            .Select(s => maxCourts - slots.Take(s).Count(previous => previous.StartTime == slots[s].StartTime))))];
        var objectives = priorities.Where(p => p.Enabled == true).SelectMany(p => goals[p.Id]).ToList();
        // No optional goal is implicitly re-enabled. Still solve the hard constraints.
        if (objectives.Count == 0) objectives.Add(("feasibility", LinearExpr.Constant(0)));
        var validation = model.Validate();
        if (validation.Length > 0) throw new ArgumentException($"Ugyldig CP-SAT-model: {validation}");
        var stages = new List<Stage>();
        Match[]? best = null;
        long bestScore = 0;
        CpSolver? incumbent = null;
        foreach (var objective in objectives)
        {
            cancellation.ThrowIfCancellationRequested();
            double remaining = seconds - timer.Elapsed.TotalSeconds;
            if (remaining < 0.1) break;
            model.Maximize(objective.value);
            double stageSeconds = objective.name == "score" ? 40 : PriorityIds.Take(8).Contains(objective.name) && !objective.name.EndsWith("signupOrder") ? 10 : objective.name == "early:all" ? 10 : objective.name.StartsWith("early:") ? 2 : 5;
            stageSeconds *= Math.Max(1, seconds / 100);
            var stageEnd = Math.Min(seconds, timer.Elapsed.TotalSeconds + stageSeconds);
            CpSolver? solver = incumbent;
            var status = CpSolverStatus.Unknown;
            // Independent seeds explore different paths within the shared time budget.
            // A complete hint and a lower bound protect the best solution on restart.
            int attempts = objective.name.StartsWith("early:") ? 1 : 2;
            for (int attempt = 0; attempt < attempts; attempt++)
            {
                cancellation.ThrowIfCancellationRequested();
                double budget = (stageEnd - timer.Elapsed.TotalSeconds) / (attempts - attempt);
                if (budget < 0.1) break;
                var candidate = new CpSolver { StringParameters = $"max_time_in_seconds:{budget.ToString(System.Globalization.CultureInfo.InvariantCulture)} num_search_workers:{cpu} random_seed:{Random.Shared.Next(1, 1_000_000)} randomize_search:true" };
                using var registration = cancellation.Register(candidate.StopSearch);
                var candidateStatus = candidate.Solve(model);
                if (candidateStatus is CpSolverStatus.Optimal or CpSolverStatus.Feasible)
                {
                    if (solver is null || candidate.Value(objective.value) >= solver.Value(objective.value)) solver = candidate;
                    status = candidateStatus;
                    model.Add(objective.value >= solver.Value(objective.value));
                    SetHint(model, solver);
                    if (status == CpSolverStatus.Optimal) break;
                }
                else if (candidateStatus != CpSolverStatus.Unknown) {
                    if(candidateStatus==CpSolverStatus.Infeasible&&best is null)throw new InfeasiblePlanException("Ingen gyldig løsning. Kontrollér låste kampe.");
                    throw new ArgumentException("Ugyldig CP-SAT-model.");
                }
            }
            if (status is not (CpSolverStatus.Optimal or CpSolverStatus.Feasible))
            {
                if (best is null) throw new ArgumentException(status == CpSolverStatus.Infeasible ? "Ingen gyldig løsning. Kontrollér låste kampe." : "Ingen løsning fundet inden tidsgrænsen. Prøv igen.");
                if (status != CpSolverStatus.Unknown) throw new ArgumentException("CP-SAT kunne ikke fortsætte med den fundne løsning.");
                // A previously validated complete assignment is still feasible for this objective.
                // Keep it when search spends its budget on presolve, then try subsequent tie-breaks.
                solver = incumbent!;
                status = CpSolverStatus.Feasible;
            }
            long value = solver!.Value(objective.value);
            stages.Add(new Stage(objective.name, value, status.ToString().ToUpperInvariant()));
            bestScore = solver.Value(score);
            best = Enumerable.Range(0, slots.Length).Where(s => solver.BooleanValue(used[s])).Select(s => new Match(slots[s].Court, slots[s].StartTime,
                Enumerable.Range(0, players.Length).Where(p => solver.BooleanValue(x[p, s, 0])).Select(p => players[p].Id).ToArray(),
                Enumerable.Range(0, players.Length).Where(p => solver.BooleanValue(x[p, s, 1])).Select(p => players[p].Id).ToArray())).ToArray();
            // Later stages may improve an unproven earlier result, but never lower it.
            model.Add(objective.value >= value);
            incumbent = solver;
            SetHint(model, solver);
        }
        if (best is null) throw new ArgumentException("Ingen løsning fundet inden tidsgrænsen.");
        return new Result(best, stages.Count == objectives.Count && stages.All(s => s.Status == "OPTIMAL") ? "OPTIMAL" : "FEASIBLE", stages.ToArray(), bestScore, timer.Elapsed.TotalSeconds);
    }
}
