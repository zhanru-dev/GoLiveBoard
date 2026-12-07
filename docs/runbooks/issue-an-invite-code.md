# Issue or withdraw an invite code

**When:** someone (an interviewer, a client trying GoLiveBoard) should be able to create their own workspace on a deployment where sign-up is by invitation (FR-WS-1); or a code they were given should stop working.

Codes are made in the app by the platform admin (FR-ADM-1): the account whose address is the deployment's `PLATFORM_ADMIN_EMAIL`. Only a SHA-256 digest of each code is stored, so neither the database nor its backups reveal a code. Sign-up needs a code while `SIGN_UP_CODE_REQUIRED` is on (the default in AWS); sign-ups are limited to 10 an hour per address, which also limits guesses at a code.

## Symptoms

- Someone needs an account and you want them to have their own workspace, not the shared demo.
- A code was shared further than intended, or its holder no longer needs it.
- `403 SIGN_UP_CODE_INVALID` for a code that should work.

## Checks

1. **Which codes work, and who used them?** Sign in as the platform admin and open **Invite codes** in the menu: each code's status (works, used up, expired, withdrawn), its sign-ups, its end date, and who signed up with it and when.
2. **The log:** `sign-up with an invite code` carries the label of each code used (Loki in AWS: `{service="api"} |= "signUpCode"`).
3. **No Invite codes in the menu?** The account's address is not `PLATFORM_ADMIN_EMAIL` (compared without regard to case), or the parameter is not set: in AWS, `aws ssm get-parameter --name /goliveboard/demo/PLATFORM_ADMIN_EMAIL --query Parameter.Value --output text`.

## Actions

### Issue a code

1. As the platform admin, open **Invite codes**.
2. Under **New invite code**, give a label naming who it is for (lower case, digits and hyphens, up to 40 characters, not used yet: `acme-interview`), how many sign-ups it allows (1 for one person) and how long it works (30 days unless there is a reason).
3. **Make a code.** The code is shown once: copy it and send it to the person by a channel only they read. Do not keep a copy; if it is lost, make another.

### Answer a request

Someone used **No code? Ask for one** on the sign-up page, and you got an email "Invite code request: …". On **Invite codes**, under **Requests**:

- **Approve and email a code**: they get a code that works once, for their address only, within 14 days. You never see it; if it goes astray, approve a new request or make them a code yourself.
- **Decline**: nothing is sent.

Requests are deleted 30 days after the answer, and after 90 days if never answered.

### Withdraw a code

On **Invite codes**, **Withdraw** the code and confirm. It stops working at once. Accounts already made with it stay; to remove one too, its workspace's Owner can be disabled (docs/01, FR-WS-4).

### Let anyone sign up, or stop that

Set the String parameter `/goliveboard/demo/SIGN_UP_CODE_REQUIRED` to `false` (or delete it to need codes again) and redeploy the current release: **Actions → Deploy → Run workflow**, with **sha** set to the release running now ([Deploy and roll back](deploy-and-roll-back.md)). Locally, set `SIGN_UP_CODE_REQUIRED=true` in `.env` to try the codes.

### The admin cannot sign in

1. Use **Forgot password** on the sign-in page: the link goes to the admin's own inbox (keep two-step verification on that mailbox). With two-step verification on in GoLiveBoard, the new password still needs a code: a recovery code if the phone is lost.
2. Phone and recovery codes both lost: on the host, turn it off for that account only, then set it up again from the Account page. In the release's directory:

   ```sh
   docker compose exec -T worker node dist/admin/turn-off-two-step.js admin@example.com
   ```

3. As a last resort, name another address of the owner's in `/goliveboard/demo/PLATFORM_ADMIN_EMAIL`, sign up or sign in with it, and redeploy as above. Change it back once the old account is recovered.

### The old `SIGN_UP_CODES` parameter

Codes from before they were kept in the database were digests in the SecureString parameter `/goliveboard/demo/SIGN_UP_CODES`. The API imports them as it starts, each label once (a withdrawn one does not come back), and they show as **From the old parameter**. Once they are listed, the parameter can be deleted; then redeploy.

## Verification

- Without a code, or with a wrong, withdrawn, expired or used-up one, the sign-up form shows **That invite code is not valid** and no account is created.
- With the new code, sign-up works, the code's list shows who used it, and the API log shows its label.
- After a withdrawal, the code gets the error.

## Rehearsals

| Date       | Where                                                     | Result                                                                                                                                                                                      |
| ---------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 6 Dec 2026 | AWS (`SIGN_UP_CODES`, before codes moved to the database) | Code `interview-1` issued; release 971c64b redeployed. Sign-up without a code or with a wrong one: 403 `SIGN_UP_CODE_INVALID`; the sign-up page asks for the code; Try the demo unaffected. |
