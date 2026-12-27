// Pollinations Pay: OAuth 2.1 code flow with PKCE. The user's own balance pays.
const PAY = {
  key: () => sessionStorage.getItem('pk_token' + location.pathname),
  redirect: () => location.origin + location.pathname,
  b64: b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''),
  async signIn() {
    const verifier = PAY.b64(crypto.getRandomValues(new Uint8Array(48)));
    const state = PAY.b64(crypto.getRandomValues(new Uint8Array(16)));
    sessionStorage.setItem('pk_verifier', verifier);
    sessionStorage.setItem('pk_state', state);
    const challenge = PAY.b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    location.href = 'https://enter.pollinations.ai/authorize?' + new URLSearchParams({
      response_type: 'code', redirect_uri: PAY.redirect(), scope: 'profile', budget: '1', expiry: '7',
      state, code_challenge: challenge, code_challenge_method: 'S256' });
  },
  async finish() {
    const q = new URLSearchParams(location.search);
    const code = q.get('code');
    if (!code && !q.get('error')) return;
    const ok = q.get('state') === sessionStorage.getItem('pk_state');
    const verifier = sessionStorage.getItem('pk_verifier');
    history.replaceState(null, '', PAY.redirect());
    sessionStorage.removeItem('pk_state'); sessionStorage.removeItem('pk_verifier');
    if (!ok || !code) throw new Error('Sign-in was cancelled or could not be verified. Try again.');
    const r = await fetch('https://enter.pollinations.ai/api/oauth/token', { method: 'POST',
      body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: PAY.redirect(), code_verifier: verifier }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.access_token) throw new Error('Sign-in failed (' + r.status + ').');
    sessionStorage.setItem('pk_token' + location.pathname, d.access_token);
  },
  signOut() { sessionStorage.removeItem('pk_token' + location.pathname); },
  async call(url, opts = {}) {
    const r = await fetch(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: 'Bearer ' + PAY.key() } });
    if (r.ok) return r;
    if (r.status === 401) { PAY.signOut(); throw new Error('Your session ended. Sign in again.'); }
    if (r.status === 402) throw new Error('Out of balance. Add credit or earn quest credit at enter.pollinations.ai.');
    throw new Error('Pollinations returned ' + r.status + '. Try again.');
  },
  async json(system, user, model = 'openai/gpt-5.4-nano') {
    const r = await PAY.call('https://gen.pollinations.ai/v1/chat/completions', { method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, response_format: { type: 'json_object' },
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }) });
    const text = (await r.json()).choices?.[0]?.message?.content || '';
    try { return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); }
    catch { throw new Error('The model sent an unreadable answer. Try again.'); }
  }
};
// Build DOM without innerHTML: model and web text is never parsed as HTML.
function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) k.startsWith('on') ? n[k] = v : n.setAttribute(k, v);
  n.append(...kids.filter(k => k != null));
  return n;
}
