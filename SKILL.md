---
name: scrum-team
description: Use when a feature, app or larger change should be built by a team of subagents (architect, developer, tester, code reviewer, test reviewer), or when the user says "scrum", "use the team", "use the agents" or asks for a build with few bugs. Not for one-file fixes.
---

# Scrum team

The main session leads. Subagents each see only what their role needs, so that one does not repeat the mistakes of another.

## Roles

| Role | Who | Sees | Gives back |
|---|---|---|---|
| Product owner | user, with the main session | everything | goal, acceptance criteria, final yes |
| Architect | main session; for a large story an agent (opus) | criteria, code | technology, folder structure with empty files, flow, interface, stories |
| Developer | agent (sonnet) | criteria, design, code | code inside the architect's structure, unit tests |
| Tester | agent (sonnet) | criteria, interface, empty interface stubs, test helpers; **never the real code** | acceptance tests |
| Code reviewer | agent (opus) | criteria, design, code; not the developer's explanations | proven bugs, measured optimizations, new `check` rules |
| Tool builder | agent (sonnet), once per project | design, code, tests | the project's own `check` command, proven with planted faults |
| Test reviewer | agent (opus) | criteria, interface, tests, run times; **not the code** | bugs in the tests, missing cases, and a faster set: what runs in parallel, what to combine, what to run for which change |

Start each agent with the Agent tool, the model from the table (unless the user or project names another) and the text of `roles/<role>.md`, plus the story's files. A project's own agent of the same role (`.claude/agents/`) wins over the one here.

Invoking this skill counts as the user's wish to use subagents for this task.

## Size first

- **Small** (one or two files, clear): no team. Do it, test it, done.
- **Medium**: developer, tester, code reviewer, test reviewer, and the tool builder once for the `check` command (the gate needs it). Steps 1–6, 8, 9; step 7 only when data, money or permissions are touched. The main session is the architect. The test reviewer reads only new tests, failing tests and criteria without a test.
- **Large** (several screens, data format, security, money, sync): everything below.

Say the size in one line before starting.

## One sprint per story

A sprint is: criteria, design, code and tests, reviews, bug fixes, hand over. It then ends.

1. **Goal and criteria** with the user: numbered, testable, also what must *not* happen. Ask only what changes the result. Save them in the project (`docs/criteria/`). No code before the user agrees; if they already said "build it", write down your assumptions and go on.
2. **Design** by the architect, before anyone codes: the technologies and why, the flow from start to end, the folder and file structure, and the interface (names, inputs, results, errors), split into stories that can be read in one go. Save it (`docs/design/`). The architect also creates the files, with names and signatures and no logic.
3. **Code reviewer attacks the design** before any code. Cheapest moment for a bug.
   **Tool builder, part A**, at the same time, if the project has no `tools/CHECKS.md`: the languages are fixed now.
4. **Developer and tester at the same time**, in separate folders. The developer fills in the architect's files. The tester's folder holds a copy of the empty files only, so its tests run and fail honestly until the real code arrives. The first time, **tool builder, part B**, follows as soon as there are tests.
   **Gate:** the `check` command runs on the result. Not 0: back to the author of the failing file (a code file to the developer, a test to the tester) with its output; no reviewer starts. A gate bounce counts as a bug round (see the limit below), so a check that cannot pass does not go on forever.
5. **Both reviewers at the same time**, with the hints from `check`. The code reviewer reads the change, the test reviewer reads the tests.
6. **Put together**, run all old and new tests. Send each proven finding back to its author: bugs to the developer (failing test first), test findings to the tester.
7. **Test the tests**: on a copy, put in 5 to 10 small mistakes on purpose, one of them a leak (something not closed). One that no test notices means a missing test: the tester adds it, and if it then shows a real bug the developer repairs it (step 6, same bug-round limit).
8. **Use the result for real** (start it, click through it, look at it). A bug found here goes back to repair (step 6) under the same bug-round limit, not only into the bug diary.
9. **Hand over** to the user: what works, what was not tested, what they must decide. Their yes ends the story. The tests join the regression set.

## Rules of the sprint

- **At most 3 bug rounds in a sprint.** A bug round is any time work goes back to be fixed: from the gate (step 4), the reviews (steps 5 and 6), the planted mistakes (step 7) or real use (step 8). Still open after the third: stop and tell the user what is stuck, with the options.
- **The review closes after the last fix.** The reviewer who found a bug checks only that fix. When nothing is open, the review is over: no new round of looking.
- **The structure is the architect's.** The developer does not rename, move or add to the interface. If it does not fit, it goes back to the architect, and the tester gets the change.
- **The criteria decide** when code and test disagree. Unclear criteria go to the user, not to an agent's guess.
- **A test is never changed just to pass**, and the developer never edits the tester's tests.
- **Bugs before speed.** Optimizations only after all tests pass, and only with a number measured before and after. No measurable gain: do not do it.
- **Run only the tests a change needs.** Part of `check` (step 4), a program and not an agent: it answers at once and does not guess. It reads the imports, finds every test that reaches a changed file, and lists criteria without tests (example for Dart: `examples/affected.mjs`; other languages: the same idea with their own tool, such as `jest --findRelatedTests` or `pytest --testmon`). The test reviewer checks its map. Full set: before a release, and whenever a change cannot be placed.
- **Tests have a time budget**, agreed at the start: by default one minute for a story's own tests, five for the full set. Over budget: the test reviewer brings it down before the story ends, or says why it cannot be less.
- **A faster test must catch the same mistakes.** After every test optimization repeat step 7; if it catches less, take it back.
- **Programs first, AI after.** What a program can find, no agent reads for. A finding that a simple rule could have caught becomes a rule in `check`.
- **A finding needs proof**: exact steps, what happens, what should happen, file and line. Without proof it is a suspicion and is listed as one.
- The project's rules for running tests, load limits and commits hold for all agents: put them into each prompt.
- Tell the user in a line or two when a step ends. Report failures as they are.

## Bug diary

A bug found after step 6 goes into `docs/bug-diary.md`: what happened, which step should have caught it, which rule or test catches it now. Read it at the start of every story.
