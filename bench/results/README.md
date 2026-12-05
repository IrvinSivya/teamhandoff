# Benchmark results

Each run writes `<date>-<agent>.json` (every answer, grade, token count and
cost) and a `.md` table. Docs quote only these files, with the date, agent,
model and N.

## 2026-12-04, Claude Code 2.1.330, claude-opus-5-5, N = 15 per condition

`2026-12-04-claude-2.*` is the run to quote. Setup `df1a16e3a05c`, teamhandoff
commit `6e99b0c`. No failed runs; the session-start hook ran in all 30 "with"
runs.

| Condition | Mean | Tokens per run |
|---|---|---|
| With teamhandoff, detailed commits | 100% | 30,199 in / 1,393 out |
| Without teamhandoff, detailed commits | 100% | 34,612 in / 1,617 out |
| With teamhandoff, terse commits | 100% | 28,204 in / 1,331 out |
| Without teamhandoff, terse commits | 71.8% (61.5-84.6) | 44,709 in / 1,917 out |

`2026-12-04-claude.*` is the first run (teamhandoff commit `c6d8c29`). Reading
its answers showed three answer keys marking right answers wrong: `exit-3`
didn't accept "nothing matched", and `yaml-request` and `old-pagination`
required naming the current format or pagination when the answer gave the
reason. Commit `6e99b0c` fixed those keys. Regrading the first run's saved
answers with them turns 8 answers from wrong to right, all in "with"
conditions, none in "without". The second run used the fixed keys from the
start. The first run is kept so the change can be checked.

Claude Code reported about USD 10.90 for both runs together. That is the API price; these runs used a Claude plan login, so they counted toward plan usage and nothing extra was billed. The "Cost" column in the tables is the same API-price figure.

Read these numbers with the limits in [../README.md](../README.md#limits): three
small fixtures and handoffs written by the teamhandoff author, keyword grading.
