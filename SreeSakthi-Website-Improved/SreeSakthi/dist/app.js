'use strict';

const main = document.querySelector('main');
const nav = document.querySelector('nav');

const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

const link = (path, label, cls = '') =>
  '<a class="' + cls + '" href="#' + esc(path) + '">' + esc(label) + '</a>';

const button = (id, label, primary = false) =>
  '<button type="button" id="' + id + '" class="' + (primary ? 'primary' : '') + '">' + esc(label) + '</button>';

const on = (id, fn) => {
  const el = document.getElementById(id);
  if (el) el.onclick = fn;
};

const field = (label, html) =>
  '<label class="field">' + esc(label) + html + '</label>';

const opts = (values, sel = '') =>
  values.map(v => '<option' + (v === sel ? ' selected' : '') + '>' + esc(v) + '</option>').join('');

const select = (id, values, sel) =>
  '<select id="' + id + '">' + opts(values, sel) + '</select>';

let info, stream, timer, generation = 0, form, editor;

async function api(path, p) {
  const options = { cache: 'no-store' };
  if (p !== undefined) {
    Object.assign(options, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(p)
    });
  }
  const r = await fetch('/api/' + path, options);
  let data;
  try {
    data = await r.json();
  } catch {
    throw Error(r.ok ? 'The server returned an unreadable response.' : 'The server could not complete this request.');
  }
  if (!r.ok) throw Error(data.error || 'Request failed.');
  return data;
}

document.querySelector('.skip').addEventListener('click', event => {
  event.preventDefault();
  main.focus();
});

function message(text) {
  const e = document.getElementById('error');
  if (e) e.textContent = text;
}

function layout(html, reader = false) {
  main.className = reader ? 'reader' : '';
  main.innerHTML = html + '<p id="error" role="alert" class="error"></p>';
  main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function navigation() {
  nav.innerHTML =
    link('home', 'Overview') +
    link('topics', 'Research Pillars') +
    (info.role
      ? link(info.role === 'admin' ? 'studio' : 'workspace', 'Workspace') +
        link('services', 'Services') +
        link('dashboard', 'Question Analysis') +
        (info.role === 'admin' ? link('studio', 'Survey Studio') : '') +
        button('logout', 'Sign out')
      : '<a class="btn" href="/login">Sign in</a>');

  const active = location.hash || (location.pathname === '/admin' ? '#studio' : location.pathname === '/workspace' ? '#workspace' : '#home');
  nav.querySelectorAll('a').forEach(a => {
    if ((a.hash && a.hash === active) || (!a.hash && a.pathname === location.pathname)) {
      a.setAttribute('aria-current', 'page');
    }
  });
  on('logout', async () => {
    await api('logout', {});
    location.replace('/');
  });
}

function topicKey(topic) {
  return topic.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function topicCards() {
  return '<div class="grid">' + info.topics.map((t, idx) => {
    const num = String(idx + 1).padStart(2, '0');
    const qCount = Array.isArray(t.questions) ? t.questions.length : 0;
    return '<article class="card pillarCard">' +
      '<div>' +
        '<div class="pillarHeader">' +
          '<span class="pillarIndex">' + num + '</span>' +
          '<span>' + qCount + ' indicator' + (qCount === 1 ? '' : 's') + '</span>' +
        '</div>' +
        '<h3>' + link('topic/' + topicKey(t), t.name) + '</h3>' +
        '<p>' + esc(t.description) + '</p>' +
      '</div>' +
      '<div class="pillarFoot">' +
        '<span>' + esc(t.service || 'Community support') + '</span>' +
        link('topic/' + topicKey(t), 'Read indicators') +
      '</div>' +
    '</article>';
  }).join('') + '</div>';
}

function topicPage(key) {
  const idx = info.topics.findIndex(t => topicKey(t) === key);
  const topic = info.topics[idx];
  if (!topic) return layout('<h1>Pillar unavailable</h1>' + link('topics', 'Browse research pillars', 'btn'));
  const official = info.surveys.find(s => s.id === 1) || info.surveys[0];
  const questions = topic.questions.map(q => '<li>' + esc(q.text) + '</li>').join('');
  layout(
    '<div class="topicDetail">' +
      link('topics', 'All research pillars', 'btn') +
      '<p class="eyebrow" style="margin-top:1.5rem">Pillar ' + String(idx + 1).padStart(2, '0') + ' · ' + topic.questions.length + ' indicators</p>' +
      '<h1>' + esc(topic.name) + '</h1>' +
      '<p class="hint" style="font-size:1.05rem">' + esc(topic.description) + '</p>' +
      '<section class="panel" style="margin-top:1.25rem">' +
        '<h2>Assessment indicators</h2>' +
        '<ol>' + questions + '</ol>' +
      '</section>' +
      '<section class="panel" style="margin-top:1rem">' +
        '<p class="eyebrow">Linked Foundation Service</p>' +
        '<h3>' + esc(topic.service) + '</h3>' +
        '<p>' + esc(topic.activity) + '</p>' +
      '</section>' +
      '<div class="topicActions">' +
        (official ? link('survey/' + official.id, 'Start full assessment', 'primary') : '') +
        (info.role ? link('services/' + key, 'View service details', 'btn') : '') +
      '</div>' +
    '</div>'
  );
}

function researchTopics() {
  layout(
    '<p class="eyebrow">Research Framework</p>' +
    '<h1>Nine Pillars of Empowerment</h1>' +
    '<p class="hint">Search across all topics and assessment indicators used to measure women’s welfare and future readiness.</p>' +
    '<div class="searchBar">' +
      field('Filter by keyword', '<input type="search" id="topicQuery" placeholder="e.g., digital, property, childcare, safety…">') +
    '</div>' +
    '<p id="topicCount" class="status" role="status"></p>' +
    '<div id="topicResults" class="grid"></div>'
  );

  const search = document.getElementById('topicQuery');
  function update() {
    const term = search.value.trim().toLowerCase();
    const topics = info.topics.filter(t =>
      [t.name, t.description, t.service, ...t.questions.map(q => q.text)].join(' ').toLowerCase().includes(term)
    );
    document.getElementById('topicCount').textContent = 'Showing ' + topics.length + ' of ' + info.topics.length + ' pillars';
    document.getElementById('topicResults').innerHTML = topics.length
      ? topics.map(t =>
          '<article class="card pillarCard">' +
            '<div>' +
              '<div class="pillarHeader">' +
                '<span class="pillarIndex">' + String(info.topics.indexOf(t) + 1).padStart(2, '0') + '</span>' +
                '<span>' + t.questions.length + ' indicators</span>' +
              '</div>' +
              '<h3>' + link('topic/' + topicKey(t), t.name) + '</h3>' +
              '<p>' + esc(t.description) + '</p>' +
              '<details style="margin-top:.75rem"><summary>Preview indicators</summary><ol style="padding-left:1.2rem;margin:.5rem 0 0">' +
                t.questions.map(q => '<li style="margin-bottom:.4rem">' + esc(q.text) + '</li>').join('') +
              '</ol></details>' +
            '</div>' +
            '<div class="pillarFoot">' +
              '<span>' + esc(t.service) + '</span>' +
              link('topic/' + topicKey(t), 'Open pillar') +
            '</div>' +
          '</article>'
        ).join('')
      : '<div class="panel"><p>No matching pillars found. Try a broader term.</p></div>';
  }
  search.oninput = update;
  update();
}

function surveys() {
  return info.surveys.length
    ? '<div class="grid">' + info.surveys.map(s =>
        '<article class="card">' +
          '<p class="status">Open for responses</p>' +
          '<h3>' + esc(s.title) + '</h3>' +
          link('survey/' + s.id, 'Open assessment', 'primary') +
        '</article>'
      ).join('') + '</div>'
    : '<p class="hint">There are currently no open surveys.</p>';
}

function home() {
  const official = info.surveys.find(s => s.title === info.title) || info.surveys[0];
  const totalQ = info.topics.reduce((sum, t) => sum + (t.questions?.length || 0), 0);

  layout(
    '<section class="editorialHero">' +
      '<div class="heroHeadline">' +
        '<span class="eyebrow">SreeSakthi Women Welfare &amp; Empowerment Foundation</span>' +
        '<h1>' + esc(info.title) + '</h1>' +
        '<p class="heroLead">' + esc(info.purpose) + '</p>' +
        '<div class="heroActions">' +
          (official ? link('survey/' + official.id, 'Begin Assessment', 'primary') : '<span class="status">Assessment currently closed</span>') +
          link('topics', 'Examine the 9 Pillars', 'btn') +
        '</div>' +
      '</div>' +
      '<aside class="ledger" aria-label="Assessment specifications">' +
        '<h2 class="ledgerTitle">Assessment Ledger</h2>' +
        '<div class="ledgerRow"><span>Core indicators</span><strong>' + totalQ + '</strong></div>' +
        '<div class="ledgerRow"><span>Research pillars</span><strong>' + info.topics.length + '</strong></div>' +
        '<div class="ledgerRow"><span>States &amp; Union Territories</span><strong>' + info.states.length + '</strong></div>' +
        '<div class="ledgerRow"><span>Personal identifiers collected</span><strong>0</strong></div>' +
      '</aside>' +
    '</section>' +

    '<section class="principles" aria-label="Research commitments">' +
      '<div class="principle"><h3>Zero Identifying Data</h3><p>No names, phone numbers, or device coordinates are ever requested or stored.</p></div>' +
      '<div class="principle"><h3>Voluntary Pacing</h3><p>Skip any question freely and review every answer before submitting.</p></div>' +
      '<div class="principle"><h3>Actionable Welfare Evidence</h3><p>Aggregated findings inform scholarships, legal-aid clinics, and safety referrals.</p></div>' +
    '</section>' +

    '<div class="sectionHead">' +
      '<div><span class="eyebrow">Research Scope</span><h2>Nine Pillars of Women’s Empowerment</h2></div>' +
      link('topics', 'Search all indicators', 'btn') +
    '</div>' +
    topicCards()
  );
}

function areas() {
  const options = [
    ['services', 'Foundation Services', 'Community programmes and referral pathways mapped by pillar.'],
    ['topics', 'Research Pillars', 'Inspect all nine assessment domains and indicator wording.'],
    ['dashboard', 'Question Analysis', 'Participation trends, sentiment ratios, and response distributions.']
  ];
  return '<div class="areaGrid">' + options.map(([path, title, desc]) =>
    '<a class="areaTile" href="#' + path + '"><span class="areaName">' + title + '</span><span class="hint">' + desc + '</span></a>'
  ).join('') + '</div>';
}

function accountPanel() {
  return '<details class="panel preferences" style="margin-top:1.5rem"><summary>Account &amp; sign-in settings</summary><div id="googleLink" style="margin-top:.5rem"></div>' +
    (info.role === 'admin'
      ? '<form id="googleConfig" style="margin-top:1rem">' +
          field('Google OAuth Web client ID', '<input name="client" required placeholder="…apps.googleusercontent.com">') +
          '<p class="hint">In Google Cloud, add ' + esc(location.origin) + ' as an authorized JavaScript origin for this client.</p>' +
          '<button type="submit">Save Google configuration</button>' +
        '</form>'
      : '') +
    '</details>';
}

function mountAccount() {
  const box = document.getElementById('googleLink');
  if (box) {
    if (info.googleLinked) box.textContent = 'Google account linked.';
    else if (info.googleEnabled) {
      box.innerHTML = button('linkGoogle', 'Link my Google account');
      on('linkGoogle', () => googleButton(box, 'link'));
    } else {
      box.textContent = 'Google sign-in is awaiting Foundation configuration.';
    }
  }
  const config = document.getElementById('googleConfig');
  if (config) {
    config.onsubmit = async e => {
      e.preventDefault();
      try {
        await api('google-config', { clientId: config.elements.client.value.trim() });
        await route();
      } catch (err) {
        message(err.message);
      }
    };
  }
}

let gisLoad;
async function googleButton(box, intent) {
  try {
    box.textContent = 'Connecting to Google…';
    if (!gisLoad) {
      gisLoad = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        script.onload = resolve;
        script.onerror = () => { gisLoad = null; reject(Error('Google could not be reached.')); };
        document.head.append(script);
      });
    }
    await gisLoad;
    const challenge = await api('google-start', { intent });
    if (!box.isConnected) return;
    box.replaceChildren();
    google.accounts.id.initialize({
      client_id: challenge.clientId,
      nonce: challenge.nonce,
      auto_select: false,
      callback: async result => {
        try {
          const signed = await api('google-finish', { credential: result.credential });
          if (signed.linked) { await route(); return; }
          location.replace(signed.role === 'admin' ? '/admin' : '/workspace');
        } catch (err) {
          retry(err);
        }
      }
    });
    google.accounts.id.renderButton(box, { theme: 'outline', size: 'large', text: intent === 'link' ? 'continue_with' : 'signin_with' });
  } catch (err) {
    retry(err);
  }
  function retry(err) {
    box.textContent = err.message + ' ';
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = 'Retry Google sign-in';
    b.onclick = () => googleButton(box, intent);
    box.append(b);
  }
}

function serviceList(key) {
  layout(
    '<p class="eyebrow">Community Support</p>' +
    '<h1>Foundation Services</h1>' +
    '<div class="serviceList">' +
      info.topics.map(t =>
        '<details class="serviceItem"' + (topicKey(t) === key ? ' open' : '') + '>' +
          '<summary><span>' + esc(t.service) + '</span><small>' + esc(t.name) + '</small></summary>' +
          '<div><h3>Programme activity</h3><p>' + esc(t.activity) + '</p>' + link('topic/' + topicKey(t), 'View related questions', 'btn') + '</div>' +
        '</details>'
      ).join('') +
    '</div>' +
    '<h2>Available surveys</h2>' +
    surveys()
  );
}

function login(mode) {
  const admin = mode === 'admin', register = mode === 'register';
  const title = register ? 'Create a user account' : admin ? 'Administrator sign in' : 'Sign in to SreeSakthi';

  function passwordInput(name, label) {
    const autocomplete = register ? 'new-password' : 'current-password';
    return '<label class="field" for="' + name + '">' + label + '</label>' +
      '<div class="passRow">' +
        '<input id="' + name + '" name="' + name + '" type="password" autocomplete="' + autocomplete + '" required' + (register ? ' minlength="12" maxlength="256"' : '') + '>' +
        '<button type="button" data-toggle="' + name + '" aria-label="Show ' + label.toLowerCase() + '" aria-pressed="false">' +
          '<svg class="eyeIcon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
            '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z"/>' +
            '<circle cx="12" cy="12" r="2.8"/>' +
            '<path class="eyeSlash" d="M3.5 3.5l17 17"/>' +
          '</svg>' +
        '</button>' +
      '</div>';
  }

  layout(
    '<div class="loginShell">' +
      '<section class="loginPane">' +
        (admin ? '<p class="eyebrow">Admin workspace</p>' : '') +
        '<h1>' + title + '</h1>' +
        '<form id="auth">' +
          field(admin ? 'Administrator username' : 'Username',
            '<input name="name" autocomplete="username" autocapitalize="none" spellcheck="false" required' + (register ? ' minlength="3" maxlength="64" pattern="[a-zA-Z0-9_.\\-]{3,64}"' : '') + '>') +
          passwordInput('password', 'Password') +
          (register ? '<p class="hint">Use 12–256 characters for your SreeSakthi password.</p>' + passwordInput('confirm', 'Confirm password') : '') +
          '<p id="authError" class="error" role="alert"></p>' +
          '<button class="primary submitAuth" type="submit">' + (register ? 'Create account' : admin ? 'Sign in to admin workspace' : 'Sign in') + '</button>' +
        '</form>' +
        '<div id="googleEntry"></div>' +
        '<div class="loginLinks">' +
          (admin || register ? '<a href="/login">Back to user login</a>' : '<a href="/register">Create a user account</a><a href="/admin/login">Administrator login</a>') +
        '</div>' +
      '</section>' +
      '<aside class="identityPanel">' +
        '<p class="eyebrow" style="color:#d8d2c6">SreeSakthi Foundation</p>' +
        '<h2>Women’s Welfare &amp; Empowerment Platform</h2>' +
        '<p>' + (admin
          ? 'Manage questionnaires, publish survey versions, and review privacy-protected question analysis.'
          : 'Sign in to access community services, available surveys, and live research analysis.') + '</p>' +
        '<a href="/#home" style="margin-top:.75rem;font-weight:600">Participate anonymously</a>' +
      '</aside>' +
    '</div>'
  );

  const entry = document.getElementById('googleEntry');
  if (entry && info.googleEnabled) googleButton(entry, admin ? 'admin' : 'user');

  if (admin) {
    const details = document.createElement('details');
    details.className = 'firstAdmin';
    details.innerHTML =
      '<summary>Set up the first administrator</summary>' +
      '<p class="hint">Use the private setup key issued to the Foundation. Choose your website username and password.</p>' +
      '<form id="firstAdmin">' +
        field('Setup key', '<input type="password" name="setupKey" required autocomplete="off">') +
        field('Administrator username', '<input name="name" required autocomplete="username">') +
        field('New password', '<input name="password" type="password" minlength="12" required autocomplete="new-password">') +
        field('Confirm password', '<input name="confirm" type="password" required autocomplete="new-password">') +
        '<button type="submit" style="margin-top:.75rem">Create administrator</button>' +
        '<p role="status" class="status"></p>' +
      '</form>';
    document.querySelector('.loginLinks').append(details);
    const setup = details.querySelector('form');
    setup.onsubmit = async e => {
      e.preventDefault();
      const status = setup.querySelector('[role=status]'), b = setup.querySelector('button');
      b.disabled = true;
      try {
        await api('setup-admin', Object.fromEntries(new FormData(setup)));
        document.querySelector('#auth').elements.name.value = setup.elements.name.value;
        setup.reset();
        status.textContent = 'Administrator created. Sign in above.';
      } catch (err) {
        status.textContent = err.message;
      } finally {
        b.disabled = false;
      }
    };
  }

  const f = document.getElementById('auth');
  f.querySelectorAll('[data-toggle]').forEach(b => b.onclick = () => {
    const input = f.elements[b.dataset.toggle], show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    b.setAttribute('aria-pressed', String(show));
    b.setAttribute('aria-label', (show ? 'Hide ' : 'Show ') + (input.name === 'confirm' ? 'confirm password' : 'password'));
  });

  let busy = false;
  f.onsubmit = async e => {
    e.preventDefault();
    if (busy) return;
    const error = document.getElementById('authError');
    error.textContent = '';
    if (register && f.elements.password.value !== f.elements.confirm.value) {
      error.textContent = 'The passwords do not match.';
      f.elements.confirm.focus();
      return;
    }
    busy = true;
    const b = f.querySelector('[type=submit]');
    b.disabled = true;
    f.setAttribute('aria-busy', 'true');
    try {
      const payload = { name: f.elements.name.value, password: f.elements.password.value };
      if (register) payload.confirm = f.elements.confirm.value;
      else payload.role = admin ? 'admin' : 'user';
      const result = await api(register ? 'register' : 'login', payload);
      location.replace(result.role === 'admin' ? '/admin' : '/workspace');
    } catch (err) {
      error.textContent = register ? err.message : 'Unable to sign in. Check your username and password.';
      f.elements.password.value = '';
      if (register) f.elements.confirm.value = '';
      f.elements.password.focus();
    } finally {
      busy = false;
      b.disabled = false;
      f.removeAttribute('aria-busy');
    }
  };
}

const consent = 'I voluntarily agree to participate in this assessment. I understand that participation is voluntary, I can skip questions, and my responses may be used for research, programme planning and advocacy. I understand that I should not enter identifying information.';
const age = 'I confirm that I am 18 years of age or older.';
const consentChoices = ['Yes, I agree to participate', 'No, I do not agree'];
const ageChoices = ['Yes, I am 18 or older', 'No, I am under 18'];

function randomKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('');
}

function start(doc, id, preview = false) {
  form = { doc, id, preview, step: 0, answers: {}, profile: {}, state: '', gates: {}, retry: randomKey() };
  draw();
}

function isLikertEight(choices) {
  return Array.isArray(choices) && choices.length === 8 &&
    choices[0].includes('(SA)') && choices[4].includes('(SD)');
}

function parseChoiceLabel(text) {
  const m = text.match(/^(.*?)\s*\(([A-Z]+)\)$/);
  return m ? { label: m[1].trim(), code: m[2] } : { label: text, code: '' };
}

function radios(key, title, choices, values, clear = false, badge = '') {
  const selected = values[key];
  const answeredCls = selected ? ' answered' : '';
  const legendHtml = '<legend>' + (badge ? '<span class="qBadge">' + esc(badge) + '</span>' : '') + '<span>' + esc(title) + '</span></legend>';

  if (isLikertEight(choices)) {
    const core = choices.slice(0, 5);
    const extra = choices.slice(5);
    return '<fieldset class="questionCard' + answeredCls + '">' +
      legendHtml +
      '<div class="likertGrid">' +
        core.map(v => {
          const { label, code } = parseChoiceLabel(v);
          const isSel = selected === v;
          return '<label class="likertOption' + (isSel ? ' selected' : '') + '">' +
            '<input type="radio" name="' + esc(key) + '" value="' + esc(v) + '"' + (isSel ? ' checked' : '') + '>' +
            '<span class="likertCode">' + esc(code) + '</span>' +
            '<span>' + esc(label) + '</span>' +
          '</label>';
        }).join('') +
      '</div>' +
      '<div class="altChoices">' +
        extra.map(v => {
          const { label } = parseChoiceLabel(v);
          const isSel = selected === v;
          return '<label class="altChoice' + (isSel ? ' selected' : '') + '">' +
            '<input type="radio" name="' + esc(key) + '" value="' + esc(v) + '"' + (isSel ? ' checked' : '') + '>' +
            '<span>' + esc(label) + '</span>' +
          '</label>';
        }).join('') +
      '</div>' +
      (clear && selected ? '<button type="button" class="clearBtn" data-clear="' + esc(key) + '">Clear answer</button>' : '') +
    '</fieldset>';
  }

  return '<fieldset class="questionCard' + answeredCls + '">' +
    legendHtml +
    choices.map(v =>
      '<label class="choice' + (selected === v ? ' selected' : '') + '">' +
        '<input type="radio" name="' + esc(key) + '" value="' + esc(v) + '"' + (selected === v ? ' checked' : '') + '>' +
        '<span>' + esc(v) + '</span>' +
      '</label>'
    ).join('') +
    (clear && selected ? '<button type="button" class="clearBtn" data-clear="' + esc(key) + '">Clear answer</button>' : '') +
  '</fieldset>';
}

function draw() {
  const { doc, step, preview } = form;
  const n = doc.topics.length;
  const totalSteps = n + 3;
  const t = doc.topics[step - 2];
  const allQuestions = doc.topics.flatMap(x => x.questions);
  const answeredCount = Object.keys(form.answers).length;
  let title, body = '', label = '';

  if (step === 0) {
    title = 'Before you begin';
    label = 'Step 1 of ' + totalSteps + ' · Consent & Safety';
    body =
      '<div class="panel" style="margin-bottom:1.25rem">' +
        '<p style="margin:0">For adults aged 18 and above. Participation is voluntary and anonymous. You may skip any question, and you should complete this only when it is safe to do so.</p>' +
      '</div>' +
      radios('consent', consent, consentChoices, form.gates, false, '01') +
      radios('adult', age, ageChoices, form.gates, false, '02');
  } else if (step === 1) {
    title = 'Respondent profile';
    label = 'Step 2 of ' + totalSteps + ' · Optional Context';
    body =
      '<div class="panel" style="margin-bottom:1.25rem">' +
        '<h2>Location (Optional)</h2>' +
        '<p class="hint">Select your State or Union Territory. No name, street address, or device location is requested.</p>' +
        field('State / Union Territory', select('state', ['', ...info.states], form.state)) +
        '<p class="hint" id="district"></p>' +
      '</div>' +
      '<div class="panel">' +
        '<h2>Demographic Context (Optional)</h2>' +
        '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr))">' +
          Object.entries(info.profile).map(([k, v], i) => field(k, select('dem' + i, ['', ...v], form.profile[k]))).join('') +
        '</div>' +
      '</div>';
  } else if (t) {
    title = t.name;
    label = 'Pillar ' + String(step - 1).padStart(2, '0') + ' of ' + String(n).padStart(2, '0');
    body =
      (t.description ? '<p class="hint" style="margin-bottom:1rem">' + esc(t.description) + '</p>' : '') +
      (step === 2 ? '<div class="panel" style="margin-bottom:1.25rem"><p style="margin:0;font-size:.92rem">Select one response per statement. Answer personal statements based on your own experience, and community statements based on your perception. You may skip any item.</p></div>' : '') +
      t.questions.map((q, i) => radios(q.id, q.text, q.choices, form.answers, true, (step - 1) + '.' + (i + 1))).join('');
  } else {
    title = 'Review & submit';
    label = 'Final Step · Summary';
    const valid = allQuestions.filter(q => q.valid.includes(form.answers[q.id])).length;
    const skipped = allQuestions.length - answeredCount;
    body =
      '<div class="reviewSummary">' +
        '<div class="reviewStat"><strong>' + answeredCount + ' / ' + allQuestions.length + '</strong><span>Questions answered</span></div>' +
        '<div class="reviewStat"><strong>' + valid + '</strong><span>Substantive responses</span></div>' +
        '<div class="reviewStat"><strong>' + skipped + '</strong><span>Skipped / unanswered</span></div>' +
      '</div>' +
      (!valid ? '<p class="error" style="margin-bottom:1rem">Note: Very few substantive answers were selected. You can still review or submit below.</p>' : '') +
      '<details class="panel" style="margin-bottom:1rem"><summary>Respondent profile summary</summary>' +
        '<div style="padding-top:.5rem">' +
          Object.keys(info.profile).concat('State / Union Territory').map(k =>
            '<p style="margin:.35rem 0"><strong>' + esc(k) + ':</strong> ' + esc((k === 'State / Union Territory' ? form.state : form.profile[k]) || 'Skipped') + '</p>'
          ).join('') +
        '</div>' +
      '</details>' +
      doc.topics.map((x, i) => {
        const tAns = x.questions.filter(q => form.answers[q.id]).length;
        return '<section class="panel" style="margin:1rem 0">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:.5rem;flex-wrap:wrap">' +
            '<h2 style="margin:0;font-size:1.25rem">' + esc(x.name) + '</h2>' +
            '<span class="status">' + tAns + ' / ' + x.questions.length + ' answered</span>' +
          '</div>' +
          x.questions.map((q, j) => {
            const ans = form.answers[q.id];
            return '<div class="answerReview">' +
              '<p>' + esc(q.text) + '</p>' +
              '<span class="answerPill' + (ans ? '' : ' skipped') + '">' + esc(ans || 'Skipped') + '</span>' +
              (!ans ? '<button type="button" data-edit="' + (i + 2) + '" data-item="' + j + '" aria-label="Return to question ' + (i + 1) + '.' + (j + 1) + '">Answer</button>' : '') +
            '</div>';
          }).join('') +
          '<button type="button" data-edit="' + (i + 2) + '" style="margin-top:.75rem">Edit pillar</button>' +
        '</section>';
      }).join('') +
      '<div class="helplineCard">' +
        '<strong>Support &amp; Helplines (India)</strong>' +
        '<p style="margin:0;font-size:.92rem">If you or someone you know needs immediate assistance, call the <strong>Women Helpline at 181</strong> or the <strong>Emergency Number 112</strong>.</p>' +
      '</div>' +
      '<p class="hint">Thank you for contributing to women’s welfare and empowerment research. Submit below to save your anonymous response.</p>';
  }

  const pct = Math.round(((step + 1) / totalSteps) * 100);

  layout(
    (preview ? '<p class="status">Phone preview · ' + link('studio', 'Return to studio') + '</p>' : '') +
    '<div class="' + (preview ? 'preview' : '') + '">' +
      '<div class="readerHeader">' +
        '<div class="readerMeta">' +
          '<span class="eyebrow" style="margin:0">' + esc(label || doc.title) + '</span>' +
          '<span class="status">' + answeredCount + ' of ' + allQuestions.length + ' answered · ' + pct + '%</span>' +
        '</div>' +
        '<div class="meter"><i style="width:' + pct + '%"></i></div>' +
      '</div>' +
      '<h1>' + esc(title) + '</h1>' +
      body +
      '<div class="actions">' +
        (step ? button('back', 'Back') : link(preview ? 'studio' : 'home', 'Cancel', 'btn')) +
        button('next', step === n + 2 ? (preview ? 'Finish preview' : 'Submit assessment') : form.fromReview ? 'Return to review' : 'Continue', true) +
      '</div>' +
    '</div>',
    true
  );

  main.querySelectorAll('input[type=radio]').forEach(el => {
    el.onchange = () => {
      (step === 0 ? form.gates : form.answers)[el.name] = el.value;
      const fs = el.closest('fieldset');
      fs.classList.add('answered');
      fs.querySelectorAll('label').forEach(l => l.classList.toggle('selected', l.querySelector('input').checked));
      if (step >= 2 && step < n + 2 && !fs.querySelector('.clearBtn')) {
        const clr = document.createElement('button');
        clr.type = 'button';
        clr.className = 'clearBtn';
        clr.dataset.clear = el.name;
        clr.textContent = 'Clear answer';
        clr.onclick = () => clearAnswer(clr);
        fs.append(clr);
      }
      const meta = main.querySelector('.readerMeta .status');
      if (meta) {
        const nowAns = Object.keys(form.answers).length;
        meta.textContent = nowAns + ' of ' + allQuestions.length + ' answered · ' + pct + '%';
      }
    };
  });

  function clearAnswer(btn) {
    delete form.answers[btn.dataset.clear];
    const fs = btn.closest('fieldset');
    fs.classList.remove('answered');
    fs.querySelectorAll('input').forEach(x => { x.checked = false; });
    fs.querySelectorAll('.selected').forEach(x => x.classList.remove('selected'));
    btn.remove();
    const meta = main.querySelector('.readerMeta .status');
    if (meta) {
      const nowAns = Object.keys(form.answers).length;
      meta.textContent = nowAns + ' of ' + allQuestions.length + ' answered · ' + pct + '%';
    }
  }

  main.querySelectorAll('[data-clear]').forEach(b => { b.onclick = () => clearAnswer(b); });

  if (step === 1) {
    const state = document.getElementById('state'), district = document.getElementById('district');
    state.onchange = () => {
      form.state = state.value;
      district.textContent = form.state ? 'District-level selection is not requested in this version.' : '';
    };
    state.onchange();
    Object.keys(info.profile).forEach((k, i) => {
      document.getElementById('dem' + i).onchange = e => {
        if (e.target.value) form.profile[k] = e.target.value;
        else delete form.profile[k];
      };
    });
  }

  main.querySelectorAll('[data-edit]').forEach(b => {
    b.onclick = () => {
      form.step = +b.dataset.edit;
      form.fromReview = true;
      const item = b.dataset.item;
      draw();
      if (item !== undefined) {
        const input = main.querySelectorAll('fieldset')[Number(item)]?.querySelector('input');
        if (input) {
          input.focus();
          input.closest('fieldset').scrollIntoView({ block: 'start' });
        }
      }
    };
  });

  on('back', () => {
    if (form.fromReview) { form.fromReview = false; form.step = n + 2; }
    else form.step--;
    draw();
  });

  on('next', async e => {
    if (step === 0) {
      if (form.gates.consent === consentChoices[1] || form.gates.adult === ageChoices[1]) {
        const reason = form.gates.consent === consentChoices[1] ? 'consent was not given' : 'the respondent is under 18';
        if (!preview) form = null;
        layout(
          '<div class="panel"><h1>Thank you for your time.</h1><p>The assessment ends here because ' + reason + '.</p>' +
          link(preview ? 'studio' : 'home', 'Return', 'primary') + '</div>',
          true
        );
        return;
      }
      if (!form.gates.adult || !form.gates.consent) {
        message('Please select a consent response and confirm your age to continue.');
        return;
      }
    }
    if (form.fromReview) { form.fromReview = false; form.step = n + 2; draw(); return; }
    if (step < n + 2) { form.step++; draw(); return; }
    if (preview) { location.hash = 'studio'; return; }

    const b = e.currentTarget;
    b.disabled = true;
    main.querySelectorAll('button').forEach(x => { x.disabled = true; });
    try {
      await api('submit', {
        version: form.id,
        consent: true,
        adult: true,
        retry: form.retry,
        answers: form.answers,
        profile: form.profile,
        state: form.state
      });
      form = null;
      layout(
        '<div class="panel">' +
          '<p class="eyebrow">Response Recorded</p>' +
          '<h1>Thank you for participating.</h1>' +
          '<p>Your anonymous assessment has been saved securely.</p>' +
          '<div class="topicActions">' + link('home', 'Return home', 'primary') + link('topics', 'Explore research pillars', 'btn') + '</div>' +
        '</div>',
        true
      );
    } catch (err) {
      message(err.message + ' Your answers are still preserved.');
      main.querySelectorAll('button').forEach(x => { x.disabled = false; });
    }
  });
}

const display = x => x == null ? 'Withheld' : String(x);

function table(headers, rows) {
  return '<details><summary>View data table</summary><table><thead><tr>' +
    headers.map(h => '<th scope="col">' + esc(h) + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows.map(r => '<tr>' + r.map((v, i) => i ? '<td>' + esc(display(v)) + '</td>' : '<th scope="row">' + esc(v) + '</th>').join('') + '</tr>').join('') +
    '</tbody></table></details>';
}

function bars(rows) {
  const max = Math.max(1, ...rows.map(x => x[1] || 0));
  return '<div aria-hidden="true">' + rows.map(([name, v]) =>
    '<div class="barrow"><span>' + esc(name) + '</span><div class="track"><div class="fill" style="width:' + ((v || 0) / max * 100) + '%"></div></div><span>' + display(v) + '</span></div>'
  ).join('') + '</div>';
}

function questionAnalysis(q) {
  if (!q.counts || !q.valid) return '';
  const agree = (q.counts[0] || 0) + (q.counts[1] || 0);
  const neutral = q.counts[2] || 0;
  const disagree = (q.counts[3] || 0) + (q.counts[4] || 0);
  const isLikert = q.labels.length >= 6 && q.labels[0].includes('(SA)');
  if (!isLikert || q.valid <= 0) return '';
  const aPct = Math.round((agree / q.valid) * 100);
  const nPct = Math.round((neutral / q.valid) * 100);
  const dPct = Math.max(0, 100 - aPct - nPct);
  const net = aPct - dPct;
  return '<div class="sentimentBox">' +
    '<div class="sentimentHeader">' +
      '<strong style="font-size:.9rem">Question Sentiment Analysis</strong>' +
      '<span class="status">Net Agreement: ' + (net > 0 ? '+' : '') + net + '%</span>' +
    '</div>' +
    '<div class="sentimentBar" role="img" aria-label="Agreement ' + aPct + '%, Neutral ' + nPct + '%, Disagreement ' + dPct + '%">' +
      '<div class="segAgree" style="width:' + aPct + '%"></div>' +
      '<div class="segNeutral" style="width:' + nPct + '%"></div>' +
      '<div class="segDisagree" style="width:' + dPct + '%"></div>' +
    '</div>' +
    '<div class="sentimentLegend">' +
      '<span><i class="dot segAgree"></i>Agree: ' + aPct + '% (' + agree + ')</span>' +
      '<span><i class="dot segNeutral"></i>Neutral: ' + nPct + '% (' + neutral + ')</span>' +
      '<span><i class="dot segDisagree"></i>Disagree: ' + dPct + '% (' + disagree + ')</span>' +
    '</div>' +
  '</div>';
}

function trend(days) {
  if (!days) return '<p class="hint">Daily counts withheld to protect small groups.</p>';
  const rows = Object.entries(days).sort((a, b) => a[0].localeCompare(b[0]));
  if (!rows.length) return '<p class="hint">No eligible submissions in this period.</p>' + table(['Date (UTC)', 'Submissions'], []);
  const dates = rows.map(r => Date.parse(r[0])), first = dates[0], span = Math.max(1, dates[dates.length - 1] - first);
  const max = Math.max(1, ...rows.map(r => r[1]));
  const coords = rows.map((r, i) => [rows.length === 1 ? 250 : 12 + 476 * (dates[i] - first) / span, 110 - 92 * r[1] / max]);
  const linePts = coords.map(x => x.join(',')).join(' ');
  const areaPts = coords[0][0] + ',115 ' + linePts + ' ' + coords[coords.length - 1][0] + ',115';
  return '<svg class="trend" viewBox="0 0 500 125" role="img" aria-label="Counts on submission dates">' +
    '<defs><linearGradient id="trendGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#182b3a" stop-opacity="0.18"/><stop offset="100%" stop-color="#182b3a" stop-opacity="0"/></linearGradient></defs>' +
    '<polygon points="' + areaPts + '" fill="url(#trendGrad)"/>' +
    '<polyline points="' + linePts + '" stroke="#182b3a" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>' +
    coords.map(x => '<circle cx="' + x[0] + '" cy="' + x[1] + '" r="4" fill="#b5452b" stroke="#fcfbf8" stroke-width="1.5"/>').join('') +
    '</svg><p class="hint">' + esc(rows[0][0]) + ' — ' + esc(rows[rows.length - 1][0]) + ' · Submission days (UTC)</p>' +
    table(['Date (UTC)', 'Submissions'], rows);
}

async function dashboard(gen) {
  const versions = await api('versions');
  if (gen !== generation) return;
  layout(
    '<p class="eyebrow">Privacy-Protected Insights</p>' +
    '<h1>Question &amp; Response Analysis</h1>' +
    '<p class="hint">Eligible assessments, pillar participation, and question-level sentiment breakdown.</p>' +
    '<div class="filters">' +
      field('Survey version', '<select id="version">' + versions.map(v => '<option value="' + v.id + '">' + esc(v.label) + '</option>').join('') + '</select>') +
      field('From', '<input type="date" id="from">') +
      field('Through', '<input type="date" id="to">') +
      field('State / Union Territory', select('region', ['All states', ...info.states])) +
    '</div>' +
    '<p id="connection" class="status">Connecting…</p>' +
    '<div class="grid" style="margin:1rem 0">' +
      '<section class="panel"><p class="eyebrow">Participation</p><h2 style="margin:.2rem 0">Eligible assessments</h2><strong id="total" class="kpi">—</strong></section>' +
      '<section class="panel"><p class="eyebrow">Timeline</p><h2 style="margin:.2rem 0">Participation over time</h2><div id="trend"></div></section>' +
    '</div>' +
    '<section class="panel" style="margin:1rem 0"><h2>Substantive responses by pillar</h2><div id="topicsChart"></div></section>' +
    '<section class="panel" style="margin:1rem 0"><h2>Question-level analysis</h2>' + field('Select indicator', '<select id="question"></select>') + '<div id="distribution"></div></section>' +
    '<p class="hint">Counts for groups of 1–4 participants are withheld to protect anonymity.</p>'
  );

  const el = id => document.getElementById(id);
  let serial = 0, last = '', result, signature = '';

  function question() {
    const q = result.questions.find(q => q.id === el('question').value);
    if (!q) return;
    const rows = q.labels.map((v, i) => [v, q.counts ? q.counts[i] : null]);
    el('distribution').innerHTML =
      (q.counts ? '<p class="status">' + q.answered + ' answered · ' + q.valid + ' valid · ' + result.total + ' eligible submissions</p>' : '<p class="hint">Distribution and denominators withheld for small sample protection.</p>') +
      questionAnalysis(q) +
      bars(rows) +
      table(['Choice', 'Count'], rows);
  }

  async function refresh() {
    const request = ++serial;
    const f = new URLSearchParams({
      version: el('version').value,
      from: el('from').value,
      to: el('to').value,
      state: el('region').selectedIndex ? el('region').value : ''
    });
    try {
      if (f.get('from') && f.get('to') && f.get('from') > f.get('to')) {
        throw Error('Choose an end date on or after the start date.');
      }
      const d = await api('dashboard?' + f);
      if (gen !== generation || request !== serial) return;
      const nextSignature = JSON.stringify([f.toString(), d.total, d.days, d.topics, d.questions]);
      last = new Date(d.updated).toLocaleTimeString();
      el('connection').textContent = 'Live · Last updated ' + last;
      if (signature === nextSignature) return;
      signature = nextSignature;

      const sections = ['trend', 'topicsChart', 'distribution'];
      const focused = sections.find(id => el(id).querySelector('summary') === document.activeElement);
      const openTables = sections.filter(id => el(id).querySelector('details[open]'));
      result = d;
      el('total').textContent = display(d.total);
      el('trend').innerHTML = trend(d.days);
      const topics = d.topics.map(t => [t.name, t.valid, t.answered]);
      el('topicsChart').innerHTML = bars(topics) + table(['Pillar', 'Valid answers', 'Answered'], topics) + (topics.every(t => t[1] === 0) ? '<p class="hint">Not enough valid answers.</p>' : '');

      const old = el('question').value, selectEl = el('question');
      const choices = d.questions.map(q => '<option value="' + esc(q.id) + '">' + esc(q.text) + '</option>').join('');
      if (selectEl.dataset.version !== f.get('version')) {
        selectEl.innerHTML = choices;
        selectEl.dataset.version = f.get('version');
        if (d.questions.some(q => q.id === old)) selectEl.value = old;
      }
      question();
      openTables.forEach(id => { const details = el(id).querySelector('details'); if (details) details.open = true; });
      if (focused) el(focused).querySelector('summary')?.focus({ preventScroll: true });
    } catch (err) {
      if (gen === generation && request === serial) {
        el('connection').textContent = 'Update interrupted · ' + err.message + (last ? ' · Last updated ' + last : '');
      }
    }
  }

  ['version', 'from', 'to', 'region'].forEach(id => el(id).onchange = refresh);
  el('question').onchange = question;
  window.ononline = refresh;
  window.onoffline = () => { el('connection').textContent = 'Connection interrupted · Last updated ' + (last || '—'); };
  timer = setInterval(refresh, 15000);
  await refresh();
}

async function studio(gen) {
  const records = await api('studio');
  if (gen !== generation) return;
  layout(
    '<section class="workspaceHead"><p class="eyebrow">Administrator workspace</p><h1>Survey Studio</h1></section>' +
    areas() +
    '<div class="actions">' +
      button('new', 'Create new survey', true) +
      '<div style="display:flex;gap:.5rem;flex-wrap:wrap">' +
        link('dashboard', 'Question analysis', 'btn') +
        '<a class="btn" href="/planning">Programme &amp; grant planner</a>' +
      '</div>' +
    '</div>' +
    '<div class="grid">' +
      records.map((r, i) =>
        '<article class="card">' +
          '<p class="status">' + (r.live ? 'Open' : 'Closed') + (r.draft ? ' · Draft available' : '') + '</p>' +
          '<h3>' + esc(r.doc.title) + '</h3>' +
          '<div style="display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.75rem">' +
            '<button type="button" data-open="' + i + '">Edit survey</button>' +
            (r.live ? '<button type="button" data-close="' + i + '">Close survey</button>' : '') +
          '</div>' +
        '</article>'
      ).join('') +
    '</div>' +
    accountPanel()
  );
  mountAccount();
  on('new', () => { editor = { doc: { title: '', topics: [newTopic()] } }; edit(); });
  main.querySelectorAll('[data-open]').forEach(b => { b.onclick = () => { editor = records[+b.dataset.open]; edit(); }; });
  main.querySelectorAll('[data-close]').forEach(b => {
    b.onclick = async () => {
      const r = records[+b.dataset.close];
      if (!confirm('Close this survey to new submissions?')) return;
      try { await api('close', { id: r.id, revision: r.revision }); route(); } catch (err) { message(err.message); }
    };
  });
}

const LIKERT_PRESET = [
  'Strongly agree (SA)', 'Agree (A)', 'Neither agree nor disagree (N)', 'Disagree (D)', 'Strongly disagree (SD)',
  'Not sure (NS)', 'Not applicable (NA)', 'Prefer not to answer (P)'
];

function newQuestion() {
  return { id: 'q' + randomKey().slice(0, 12), text: '', choices: [...LIKERT_PRESET], valid: LIKERT_PRESET.slice(0, 5) };
}
function newTopic() { return { name: '', questions: [newQuestion()] }; }
function moveUp(list, index) {
  if (index > 0) { const entry = list.splice(index, 1)[0]; list.splice(index - 1, 0, entry); }
}

function validateSurvey(doc) {
  if (!doc.title || !doc.title.trim()) return 'Add a title before saving the survey.';
  if (!Array.isArray(doc.topics) || !doc.topics.length) return 'Add at least one pillar.';
  for (let i = 0; i < doc.topics.length; i++) {
    const topic = doc.topics[i];
    if (!topic.name || !topic.name.trim()) return 'Give pillar ' + (i + 1) + ' a name.';
    if (!Array.isArray(topic.questions) || !topic.questions.length) return 'Pillar ' + (i + 1) + ' needs at least one question.';
    for (let j = 0; j < topic.questions.length; j++) {
      const q = topic.questions[j], choices = Array.isArray(q.choices) ? q.choices : [], valid = Array.isArray(q.valid) ? q.valid : [];
      if (!q.text || !q.text.trim()) return 'Add wording to question ' + (j + 1) + ' in pillar ' + (i + 1) + '.';
      if (choices.length < 2 || new Set(choices).size !== choices.length) return 'Question ' + (j + 1) + ' in pillar ' + (i + 1) + ' needs at least two different choices.';
      if (!valid.length || valid.some(v => !choices.includes(v))) return 'Check the valid choices for question ' + (j + 1) + ' in pillar ' + (i + 1) + '.';
    }
  }
  return '';
}

function edit() {
  const doc = editor.doc;
  layout(
    '<p class="eyebrow">Survey Studio</p>' +
    '<h1>Edit questionnaire</h1>' +
    field('Survey title', '<input id="title" maxlength="180" value="' + esc(doc.title) + '">') +
    doc.topics.map((t, i) =>
      '<section class="panel studio-topic" style="margin:1.25rem 0">' +
        field('Pillar ' + (i + 1), '<input data-t="' + i + '" value="' + esc(t.name) + '">') +
        t.questions.map((q, j) =>
          '<fieldset style="margin:1rem 0">' +
            '<legend>Question ' + (j + 1) + '</legend>' +
            field('Wording', '<textarea data-q="' + i + ',' + j + '">' + esc(q.text) + '</textarea>') +
            '<div class="presetRow">' +
              '<button type="button" class="presetBtn" data-preset="likert,' + i + ',' + j + '">Preset: 5-pt Likert + Skip</button>' +
              '<button type="button" class="presetBtn" data-preset="yesno,' + i + ',' + j + '">Preset: Yes / No</button>' +
              '<button type="button" class="presetBtn" data-preset="freq,' + i + ',' + j + '">Preset: Frequency</button>' +
            '</div>' +
            field('Choices · one per line', '<textarea data-c="' + i + ',' + j + '">' + esc(q.choices.join('\n')) + '</textarea>') +
            field('Valid choices · one per line', '<textarea data-v="' + i + ',' + j + '">' + esc(q.valid.join('\n')) + '</textarea>') +
            '<div style="display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.75rem">' +
              (j ? '<button type="button" data-upq="' + i + ',' + j + '">Move up</button>' : '') +
              '<button type="button" data-remove="' + i + ',' + j + '">Remove question</button>' +
            '</div>' +
          '</fieldset>'
        ).join('') +
        '<div style="display:flex;gap:.5rem;flex-wrap:wrap">' +
          (i ? '<button type="button" data-upt="' + i + '">Move pillar up</button>' : '') +
          '<button type="button" data-add="' + i + '">Add question</button>' +
          '<button type="button" data-drop="' + i + '">Remove pillar</button>' +
        '</div>' +
      '</section>'
    ).join('') +
    button('topic', 'Add pillar') +
    '<div class="actions">' +
      '<div style="display:flex;gap:.5rem;flex-wrap:wrap">' + button('save', 'Save draft') + button('preview', 'Phone preview') + '</div>' +
      button('publish', 'Publish version', true) +
    '</div>' +
    link('studio', 'Back to survey studio', 'btn')
  );

  function sync() {
    doc.title = document.getElementById('title').value.trim();
    main.querySelectorAll('[data-t]').forEach(x => { doc.topics[x.dataset.t].name = x.value.trim(); });
    for (const [attr, key] of [['q', 'text'], ['c', 'choices'], ['v', 'valid']]) {
      main.querySelectorAll('[data-' + attr + ']').forEach(x => {
        const [i, j] = x.dataset[attr].split(',');
        doc.topics[i].questions[j][key] = attr === 'q'
          ? x.value.trim()
          : x.value.split('\n').map(s => s.trim()).filter(Boolean);
      });
    }
  }

  function change(fn) { sync(); fn(); edit(); }

  main.querySelectorAll('[data-preset]').forEach(b => {
    b.onclick = () => change(() => {
      const [kind, i, j] = b.dataset.preset.split(',');
      const q = doc.topics[+i].questions[+j];
      if (kind === 'likert') { q.choices = [...LIKERT_PRESET]; q.valid = LIKERT_PRESET.slice(0, 5); }
      else if (kind === 'yesno') { q.choices = ['Yes', 'No', 'Prefer not to answer']; q.valid = ['Yes', 'No']; }
      else if (kind === 'freq') { q.choices = ['Always', 'Often', 'Sometimes', 'Rarely', 'Never', 'Prefer not to answer']; q.valid = ['Always', 'Often', 'Sometimes', 'Rarely', 'Never']; }
    });
  });

  main.querySelectorAll('[data-upt]').forEach(b => { b.onclick = () => change(() => moveUp(doc.topics, +b.dataset.upt)); });
  main.querySelectorAll('[data-upq]').forEach(b => { b.onclick = () => change(() => { const [i, j] = b.dataset.upq.split(',').map(Number); moveUp(doc.topics[i].questions, j); }); });
  on('topic', () => change(() => doc.topics.push(newTopic())));
  main.querySelectorAll('[data-add]').forEach(b => { b.onclick = () => change(() => doc.topics[b.dataset.add].questions.push(newQuestion())); });
  main.querySelectorAll('[data-remove]').forEach(b => { b.onclick = () => change(() => { const [i, j] = b.dataset.remove.split(','); doc.topics[i].questions.splice(+j, 1); }); });
  main.querySelectorAll('[data-drop]').forEach(b => { b.onclick = () => change(() => doc.topics.splice(+b.dataset.drop, 1)); });
  on('preview', () => { sync(); location.hash = 'preview'; });

  for (const action of ['save', 'publish']) {
    on(action, async e => {
      sync();
      const issue = validateSurvey(doc);
      if (issue) { message(issue); return; }
      const b = e.currentTarget;
      b.disabled = true;
      try {
        await api(action, { id: editor.id, revision: editor.revision, doc });
        editor = null;
        await route();
      } catch (err) {
        message(err.message);
        b.disabled = false;
      }
    });
  }
}

async function route() {
  const gen = ++generation;
  if (stream) { stream.close(); stream = null; }
  clearInterval(timer);
  window.ononline = null;
  window.onoffline = null;

  const paths = { '/login': 'login/user', '/admin/login': 'login/admin', '/register': 'register', '/admin': 'studio', '/workspace': 'workspace' };
  const [page, arg] = (location.hash.slice(1) || paths[location.pathname] || 'home').split('/');

  try {
    info = await api('info');
    if (gen !== generation) return;
    navigation();

    if (page === 'home') return home();
    if (page === 'topic') return topicPage(arg);
    if (page === 'topics') return researchTopics();
    if (page === 'login' && info.role && (arg === 'admin') === (info.role === 'admin')) {
      location.replace(info.role === 'admin' ? '/admin' : '/workspace');
      return;
    }
    if (page === 'login') return login(arg);
    if (page === 'register') return login('register');
    if (page === 'survey') {
      const d = await api('survey?id=' + encodeURIComponent(arg));
      if (gen === generation) start(d, Number(arg));
      return;
    }
    if (!info.role) return login(page === 'studio' ? 'admin' : 'user');
    if (page === 'workspace') {
      layout('<section class="workspaceHead"><p class="eyebrow">SreeSakthi Foundation</p><h1>User workspace</h1></section>' + areas() + '<h2>Available surveys</h2>' + surveys() + accountPanel());
      mountAccount();
      return;
    }
    if (page === 'services') return serviceList(arg);
    if (page === 'dashboard') return await dashboard(gen);
    if (info.role === 'admin' && page === 'preview' && editor) return start(editor.doc, 0, true);
    if (info.role === 'admin' && page === 'studio') {
      if (form && form.preview && editor) { form = null; return edit(); }
      return await studio(gen);
    }
    layout('<h1>Page unavailable</h1>' + link('home', 'Return home', 'btn'));
  } catch (err) {
    if (gen === generation) {
      layout('<h1>Unable to open this page</h1><p>' + esc(err.message) + '</p>' + button('retryPage', 'Try again', true));
    }
    on('retryPage', route);
  }
}

window.addEventListener('hashchange', route);
route();
