# Chess: one agent against the team

Results and limits: [docs/proof.html](../../docs/proof.html) ([live page](https://raaghav99.github.io/scrum-team/proof.html)).

| Folder | What |
|---|---|
| `SPEC.md` | the one spec both sides got |
| `solo/` | one Sonnet agent: code and its own tests |
| `team/` | developer's code and tests after the review repair |
| `team/acceptance-tests/` | tests of the tester, who never saw the code (one wrong expected value corrected, E17) |
| `judge/` | hidden from all agents. `probe.test.mjs` was written after the review |

Run the judge (Node 20 or newer), from this folder:

```sh
ROOT="$PWD/solo" node --test judge/judge.test.mjs judge/probe.test.mjs
ROOT="$PWD/team" node --test judge/judge.test.mjs judge/probe.test.mjs
```

PowerShell: `$env:ROOT="$PWD\solo"; node --test judge/judge.test.mjs judge/probe.test.mjs`
