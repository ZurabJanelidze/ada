// The Pages project can be visible even when the same Wrangler login cannot
// read D1. Check before preparing SQL or uploading a deployment.
const scopes = ['account:read', 'user:read', 'pages:write', 'd1:write'];

// Wrangler cannot present its login prompt while emitting JSON through a
// pipe. Only a rejected or absent session is a reason to open the browser.
export function needsLogin(error) {
  const message = error.message.replace(/\x1b\[[0-9;]*m/g, '');
  if (/ENOTFOUND|EAI_AGAIN|ECONN|ETIMEDOUT|fetch failed|certificate error/i.test(message)) return false;
  if (/failed to fetch auth token/i.test(message))
    return /failed to fetch auth token:\s*(?:400|401)\b/i.test(message);
  return /loggedIn"\s*:\s*false|not authenticated|not logged in|non-interactive environment[^\n]*CLOUDFLARE_API_TOKEN/i.test(message);
}

export function signIn({login, interactive}, reason = 'Wrangler needs a fresh Cloudflare login.') {
  if (!interactive) throw Error(reason + ' Run the deploy command in Terminal or provide a token with Pages and D1 edit access.');
  console.log(reason + ' Approve Pages and D1 access in the Cloudflare window to continue.');
  login(['login', '--scopes', ...scopes]);
}

export function checkAccess({whoami, login, interactive}) {
  let user;
  try {
    user = whoami();
  } catch (error) {
    if (!needsLogin(error)) throw error;
  }
  // Wrangler only reports OAuth scopes for its own browser session. API
  // tokens and CI credentials are checked by Cloudflare's resource lookups.
  if (user?.loggedIn && user.authType !== 'OAuth Token') return;
  const missing = scopes.filter(scope => !user?.tokenPermissions?.includes(scope));
  if (user?.loggedIn && !missing.length) return;
  const reason = user?.loggedIn ? 'Wrangler is missing ' + missing.join(', ') + '.' : 'Wrangler needs a Cloudflare login.';
  signIn({login, interactive}, reason);
  const renewed = whoami();
  if (!renewed?.loggedIn || renewed.authType !== 'OAuth Token' ||
      !scopes.every(scope => renewed.tokenPermissions?.includes(scope)))
    throw Error('Cloudflare did not confirm the requested Pages and D1 access. Deployment stopped before any remote changes.');
}
