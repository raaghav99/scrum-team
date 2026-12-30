# scrum-team

**An AI team where nobody grades their own work.** A skill for [Claude Code](https://code.claude.com/docs).

<a href="https://raaghav99.github.io/scrum-team/"><img src="assets/how-it-works.svg" width="840" alt="Animation: a bill of 100.00 is split between 3 people. The developer writes 33.33 each. The tester cannot see the code and only knows that the shares must add up to 100.00. The test fails because one cent is missing. The developer repairs the code and the test passes."></a>

**[See it explained, with an example you can tap through](https://raaghav99.github.io/scrum-team/)**

## The idea

When one AI writes the code and then the tests, the tests often repeat the mistake: they check what the code does, not what it should do. Everything is green and the bug ships.

This skill gives the work to separate agents and decides what each of them gets to read. The tester never gets the code. The code reviewer never hears why the developer thinks it is right.

## Install

```sh
git clone https://github.com/raaghav99/scrum-team "$HOME/.claude/skills/scrum-team"
```

Works in the Mac and Linux terminal, in Git Bash and in PowerShell. Then start a new Claude Code session.

To update: `git -C "$HOME/.claude/skills/scrum-team" pull`. To remove it, delete that folder.

## Use

Say what you want and mention the team:

> Use the scrum team to build a page where users can export their invoices as PDF.

or type `/scrum-team` and describe it. Claude first says how large the job is:

| Size | Example | Who works |
|---|---|---|
| Small | one or two files, clear what to do | Claude alone, no team |
| Medium | a normal feature | developer, tester, code reviewer, test reviewer |
| Large | several screens, stored data, security, money, sync | everybody |

## The team

| Role | Gets to see | Gives back |
|---|---|---|
| Architect | criteria, code | design, interface, stories |
| Developer | criteria, design, code | code, unit tests |
| Tester | criteria, interface, **not the code** | acceptance tests |
| Code reviewer | criteria, design, code, **not the developer's explanations** | proven bugs, measured optimizations |
| Test reviewer | criteria, interface, tests, run times, **not the code** | bugs in the tests, missing cases, a faster set |
| Tool builder | design, code, tests | one `check` command for your project, built once |

Your own Claude Code session leads the team. You agree on the goal at the start and say yes at the end.

## One sprint per story, nine steps

1. **Goal.** You and Claude agree on numbered points that can be tested, also what must not happen.
2. **Design.** The architect picks the technology, describes the flow and creates the folder structure with empty files.
3. **Attack the design.** The code reviewer looks for bugs before any code exists. The first time, the tool builder starts on the `check` command.
4. **Code and tests at the same time**, in separate folders. Then the gate: `check` must pass, or the work goes back.
5. **Two reviews at the same time:** one of the code, one of the tests.
6. **Repair**, then run all tests. After three bug rounds the team stops and tells you what is stuck.
7. **Test the tests.** Small mistakes are planted in a copy. One that no test notices means a test is missing.
8. **Use it for real:** start it, click through it, look at it.
9. **Your yes.** You hear what works and what was not tested.

Three rules do most of the work:

- **Programs first, AI after.** What a compiler, linter or small script can find, no agent reads for. The reviewers start only when `check` passes.
- **A finding needs proof:** the steps, what happens, what should happen, file and line.
- **A test is never changed just to pass.** When code and test disagree, the agreed criteria decide.

### Does the check command work?

**One agent against the team, on a chess game:** [results, limits and code](https://raaghav99.github.io/scrum-team/proof.html).

Tried on a small JavaScript project with 19 mistakes planted one at a time: 18 were reported by the right rule, and the correct project passed. Missed was a timer nobody stops, in a file that does stop another one. The instructions now ask for that case too; that addition has not been tried again yet. Building the command took 8 minutes and about 87,000 tokens, once. Each check after that took 1 to 6 seconds and no tokens.

## Good to know

- **It uses more of your limit and takes longer** than asking once, because every agent starts fresh. Use it where a bug would hurt.
- **It does not promise zero bugs.** You get a list of what was not tested.
- **The walls are instructions, not locks.** The tester works in a folder without the code and is told not to look for it. Nothing technical stops it.
- The agents run on Opus (reviewers) and Sonnet (developer, tester, tool builder). To change that, edit the table in `SKILL.md` or tell Claude.

## Files

| File | What it is |
|---|---|
| [`SKILL.md`](SKILL.md) | the loop and its rules, read by the leading session |
| [`roles/`](roles) | one page of instructions for each role |
| [`examples/affected.mjs`](examples/affected.mjs) | finds the tests a change needs, example for Dart and Flutter |
| [`docs/`](docs) | the explanation page |

Everything is plain text. Change it to fit how you work, and [tell me](https://github.com/raaghav99/scrum-team/issues) what did not work for you.

## Licence

[MIT](LICENSE). The fonts of the page, Gabarito and Atkinson Hyperlegible Next, are under the SIL Open Font License.
