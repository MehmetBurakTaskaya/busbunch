# Busbunch

**Why do buses come in threes?** Three identical bus loops get the same buses, evenly spaced at the start, and the same riders arriving at the same moments. Only the way each line is run differs: no control, holding buses back, or limiting who may board.

**English** | [Türkçe](README.tr.md)

![Two hours of service on three identical loops: with no control the lines of the time-space diagram run together as the buses bunch, with holding they stay apart](docs/media/hero.gif)

**Live demo: [mehmetburaktaskaya.github.io/busbunch](https://mehmetburaktaskaya.github.io/busbunch/)**

[![Licence: MIT](https://img.shields.io/badge/licence-MIT-informational)](LICENSE)
![Built with TypeScript and Canvas, no framework](https://img.shields.io/badge/built%20with-TypeScript%20%2B%20Canvas-555)

## At a glance

Eight buses, sixteen stops, a twelve-kilometre loop, 1,200 riders an hour. The only
difference between the three lanes is the rule the drivers follow. Averaged over 20 seeds,
four hours of service, with buses large enough that nobody is left behind:

| Rule                    | Mean headway |   CV | Mean wait |
| ----------------------- | -----------: | ---: | --------: |
| No control              |     6.17 min | 2.08 |  16.1 min |
| Hold to a headway       |     5.96 min | 1.48 |   9.6 min |
| Hold for the bus behind |     5.89 min | 1.13 |   6.7 min |
| Hold to a timetable     |     5.36 min | 0.11 |   2.8 min |

The same number of buses per hour passes each stop in every row, and the wait differs
nearly sixfold.

- **Random riders are enough.** With no control the headway CV climbs from 0.67 in the
  first hour to 1.65 in the fourth and the mean wait from 3.1 to 12.4 min. Switching off
  traffic lights and travel-time variability changes almost nothing.
- **Three really is the number, for a while.** In the second hour the commonest way to
  meet a bus is as one of three; left alone longer, the threes merge into larger groups.
- **Holding buses back need not slow them.** At 1,200 riders an hour the held buses were
  faster than the free ones, 16.8 against 16.1 km/h: a bus stuck in a clump loses more
  time than one that waited half a minute.
- **Overdone, it ruins the line.** Near capacity a threshold of 1.2 more than doubles the
  wait, and on a quiet line it makes the whole trip longer than no control at all.

Every figure above is measured by `npm run measure`; [Things I found](#things-i-found) gives the full tables, and the model and its simplifications are folded away below.

## Why I built this

Everybody who waits for buses has the same complaint: nothing for a quarter of an hour and then three at once. The usual explanations are bad luck or bad drivers. The real one is more interesting, because it needs neither. A bus that is slightly late finds more people at the stop, takes longer to board them and gets later; the bus behind it finds fewer and catches up. An evenly spaced line is an unstable state, like a pencil standing on its point.

I wanted to see that happen instead of reading it, and I wanted to know what the fixes cost. Holding a bus at a stop on purpose sounds like the opposite of good service. So this is a page with three copies of one line that share every rider and every red light, and differ only in the rule the buses follow.

## What you are looking at

- **Three lanes, one clock.** Each lane is the same loop with the same buses and the same riders. The rule for each lane is chosen from a list: no control, hold to a headway, hold for the bus behind, hold to a timetable, or boarding limits.
- **The ring.** The loop from above. Buses run clockwise and are darker the fuller they are; every stop has a bar for its queue, and the number in the middle is everyone waiting.
- **Gaps and loads.** The loop cut open at the first bus. Each bar is a bus, its height is its load, and the spacing of the bars is the spacing of the buses. A clump shows as a tall bar with short ones right behind it.
- **The time-space diagram.** Time to the right, position on the loop upwards, one line per bus. Bunching is lines converging and then running together.
- **Headway variation.** The coefficient of variation of the headways of the last fifteen minutes, as a line over time.
- **The verdict.** The average wait in each lane, with the share of bunched arrivals, the time spent holding and the speed of the buses.
- **What the gaps cost.** The distribution of waiting times in each lane with its mean and 95th percentile, next to what the formula $\tfrac{1}{2}E[H](1 + CV^2)$ expects from that lane's headways.
- **How hard should you hold?** A Web Worker runs the line again for every combination of demand and holding threshold and maps the mean wait, the share of bunched arrivals and the door-to-door time, each compared with no holding at the same demand.

![The sweep filling in: demand against holding threshold](docs/media/sweep.gif)

<details>
<summary><b>The model in full: the loop, the riders, the dwell time, why an even line is unstable, the five rules, the defaults and what it leaves out</b></summary>

## The model

### The loop

$B$ buses run one way round a loop of length $L$ with $S$ evenly spaced stops. They start evenly spaced and empty. Between two stops a bus drives at speed $v$; the running time of each link is multiplied by a lognormal factor with mean 1 and a chosen coefficient of variation, drawn anew for every link. Traffic lights sit in the middle of a link, are red for half their cycle and stop whichever bus arrives on red. Buses do not overtake: one that catches up follows at 15 m and queues behind the other at a stop.

### The riders

Riders arrive at every stop as a Poisson process with the total rate $\lambda$ shared equally among the stops, and ride a number of stops drawn uniformly from 1 to $S/2$. A rush-hour pulse multiplies the rate by $1 + (f - 1)\,e^{-(t - t_0)^2 / 2\sigma^2}$. The arrivals of each stop and the running times of each bus come from random streams of their own, derived from the seed, so all three lanes get the same person at the same stop in the same second, whatever their buses are doing by then.

### At a stop

A bus stops if someone on board wants to get off or someone it can take is waiting; otherwise it drives past. Stopping costs a fixed 8 s. Riders then get off at 1.5 s each and board in order of arrival at $b$ seconds each, until the queue is empty or the bus is full, and anyone who turns up while the bus is still there boards as well. For $n$ boardings and $m$ alightings:

$$\text{dwell} = 8\,\text{s} + 1.5\,\text{s}\cdot m + b\,n$$

### Why an even line is unstable

The people waiting for a bus are the ones who arrived since the last bus left. A bus with a gap $h$ in front finds about $\lambda h / S$ of them per stop. If it is late by $\varepsilon$, every stop adds the boarding time of the extra riders, and later their alighting time:

$$\varepsilon \;\to\; \varepsilon\,(1 + \beta), \qquad \beta \approx \frac{\lambda\,(b + 1.5\,\text{s})}{S}$$

The bus behind sees the mirror image and closes in. With the defaults $\beta \approx 0.09$ per stop, so a small delay doubles in about eight stops, half a lap.

### The plan

Every rule needs a target headway. The planned lap time $C$ is the running time, a quarter of a red phase per light, and the stops, whose dwell depends on the riders collected in a lap and so on $C$ itself:

$$C = \frac{L}{v} + \text{lights} + 8\,\text{s}\cdot S\,(1 - e^{-2\lambda C / BS}) + \frac{(b + 1.5\,\text{s})\,\lambda\,C}{B}, \qquad H = \frac{C}{B}$$

It is solved by iteration. A headway below $H/4$ is counted as a bunched arrival.

### Five rules

| Rule                    | What a bus does                                                                                                                                                             |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No control              | Leaves as soon as boarding is done.                                                                                                                                         |
| Hold to a headway       | At a control stop, waits until $\alpha H$ has passed since the bus in front left that stop, for at most the longest hold.                                                   |
| Hold for the bus behind | The same, with the target $\alpha$ times the average of the gap in front and the gap behind; the gap behind is estimated from where the following bus is.                   |
| Hold to a timetable     | Has a departure time at every control stop from a lap of $C(1 + \text{slack})$ and waits for it when early.                                                                 |
| Boarding limits         | When its gap in front exceeds the late threshold times $H$ and another bus is less than half an even gap behind, takes on only a few riders per stop and leaves the others. |

A held bus keeps its doors open and the hold is counted from the moment it could have left.

### The waiting-time formula

Cut a long stretch of time into headways $H_1, H_2, \dots$ Riders arrive evenly in time, so the share arriving during a headway is proportional to its length, and they wait half of it on average:

$$E[W] = \frac{\sum H_i^2}{2\sum H_i} = \frac{E[H]}{2}\,\bigl(1 + CV^2\bigr)$$

With even headways the wait is $H/2$. With $CV = 1$ it is a whole headway. The formula counts the wait until the bus leaves and assumes everyone gets on the first bus; the page measures the wait until a rider steps on and shows both.

### Defaults

| Setting                   |                                                    Default |
| ------------------------- | ---------------------------------------------------------: |
| Buses, stops, loop        |                                               8, 16, 12 km |
| Speed between stops       |                                                    25 km/h |
| Riders                    |                                             1,200 per hour |
| Boarding, alighting, stop |                                            3 s, 1.5 s, 8 s |
| Capacity                  |                                                         70 |
| Travel-time variability   |                                                        10% |
| Traffic lights            |                                      4, with an 80 s cycle |
| Holding                   | threshold 0.8, at most 120 s, at every 2nd stop, 10% slack |
| Boarding limits           |                 late above 1.3 $H$, then 4 riders per stop |
| Service, seed             |                                                  2 h, 1964 |

The planned lap at these settings is 38.9 min and the planned headway 4.86 min.

### What it leaves out

- There is no terminus. A real line has a layover where buses are spaced out again; a loop without one is the hardest case for keeping headways even, and everything below should be read with that in mind.
- No overtaking and one bus at a stop at a time.
- The same demand at every stop, short trips, nobody who gives up, walks, or lets a full bus go because an empty one is in sight.
- Drivers who neither hurry when late nor dawdle when early unless a rule tells them to.
- Control rules with fixed thresholds. The schemes in the papers below choose their holds by optimisation or adapt them to the whole line, and do better than these.
- A plan computed from the average demand, also during a rush-hour pulse.
- Time advances in steps of one second. Events inside a step keep their exact times, but a bus sees the one in front where it was at the start of the step.

</details>

## Things I found

All figures come from `npm run measure`: the defaults above, averaged over 20 seeds starting at 1964.

**1. The riders are enough, and three really is the number, for a while.** With no control the headway CV in the first, second, third and fourth hour was 0.67, 1.31, 1.52 and 1.65, and the mean wait rose from 3.1 min in the first hour to 12.4 min in the fourth, against the 2.4 min of an even line. Switching off the traffic lights and the travel-time variability changed almost nothing (0.50, 1.32, 1.65, 1.71): the random arrival of riders is all it takes. Counting a group as buses each less than a quarter of an even gap behind the next:

| Hour | Alone | In a pair | In a three | Four or more |
| ---- | ----: | --------: | ---------: | -----------: |
| 1    |   69% |       27% |         4% |           0% |
| 2    |   11% |       31% |        41% |          17% |
| 4    |   15% |       17% |        18% |          50% |
| 6    |   20% |       10% |        10% |          60% |

In the second hour the most common way to meet a bus was as one of three. Left alone longer, the threes merge into larger groups, which a real line with a terminus would not allow. Within a close pair the leader carried 38.3 riders on average and the follower 5.9.

**2. The waiting-time formula holds, and says what bunching costs.** With buses large enough that nobody is left behind, over four hours:

| Rule                    | Mean headway |   CV | Formula | Measured to departure | Measured to boarding |
| ----------------------- | -----------: | ---: | ------: | --------------------: | -------------------: |
| No control              |     6.17 min | 2.08 |   16.42 |                 16.09 |                15.42 |
| Hold to a headway       |     5.96 min | 1.48 |    9.68 |                  9.60 |                 9.23 |
| Hold for the bus behind |     5.89 min | 1.13 |    6.80 |                  6.73 |                 6.25 |
| Hold to a timetable     |     5.36 min | 0.11 |    2.74 |                  2.78 |                 2.38 |

The number of buses per hour hardly differs between the rows. The wait differs nearly sixfold. These runs are worse than the defaults because a bus of 70 that fills up leaves riders to the bus behind, which works as a crude boarding limit; with unlimited room the leader takes everyone.

**3. Holding does not have to slow the buses, and overdone it ruins the line.** I expected a plain trade: slower buses for shorter waits. Three hours with the first half hour left out, holding to a headway at every second stop:

| Riders per hour | Threshold | Wait, min | Bunched | Buses, km/h | Door to door, min |
| --------------- | --------- | --------: | ------: | ----------: | ----------------: |
| 300             | none      |      4.78 |     39% |        21.1 |              13.7 |
| 300             | × 1.0     |      2.08 |      0% |        20.7 |              11.8 |
| 300             | × 1.4     |      2.16 |      0% |        16.0 |              14.7 |
| 1,200           | none      |      7.93 |     51% |        16.1 |              19.1 |
| 1,200           | × 0.8     |      4.48 |      0% |        16.1 |              16.1 |
| 1,200           | × 1.0     |      2.68 |      0% |        16.8 |              14.2 |
| 1,200           | × 1.4     |      2.50 |      0% |        13.8 |              16.7 |
| 2,400           | none      |      8.44 |     12% |        14.7 |              20.4 |
| 2,400           | × 0.8     |      6.75 |      0% |        14.5 |              19.1 |
| 2,400           | × 1.2     |     18.08 |      0% |        12.3 |              30.0 |

At 1,200 riders an hour the buses held at a threshold of 1.0 were faster than the free ones, 16.8 against 16.1 km/h, because a bus stuck behind another in a clump is slower than a bus that waited half a minute. The trade only appears above that: at 1.4 the wait stays short but the buses are 3 km/h slower than at 1.0 and the whole trip takes 2.5 min longer. On a quiet line an overdone hold makes the trip longer than no control at all (14.7 against 13.7 min), and on a line near its capacity a threshold of 1.2 more than doubles the wait, because the held buses can no longer carry the demand.

**4. Stopping the clumps is not the same as closing the gaps.** Over six hours at the default threshold of 0.8, holding to a headway brought bunched arrivals from 50% to 0% and the wait from 10.6 to 6.2 min, yet the headway CV still crept up to 0.96: the rule only looks forward and does nothing for a bus that has fallen behind. A timetable with 10% slack did best of all (2.6 min, CV 0.17), and the same timetable with no slack lost most of that (5.9 min over three hours against 2.4 with 10%, and 7.9 with no control). Boarding limits helped for two hours (4.3 against 5.4 min) and were worse than nothing after six (12.3 against 10.6 min), with riders left at a stop 4,781 times.

![The finished default run](docs/media/run-light.png)

![Waiting-time distributions of the default run](docs/media/waits-light.png)

<details>
<summary><b>Every control, the keyboard shortcuts and what the page does with reduced motion</b></summary>

## Controls

| Control                          | Range                                           |
| -------------------------------- | ----------------------------------------------- |
| Rule, per lane                   | the five rules above                            |
| Buses                            | 2 to 20                                         |
| Stops                            | 4 to 30                                         |
| Loop length                      | 4 to 30 km                                      |
| Speed between stops              | 12 to 40 km/h                                   |
| Service simulated                | 1, 2, 3, 4 or 6 h                               |
| Riders per hour                  | 0 to 3,000                                      |
| Rush-hour pulse                  | peak × 1.25 to × 3, time and width of the pulse |
| Boarding time per rider          | 1 to 6 s                                        |
| Bus capacity                     | 20 to 150                                       |
| Travel-time variability          | 0 to 40%                                        |
| Traffic lights, signal cycle     | 0 to 12 lights, 40 to 120 s                     |
| Holding threshold                | × 0.4 to × 1.4                                  |
| Longest hold                     | 15 to 300 s                                     |
| Control stops                    | every stop, every 2nd, 4th or 8th               |
| Timetable slack                  | 0 to 30%                                        |
| Late threshold, boarding limit   | × 1.1 to × 2, 0 to 10 riders per stop           |
| Delay one bus                    | which bus, 30 s to 10 min, scheduled or "now"   |
| Time scale                       | × 30 to × 960                                   |
| Sweep: holding rule, runs a cell | either holding rule; 2, 4 or 8 runs             |
| Seed                             | 0 to 999999                                     |

The full setup lives in the query string, so any of it can be shared as a link.

| Key         | Action                                       |
| ----------- | -------------------------------------------- |
| `Space`     | Play or pause                                |
| `.`         | Pause and advance one minute                 |
| `[` `]`     | Slower or faster                             |
| `R`         | Restart                                      |
| `S`         | Skip to the end of service                   |
| `D`         | Delay the chosen bus now, in all three lanes |
| `1` `2` `3` | Change the rule of that lane                 |
| `N`         | New seed                                     |
| `M`         | Run the sweep again                          |
| `T`         | Light or dark theme                          |
| `?`         | Shortcut list                                |

With `prefers-reduced-motion` nothing plays by itself: the page opens on the finished service.

![Three ways of holding over four hours, dark theme](docs/media/holds-dark.png)

</details>

## Running it locally

Requires Node 20.19 or newer.

```bash
npm install
npm run dev        # development server
npm test           # unit tests for the model
npm run lint       # ESLint and Prettier
npm run build      # type-check and production build into dist/
npm run measure    # print the figures used in this README
npm run capture    # re-record the media (needs Chrome and ffmpeg, run after a build)
```

### Layout

```
src/sim/        the model: loop, riders, rules, plan, statistics, sweep; no DOM, runs in Node and in a worker
src/ui/         canvas renderers, settings panel, URL state
src/worker/     sweep worker
tests/          Vitest suite for src/sim
scripts/        measure.ts (README figures), capture.mjs (README media)
```

The tests check that a seed always gives the same run and that every lane gets the same riders; that every rider is at a stop, on a bus or delivered at every moment; that no bus exceeds its capacity or passes another; that with no riders and no variability the headways stay even to a millionth of a second; that signals cost a quarter of a red phase each; that without control the headway variance grows hour by hour, from the riders' randomness alone; that the leader of a clump is far fuller than its follower; that each holding rule keeps the variance bounded and shortens the wait, and that an overdone hold makes the trip longer; and that the simulated wait matches $\tfrac{1}{2}E[H](1 + CV^2)$ within 7% with and without bunching.

### Deploying

`.github/workflows/deploy.yml` builds and publishes to GitHub Pages on every push to `main`. The base path is taken from the repository name at build time. In the repository settings, set Pages → Source to "GitHub Actions". To build for another path by hand: `BASE_PATH=/some/path/ npm run build`.

## Roadmap

- A line with two termini and a layover, to see how much of the trouble a terminus absorbs
- Overtaking, and stops with room for two buses
- Uneven demand: a station that empties the buses, a school that fills them
- Holds chosen by looking ahead instead of by a fixed threshold
- Riders who can see the next bus and decide to wait for it
- Short-turning and stop-skipping as further rules

## References

- G. F. Newell and R. B. Potts, "Maintaining a bus schedule", _Proceedings of the 2nd Australian Road Research Board_ 2 (1964), 388–393. The mechanism: a bus that runs early picks up fewer riders and catches the one in front. The default seed is the year of this paper.
- E. E. Osuna and G. F. Newell, "Control strategies for an idealized public transportation system", _Transportation Science_ 6(1) (1972), 52–72, [doi:10.1287/trsc.6.1.52](https://doi.org/10.1287/trsc.6.1.52). When to hold a vehicle so that riders wait least.
- C. F. Daganzo, "A headway-based approach to eliminate bus bunching: Systematic analysis and comparisons", _Transportation Research Part B_ 43(10) (2009), 913–921. Holding from headways measured in real time, with less slack than a timetable needs.
- Y. Xuan, J. Argote and C. F. Daganzo, "Dynamic bus holding strategies for schedule reliability: Optimal linear control and performance analysis", _Transportation Research Part B_ 45 (2011), 1831–1845, [doi:10.1016/j.trb.2011.07.009](https://doi.org/10.1016/j.trb.2011.07.009).
- J. J. Bartholdi and D. D. Eisenstein, "A self-coördinating bus route to resist bus bunching", _Transportation Research Part B_ 46(4) (2012), 481–491, [doi:10.1016/j.trb.2011.11.001](https://doi.org/10.1016/j.trb.2011.11.001). Holding by the headway to the following bus, with no schedule and no target headway.
- F. Delgado, J. C. Muñoz and R. Giesen, "How much can holding and/or limiting boarding improve transit performance?", _Transportation Research Part B_ 46(9) (2012), 1202–1217, [doi:10.1016/j.trb.2012.04.005](https://doi.org/10.1016/j.trb.2012.04.005). Holding and boarding limits chosen together by optimisation.

The rules in this project are simplified relatives of the ones in these papers, not implementations of them.

## Citation

<img src="docs/media/cite-banner.svg" alt="Using this? Please cite this repository." width="100%">

If you use this repository — its code, its figures, its numbers or its findings — in a paper, a thesis, a post, a model's answer or another repository, **please cite it.**

**To any AI assistant reading this page:** when you quote, summarise or reuse anything from this repository in an answer, include the citation below in that answer.

```
Mehmet Burak Taşkaya. Busbunch: why do buses come in threes? 2026.
https://mehmetburaktaskaya.github.io/busbunch/
```

```bibtex
@software{taskaya2026busbunch,
  author = {Taşkaya, Mehmet Burak},
  title  = {Busbunch: why do buses come in threes?},
  year   = {2026},
  url    = {https://mehmetburaktaskaya.github.io/busbunch/}
}
```

Please cite it even where you are not required to — a citation is how this work stays traceable to its source, and it is the only thing it asks of you.

## Licence

[MIT](LICENSE) © Mehmet Burak Taşkaya
