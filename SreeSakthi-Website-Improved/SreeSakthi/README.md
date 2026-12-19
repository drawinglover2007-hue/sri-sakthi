# SreeSakthi hosted application

The Worker serves the frontend and D1 API. Edit the public interface under ui/, change backend behavior in worker/index.js, and use the ordered migrations under drizzle/. Build with bash scripts/build.sh and validate with node scripts/validate-artifact.mjs. Run node scripts/test-auth.mjs with Node 22+ for isolated Worker authentication checks.

The shared D1 database stores accounts and revocable, expiring sessions separately from anonymous assessment records. Existing review cookies confer no account privileges. Previously created personal review drafts remain in their original database namespace. New administrators manage the shared foundation namespace. The supplied 27-question assessment and its historical responses remain available.

Open /login for user sign-in, /register to create an ordinary account, or /admin/login for administrator sign-in. The server derives the role from the verified account. Passwords use the Worker Web Crypto PBKDF2 implementation with a per-account random salt and SHA-512. Cookies are HttpOnly, Secure and SameSite=Strict. Session tokens are stored as hashes, and the login endpoint limits attempts per username and network address.

## First hosted administrator

On a trusted computer, run python scripts/provision_admin.py --key-file /path/to/SreeSakthi-Admin-Setup-Key.txt. Enter the new administrator's username and password at the prompts. The separate setup key is private to the Foundation administrator. The server accepts it only while no administrator exists. The ZIP contains only its SHA-256 verification value. No admin password is preset. Do not share the key with project reviewers. The command targets the existing published HTTPS site. For a separate installation, generate a new random setup key, replace SETUP_HASH with its SHA-256 digest, and change the CLI's destination to that installation before deployment.

The hosted application has no demo-account endpoint. Use the local Python edition's demo command for testing. No Google account or Google password is used by these application forms.

## Google sign-in

An administrator can set the public Google OAuth Web client ID under **Survey studio → Account & sign-in settings**. Configure the published site's exact HTTPS origin under Authorized JavaScript origins in Google Cloud. Google buttons are loaded only after a client ID is configured. The first administrator may use the private setup key from the project handoff at /admin/login.

A signed-in SreeSakthi account holder can link Google from Account & sign-in settings. Administrators must link their Google account while signed into their provisioned administrator workspace. Signing in through the user Google path with a new Google identity creates an ordinary user. Existing password users should link first to keep using the same account. Google never receives the SreeSakthi password. Only signed Google subject identifiers are used as account links. Anonymous responses have no account association.

New sessions expire after one hour. Password saving is handled by the browser's password manager. Logging out revokes the current session.

## Interface refresh and maintenance

The current interface uses a warm, editorial visual system with responsive layouts for mobile and desktop. The survey editor validates required titles, topics, question wording, distinct choices and valid-choice selections before saving or publishing. Dashboard date-series are sorted chronologically, and live refresh runs every 15 seconds to reduce unnecessary API traffic. API response parsing now gives a readable fallback error when the server response is not JSON.

To verify a source checkout, run `npm run build`, then `npm run validate`, and `node scripts/test-auth.mjs` (Node 22+). The build command generates `dist/server/index.js`; validation must run after the build.
