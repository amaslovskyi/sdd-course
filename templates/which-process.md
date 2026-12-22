# Which process? (size × clarity)

|  | Clear | Unclear / needs decisions |
|---|---|---|
| **Small** (1–3 files) | Just prompt | Plan mode (`/plan` in Antigravity, Plan in Grok Build) |
| **Large** (4+ files) or changes existing behavior | OpenSpec change (propose → apply → archive) | Full Spec Kit (specify → clarify → plan → tasks → analyze → implement → converge) |

Rules that never change:
1. Write the intent down before the agent writes code.
2. Review the plan before you approve it.
3. Keep the constitution loaded.

Upgrade when a "small" plan grows past ~4 files, needs a data change, or has open questions.
Skip SDD for throwaway prototypes, research spikes, tiny clear fixes and scripts you'll delete next week.
