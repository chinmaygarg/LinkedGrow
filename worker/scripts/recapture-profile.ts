import "dotenv/config";
import { openSession, closeSession, type SessionTarget } from "../src/browser/driver.ts";
import { ensureProfileCaptured } from "../src/linkedin/profile.ts";
import { db } from "../src/db.ts";

/**
 * Re-reads name, headline, avatar, maturity and connections off an already
 * signed in LinkedIn account, without opening a new session or asking
 * LinkedIn to sign in again. Useful after a fix to how the profile or the
 * avatar is stored: ensureProfileCaptured() skips outright once profile_url,
 * full_name and maturity are all set, so nothing short of clearing those
 * columns (or a fresh account) ever calls it again on its own.
 *
 *   cd worker && node --experimental-strip-types scripts/recapture-profile.ts <linkedinAccountId>
 *
 * Reuses the account's persisted Chrome profile under PROFILE_ROOT, so it
 * needs a session already signed in on disk. Run against a stale one and it
 * signs back in the normal way instead, which can trip a LinkedIn checkpoint.
 */

const accountId = process.argv[2];
if (!accountId) {
  console.error("usage: recapture-profile.ts <accountId>");
  process.exit(1);
}

const { rows } = await db().execute({
  sql: `SELECT la.country AS country, COALESCE(a.timezone, 'UTC') AS timezone
          FROM linkedin_accounts la
          LEFT JOIN agents a ON a.linkedin_account_id = la.id
         WHERE la.id = ? LIMIT 1`,
  args: [accountId],
});
const row = rows[0];
if (!row) {
  console.error(`no linkedin_accounts row for ${accountId}`);
  process.exit(1);
}

const target: SessionTarget = {
  linkedinAccountId: accountId,
  country: String(row.country),
  timezone: String(row.timezone),
};
const session = await openSession(target, null);
try {
  await ensureProfileCaptured(session.page, accountId);
} finally {
  await closeSession(session);
}
