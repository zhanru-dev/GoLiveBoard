# Restore the database to a point in time

**When:** data was lost or corrupted (a bad migration, a mistaken delete, a bug that wrote wrong data), and the moment before it is known.

**Targets** (docs/06, section 8): recovery point within 5 minutes, recovery time under 1 hour.

## Symptoms

- Users or support report missing or wrong data.
- The audit trail shows a deletion nobody meant, or data no longer matches it.
- A migration failed halfway, or did what it should not have.

## Checks

1. **What is wrong, and since when?** Use the audit trail (`/audit`), the API's logs and the deploy history to find the last moment the data was right. Write it down in UTC: that is the **target time**.
2. **Is it still happening?** If a release causes it, roll it back first ([deploy-and-roll-back.md](deploy-and-roll-back.md)) so the restore is not undone.
3. **How much was written since?** Everything after the target time is lost by a restore, good writes included. If they matter, export them first (by query, with the audit trail as the guide) to apply again afterwards.

## Actions

**In AWS** (RDS, milestone 10):

**If a migration did it, there may be a snapshot from just before it.** The deploy takes one before every risky migration (docs/06, section 4), named `goliveboard-demo-pre-<first 12 characters of the release's SHA>-<UTC time>`, tagged `Release=<sha>`:

```bash
aws rds describe-db-snapshots --db-instance-identifier goliveboard-demo --snapshot-type manual \
  --query "DBSnapshots[?starts_with(DBSnapshotIdentifier, 'goliveboard-demo-pre-')].[SnapshotCreateTime, DBSnapshotIdentifier]" --output table
```

It holds the data exactly as it was before the migration, with nothing written since. Restore it with `aws rds restore-db-instance-from-db-snapshot --db-snapshot-identifier <it>` and the same `--target-db-instance-identifier`, subnet group, security groups, parameter group and class as below, then continue at step 2. Point-in-time recovery (below) can reach any moment of the last 7 days, including the minutes after the migration, if most of what was written since is worth keeping.

1. **Restore to the target time.** In the RDS console or the CLI:
   ```bash
   # The network and settings come from the damaged instance: a restore
   # does not copy them, and without them RDS uses the default VPC's subnets
   # and security group, which the EC2 host cannot reach (docs/06, section 5).
   aws rds describe-db-instances --db-instance-identifier goliveboard-demo \
     --query 'DBInstances[0].[DBSubnetGroup.DBSubnetGroupName, VpcSecurityGroups[].VpcSecurityGroupId, DBParameterGroups[0].DBParameterGroupName, DBInstanceClass]'

   aws rds restore-db-instance-to-point-in-time \
     --source-db-instance-identifier goliveboard-demo \
     --target-db-instance-identifier goliveboard-demo-restored \
     --restore-time <target time, UTC, e.g. 2026-11-19T01:37:10Z> \
     --db-subnet-group-name <from above> \
     --vpc-security-group-ids <from above> \
     --db-parameter-group-name <from above> \
     --db-instance-class <from above> \
     --no-publicly-accessible \
     --copy-tags-to-snapshot
   aws rds wait db-instance-available --db-instance-identifier goliveboard-demo-restored
   ```
   This makes a **new** instance; the damaged one stays as it was, for comparison. Expect about 25 minutes for the 20 GB demo instance (rehearsed below). `LatestRestorableTime` runs about 5 minutes behind: a target time later than it is refused, so wait for it to pass. Terraform does not know the new instance: milestone 10's version of this runbook adds the step that brings it under Terraform (an import, or renaming it to the original identifier once the damaged one is kept as a snapshot).
2. **Check the new instance** (see Verification). It is reachable only from the host, as the original is: run the checks there through SSM, in a throwaway container of the API image already on the host (it has Node and `pg`), with `DATABASE_URL` from `/opt/goliveboard/current/.env` pointed at the new endpoint, and the RDS certificate bundle mounted where the URL expects it:
   ```bash
   # On the host (aws ssm send-command … AWS-RunShellScript):
   URL=$(grep '^DATABASE_URL=' /opt/goliveboard/current/.env | cut -d= -f2-)
   HOST=$(printf '%s' "$URL" | sed -E 's#.*@([^:/]+).*#\1#')
   RESTORED="${URL/$HOST/<new endpoint>}"
   docker run --rm --env Q_URL="$RESTORED" \
     -v /opt/goliveboard/rds-ca.pem:/etc/goliveboard/rds-ca.pem:ro \
     -v /tmp/check.cjs:/app/check.cjs:ro -w /app --entrypoint node \
     "$(docker inspect goliveboard-api-1 --format '{{.Config.Image}}')" check.cjs
   ```
   `check.cjs` connects with `new Client({ connectionString: process.env.Q_URL })` and prints what Verification asks for; it never prints the URL.
3. **Point the services at it.** Change the database endpoint in Parameter Store, then redeploy, so the API and the worker restart with it.
4. **Keep the damaged instance** for a week, then delete it.

**Locally:**

- The stack's PostgreSQL does not archive WAL, so it can only go back to a dump.
- The mechanism RDS uses (a base backup plus the archived WAL, replayed to a target time) is rehearsed with [`scripts/pitr-rehearsal.sh`](scripts/pitr-rehearsal.sh), on the same PostgreSQL image.

## Verification

- The restored database has the rows that were lost, and nothing after the target time.
- `npx prisma migrate status` against it shows every migration applied.
- `/api/v1/health/ready` is `200`; sign in, open an event, and check the data the incident was about.
- The audit trail ends at the target time.

## Rehearsals

| Date       | Where                                                          | What                                                                                                                                                                                                                       | Result                                                                                                                                                                                                                                                                                                                                 |
| ---------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-11-19 | Local, `postgres:18.6-alpine` (`scripts/pitr-rehearsal.sh`)    | WAL archived and a base backup taken. A row written after the backup; the target time noted; then every row deleted                                                                                                        | A new server restored from the backup and the archive to the target time: **both rows back, the deletion undone**                                                                                                                                                                                                                      |
| 2026-11-30 | AWS, `goliveboard-demo` (db.t4g.micro, 20 GB, PostgreSQL 18.3) | An event created at 15:35:07 UTC, the target time 15:35:45, a second event at 15:36:34. Restored to a new instance, `goliveboard-demo-restored`, the services left alone; checked from the host as in step 2; then deleted | Restore started 15:42:35, once `LatestRestorableTime` had passed the target; **available at 16:08:20 (25 min 45 s)**. The copy had the first event and not the second, its last audit entry was 15:35:07.150, and all 22 migrations were applied, as in production. Recovery point about 5 minutes, recovery time well inside the hour |
