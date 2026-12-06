# Validation Evidence Logs (`evidence/logs/`)

Store raw Harbor `0.25.x` validation logs for every generated task in this directory so judges can inspect both baseline (`nop`) and reference (`oracle`) runs.

## Expected Naming Convention

For each task (`task-01` through `task-05`):

- `task-01-nop.log` — output of `harbor run -p <task_dir> -a nop -k 1` (expected reward: `0.0`)
- `task-01-oracle.log` — output of `harbor run -p <task_dir> -a oracle -k 1` (expected reward: `1.0`)
- Repeat for `task-02` through `task-05`.

## Updating the Site Links

After capturing each log file, update `nop_log`, `oracle_log`, `nop_reward`, `oracle_reward`, and `status` in `data/tasks.json`, then run:

```bash
node scripts/check_data.js
```
