---
name: model-switch-log
description: Use when the user asks whether Claude switched models, refused or flagged a request, how many tokens each model used, or wants to see or change the preferred model names.
---

# Model switch log

`<skill>` is this skill's folder. Data stays in a local SQLite file, never in a repo.

| Ask | Run |
|---|---|
| Switches and tokens per model | `python3 -I <skill>/scripts/model_log.py report` |
| Preferred names | `python3 -I <skill>/scripts/model_log.py names` |
| Change a name | `python3 -I <skill>/scripts/model_log.py set opus NAME` |

Report counts, dates, session ids and model names. Never print message text.

## Limits, state them with every report
- "0 switch events" is not proof none happened: Claude Code does not document how a switch is written to its session logs.
- The hook also records switches the user makes and models restored on resume; `source` tells them apart. Identical switches in one session on one day are saved once.
- Only Claude Code session logs on this computer. claude.ai chats and other machines are not counted.
- Token counts come from the logs on disk at each run; rows already saved are kept.

## Settings
`.env.example` lists them. The file is read from `~/.config/model-switch-log/.env`, or the path in `MODEL_LOG_ENV`.

## Hooks (optional)
They change Claude Code settings: ask the user first. In `~/.claude/settings.json`:

```json
{
  "hooks": {
    "PostModelSwitch": [{"hooks": [{"type": "command", "command": "python3 -I ~/.claude/skills/model-switch-log/scripts/model_log.py hook", "timeout": 5}]}],
    "SessionStart": [{"matcher": "startup|resume", "hooks": [{"type": "command", "command": "python3 -I ~/.claude/skills/model-switch-log/scripts/model_log.py session", "timeout": 5}]}]
  }
}
```

`session` prints one line only when a name differs from the short one.
