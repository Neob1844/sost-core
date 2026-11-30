# sostcore.com ↔ GitHub synchronisation

The source of the public website is `website/` on branch `main` of `Neob1844/sost-core`.
The production web root (`/var/www/sost-website/website`) must be a copy of that directory,
except for the paths listed in `EXCLUDE.txt` (server-generated data, large audio, internal pages).

## Check for drift (read-only)

```bash
deploy/web-sync/web-drift-check.sh            # exit 0 = in sync, 1 = drift, 2 = error
```

It hashes every file on the server and in `website/` (git-tracked files) and lists
CHANGED / ONLY IN PROD / ONLY IN REPO, then every path skipped by `EXCLUDE.txt`
(grouped), so an exclusion never hides a new file silently. It fails if an excluded
path is tracked in git. It never writes to the server.

## Rules for every web change

1. **Before a deploy**, run the drift check against `origin/main`. If it reports anything,
   production has changes that are not in GitHub: bring them into `website/` and commit
   them first. Never deploy over unreported production changes.
2. Commit the change to `website/` (author/committer `Neob`) and push it to `main`
   **before** deploying. Deploy only from a committed tree, never from a working copy.
3. Back up the files you replace in `/opt/sost/web-backups/<UTC timestamp>-<label>/`.
4. Copy the files to the server, then run the drift check again; it must exit 0.
5. Record the deploy on the server (outside the web root):
   `echo "$(date -u +%FT%TZ) <commit> <label>" >> /opt/sost/web-deploys.log`
6. Changes made directly on the server (emergency fixes) are pulled into `website/`
   and committed the same day, using the drift check to find them.

## Never in GitHub

Secrets, tokens, `.env` files, RPC passwords, wallet files or keys, nginx/TLS private
configuration, server logs, backups, `*.bak`, and the generated paths in `EXCLUDE.txt`.
nginx routing that the site depends on is kept as sanitised snippets in `deploy/*.conf`.

## Not published automatically

Nothing deploys on push. Development branches (V17, Universal Assets, wSOST, Galaxy
experiments) stay out of `main`'s `website/` until their publication is authorised.

## Restricted deploy account (30-Nov-2026)

Web deploys no longer need root. `deploy/web-sync/web-deploy.sh <label>` publishes committed website changes through
the `sostdeploy` account, whose SSH key can only run `/usr/local/sbin/sost-web-deploy` (forced command, one sudoers
line). That server script accepts four commands — `deploy <commit> <label>` (tar on stdin), `rollback <backup>`, `list`,
`hashes` — and refuses symlinks, `..`/absolute paths, executables and every path in `EXCLUDE.txt`. It backs up what it
replaces (`/opt/sost/web-backups/<ts>-<label>/ROLLBACK.sh`, which also removes files the deploy added), installs
`root:root 644` and logs to `/opt/sost/web-deploys.log`.

The client script refuses to push anything outside `website/` and `deploy/web-sync/` to `main` (no consensus code),
refuses deletions, stops if production has changes that are not in GitHub, pushes fast-forward only, and rolls back
automatically when the post-deploy drift check is not clean.

One-time setup by the owner (root on the server once): `deploy/web-sync/server/INSTALL.sh`.
Undo: `ssh root@HOST 'userdel -r sostdeploy; rm -f /etc/sudoers.d/sost-web-deploy /usr/local/sbin/sost-web-deploy'`.
