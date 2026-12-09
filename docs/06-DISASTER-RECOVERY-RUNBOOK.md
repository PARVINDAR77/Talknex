# ESS Disaster Recovery Runbook — TalkNex + CONVOZA

See the authoritative backup scripts in `d:\projects\Convoza\infrastructure\backup\ess-backup-r2.sh` and `ess-restore-r2.sh`, deployed on Contabo VPS (`95.111.242.173`) at `/opt/ess-dr-backup/`.

- **Schedule:** 6-hourly cron (`0 */6 * * * /opt/ess-dr-backup/ess-backup-r2.sh >> /var/log/ess_dr_backup.log 2>&1`)
- **Encrypted Storage:** `/root/backups/encrypted/` (`7d` local) + Cloudflare R2 (`30d` off-site via `/root/backups/.dr-backup.env`, `chmod 600`)
- **Zero-Mutation Dry-Run Check:** `/opt/ess-dr-backup/ess-restore-r2.sh --dry-run`
- **Full Restore:** `/opt/ess-dr-backup/ess-restore-r2.sh --from-r2 --apply`

