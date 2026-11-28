// Sanjal feed: the single-page client. Plain JavaScript, no build step.
// All user text is inserted with textContent (never innerHTML) to keep it safe.
(() => {
  'use strict';

  const view = document.getElementById('view');
  const state = { me: null, loaded: false };
  const MAX = 500;

  // ---------- helpers ----------

  function h(tag, attrs = {}, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of children.flat()) {
      if (c == null || c === false) continue;
      el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return el;
  }

  const ICONS = {
    back: 'M15 18l-6-6 6-6',
    reply: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z',
    like: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
    repost: 'M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4',
    trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
    logout: 'M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3',
  };
  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', ICONS[name]);
    svg.append(path);
    return svg;
  }

  const logoSvg = () => {
    const wrap = h('span');
    wrap.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="8" cy="9" r="3.2"/><circle cx="24" cy="9" r="3.2"/><circle cx="16" cy="23" r="3.2"/><path d="M8 9 16 23 24 9M8 9h16" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
    return wrap.firstChild;
  };

  // A stable colour per handle, picked from a warm palette.
  function avatar(user, big) {
    let n = 0;
    for (const ch of user.handle) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
    const letter = [...(user.name || user.handle).trim()][0] || '?';
    return h('div', { class: `avatar c${n % 8}` + (big ? ' big' : ''), 'aria-hidden': 'true' }, letter);
  }

  function ago(ts) {
    const s = Math.max(1, Math.floor((Date.now() - ts) / 1000));
    if (s < 60) return s + 's';
    if (s < 3600) return Math.floor(s / 60) + 'm';
    if (s < 86400) return Math.floor(s / 3600) + 'h';
    if (s < 86400 * 7) return Math.floor(s / 86400) + 'd';
    return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  }

  // Turn @handles and links into anchors without ever parsing HTML.
  function richText(text) {
    const out = [];
    const re = /(@[a-z0-9_]{3,20})|(https?:\/\/[^\s<]+[^\s<.,:;"')\]!?])/gi;
    let last = 0;
    let m;
    while ((m = re.exec(text))) {
      if (m.index > last) out.push(text.slice(last, m.index));
      if (m[1]) out.push(h('a', { href: '#/@' + m[1].slice(1).toLowerCase(), onclick: (e) => e.stopPropagation() }, m[1]));
      else out.push(h('a', { href: m[2], target: '_blank', rel: 'noopener noreferrer nofollow', onclick: (e) => e.stopPropagation() }, m[2]));
      last = m.index + m[0].length;
    }
    if (last < text.length) out.push(text.slice(last));
    return out;
  }

  let toastTimer;
  function toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
  }

  async function api(path, { method = 'GET', body } = {}) {
    const res = await fetch('/api' + path, {
      method,
      headers: body ? { 'content-type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
    });
    let data;
    try { data = await res.json(); } catch { data = { ok: false, error: 'network' }; }
    if (data.error === 'sign_in_required') {
      state.me = null;
      go('#/login');
    }
    return data;
  }

  const ERRORS = {
    invalid_handle: 'Usernames are 3 to 20 letters, numbers or underscores.',
    weak_password: 'Use a password of at least 8 characters.',
    handle_taken: 'That username is taken. Try another.',
    wrong_login: 'Wrong username or password.',
    empty_post: 'Write something first.',
    too_long: 'Posts can be up to 500 characters.',
    not_found: 'That no longer exists.',
    network: 'Could not reach Sanjal. Check your connection.',
  };
  const errorText = (code) => ERRORS[code] || 'Something went wrong. Please try again.';

  function go(hash) {
    if (location.hash === hash) route();
    else location.hash = hash;
  }

  // ---------- post rendering ----------

  function postEl(p, opts = {}) {
    const open = () => go('#/post/' + p.id);
    const likeBtn = h('button', { class: 'act' + (p.liked ? ' liked' : ''), type: 'button', 'aria-label': 'Like', 'aria-pressed': String(p.liked) }, icon('like'), h('span', {}, p.likes || ''));
    const repostBtn = h('button', { class: 'act' + (p.reposted ? ' reposted' : ''), type: 'button', 'aria-label': 'Repost', 'aria-pressed': String(p.reposted) }, icon('repost'), h('span', {}, p.reposts || ''));
    const replyBtn = h('button', { class: 'act', type: 'button', 'aria-label': 'Reply' }, icon('reply'), h('span', {}, p.replies || ''));

    likeBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!state.me) return go('#/login');
      p.liked = !p.liked;
      p.likes += p.liked ? 1 : -1;
      likeBtn.classList.toggle('liked', p.liked);
      likeBtn.setAttribute('aria-pressed', String(p.liked));
      likeBtn.lastChild.textContent = p.likes || '';
      const r = await api(`/posts/${p.id}/like`, { method: p.liked ? 'POST' : 'DELETE' });
      if (r.ok) { p.likes = r.count; likeBtn.lastChild.textContent = r.count || ''; }
    });
    repostBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!state.me) return go('#/login');
      p.reposted = !p.reposted;
      p.reposts += p.reposted ? 1 : -1;
      repostBtn.classList.toggle('reposted', p.reposted);
      repostBtn.setAttribute('aria-pressed', String(p.reposted));
      repostBtn.lastChild.textContent = p.reposts || '';
      const r = await api(`/posts/${p.id}/repost`, { method: p.reposted ? 'POST' : 'DELETE' });
      if (r.ok) { p.reposts = r.count; repostBtn.lastChild.textContent = r.count || ''; toast(p.reposted ? 'Reposted' : 'Repost removed'); }
    });
    replyBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openComposer(p);
    });

    const actions = h('div', { class: 'actions' }, replyBtn, repostBtn, likeBtn);
    if (state.me && state.me.handle === p.author.handle) {
      const del = h('button', { class: 'act del', type: 'button', 'aria-label': 'Delete post' }, icon('trash'));
      del.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (!window.confirm('Delete this post? Replies to it will be removed too.')) return;
        const r = await api(`/posts/${p.id}`, { method: 'DELETE' });
        if (r.ok) {
          toast('Post deleted');
          if (opts.focus) history.length > 1 ? history.back() : go('#/');
          else el.remove();
        } else toast(errorText(r.error));
      });
      actions.append(del);
    }

    const profileLink = (child) => h('a', { href: '#/@' + p.author.handle, onclick: (e) => e.stopPropagation() }, child);
    const el = h('article', { class: 'post' + (opts.focus ? ' focus' : ' clickable') + (opts.line ? ' has-line' : '') },
      h('div', { class: 'rail' }, profileLink(avatar(p.author))),
      h('div', { class: 'post-main' },
        p.repostedBy && h('div', { class: 'repost-note' }, icon('repost'), h('a', { href: '#/@' + p.repostedBy, onclick: (e) => e.stopPropagation() }, '@' + p.repostedBy), ' reposted'),
        h('div', { class: 'meta' },
          profileLink(h('span', { class: 'name' }, p.author.name)),
          h('span', { class: 'handle' }, '@' + p.author.handle),
          h('time', { class: 'time', datetime: new Date(p.createdAt).toISOString(), title: new Date(p.createdAt).toLocaleString() }, ago(p.createdAt)),
        ),
        p.parentHandle && !opts.inThread && h('div', { class: 'reply-note' }, 'Replying to ', h('a', { href: '#/post/' + p.parentId, onclick: (e) => e.stopPropagation() }, '@' + p.parentHandle)),
        h('div', { class: 'body' }, richText(p.body)),
        actions,
      ),
    );
    if (!opts.focus) el.addEventListener('click', (e) => { if (!getSelection().toString()) open(); });
    return el;
  }

  function list(posts, opts) {
    return posts.map((p) => postEl(p, opts));
  }

  // ---------- views ----------

  function topbar(title, { back, tabs, right } = {}) {
    const row = h('div', { class: 'topbar-row' },
      back ? h('button', { class: 'back', type: 'button', 'aria-label': 'Back', onclick: () => (history.length > 1 ? history.back() : go('#/')) }, icon('back'))
        : h('a', { class: 'mobile-logo', href: '#/', 'aria-label': 'Sanjal home' }, logoSvg()),
      h('h1', {}, title),
      right,
    );
    return h('header', { class: 'topbar' }, row, tabs);
  }

  function pager(loadMore) {
    const btn = h('button', { class: 'more', type: 'button' }, 'Show more');
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      btn.textContent = 'Loading...';
      await loadMore(btn);
    });
    return btn;
  }

  async function homeView(tab) {
    if (!state.me) tab = 'all';
    const tabs = state.me && h('nav', { class: 'tabs' },
      h('a', { href: '#/', class: tab === 'all' ? 'active' : '' }, 'For you'),
      h('a', { href: '#/following', class: tab === 'following' ? 'active' : '' }, 'Following'),
    );
    const right = state.me ? null : h('a', { class: 'primary accent', href: '#/login' }, 'Log in');
    const body = h('div', {}, h('div', { class: 'loading' }, 'Loading...'));
    render(topbar('Sanjal', { tabs, right }),
      state.me && h('div', { class: 'inline-compose', onclick: () => openComposer() }, avatar(state.me), h('span', { class: 'fake' }, "What's new?"), h('span', { class: 'secondary' }, 'Post')),
      body);

    const load = async (before) => api(`/feed?tab=${tab}${before ? '&before=' + before : ''}`);
    const data = await load();
    body.replaceChildren();
    if (!data.ok) return body.append(h('div', { class: 'empty' }, errorText(data.error)));
    if (!data.posts.length) {
      body.append(tab === 'following'
        ? h('div', { class: 'empty' }, h('h2', {}, 'Nothing here yet'), h('p', {}, 'Follow people to see their posts here.'), h('a', { class: 'primary accent', href: '#/search' }, 'Find people'))
        : h('div', { class: 'empty' }, h('h2', {}, 'Welcome to Sanjal'), h('p', {}, 'Be the first to start a conversation.')));
      return;
    }
    body.append(...list(data.posts));
    let next = data.next;
    if (next) {
      const more = pager(async (btn) => {
        const d = await load(next);
        btn.remove();
        if (!d.ok) return;
        body.append(...list(d.posts));
        next = d.next;
        if (next) body.append(more), (more.disabled = false), (more.textContent = 'Show more');
      });
      body.append(more);
    }
  }

  async function threadView(id) {
    const body = h('div', {}, h('div', { class: 'loading' }, 'Loading...'));
    render(topbar('Thread', { back: true }), body);
    const data = await api('/posts/' + id);
    body.replaceChildren();
    if (!data.ok) return body.append(h('div', { class: 'empty' }, errorText(data.error)));
    data.ancestors.forEach((a) => body.append(postEl(a, { line: true, inThread: true })));
    const focus = postEl(data.post, { focus: true, inThread: true });
    body.append(focus);
    body.append(h('div', { class: 'section-label' }, data.replies.length ? `Replies` : 'No replies yet'));
    body.append(...list(data.replies, { inThread: true }));
    if (data.ancestors.length) focus.scrollIntoView({ block: 'start' });
  }

  async function profileView(handle, tab) {
    const body = h('div', {}, h('div', { class: 'loading' }, 'Loading...'));
    render(topbar('@' + handle, { back: true }), body);
    const data = await api(`/users/${encodeURIComponent(handle)}?tab=${tab}`);
    body.replaceChildren();
    if (!data.ok) return body.append(h('div', { class: 'empty' }, h('h2', {}, 'No one here'), h('p', {}, `@${handle} doesn't exist.`)));
    const u = data.user;
    const stats = h('div', { class: 'stats' }, h('span', {}, h('b', {}, String(u.followers)), u.followers === 1 ? ' follower' : ' followers'), h('span', {}, h('b', {}, String(u.following)), ' following'));
    let buttons;
    if (u.isMe) {
      buttons = h('div', { class: 'profile-buttons' },
        h('button', { class: 'secondary', type: 'button', onclick: () => editProfile(u) }, 'Edit profile'),
        h('button', { class: 'secondary', type: 'button', onclick: logout }, 'Log out'));
    } else {
      const btn = followButton(u, (followers) => { stats.firstChild.replaceChildren(h('b', {}, String(followers)), followers === 1 ? ' follower' : ' followers'); });
      btn.classList.add('wide');
      buttons = h('div', { class: 'profile-buttons' }, btn);
    }
    body.append(
      h('section', { class: 'profile-head' },
        h('div', { class: 'profile-top' },
          h('div', {}, h('h2', {}, u.name), h('div', { class: 'handle' }, '@' + u.handle)),
          avatar(u, true)),
        u.bio && h('p', { class: 'bio' }, u.bio),
        stats,
        buttons),
      h('nav', { class: 'tabs' },
        h('a', { href: `#/@${u.handle}`, class: tab === 'posts' ? 'active' : '' }, 'Posts'),
        h('a', { href: `#/@${u.handle}/replies`, class: tab === 'replies' ? 'active' : '' }, 'Replies')),
    );
    if (!data.posts.length) body.append(h('div', { class: 'empty' }, tab === 'posts' ? 'No posts yet.' : 'No replies yet.'));
    body.append(...list(data.posts));
    let next = data.next;
    if (next) {
      const more = pager(async (btn) => {
        const d = await api(`/users/${u.handle}?tab=${tab}&before=${next}`);
        btn.remove();
        if (!d.ok) return;
        body.append(...list(d.posts));
        next = d.next;
        if (next) body.append(more), (more.disabled = false), (more.textContent = 'Show more');
      });
      body.append(more);
    }
  }

  function followButton(u, onChange) {
    const btn = h('button', { class: 'follow-btn' + (u.followed ? ' on' : ''), type: 'button' }, u.followed ? 'Following' : 'Follow');
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!state.me) return go('#/login');
      btn.disabled = true;
      const r = await api(`/users/${u.handle}/follow`, { method: u.followed ? 'DELETE' : 'POST' });
      btn.disabled = false;
      if (!r.ok) return toast(errorText(r.error));
      u.followed = r.followed;
      btn.classList.toggle('on', u.followed);
      btn.textContent = u.followed ? 'Following' : 'Follow';
      if (onChange) onChange(r.followers);
    });
    return btn;
  }

  function editProfile(u) {
    const name = h('input', { value: u.name, maxlength: '50' });
    const bio = h('textarea', { rows: '3', maxlength: '160' });
    bio.value = u.bio || '';
    const err = h('p', { class: 'error' });
    const form = h('form', { class: 'auth' },
      h('h1', {}, 'Edit profile'),
      h('label', { class: 'field' }, h('span', {}, 'Name'), name),
      h('label', { class: 'field' }, h('span', {}, 'Bio'), bio),
      err,
      h('button', { class: 'primary', type: 'submit' }, 'Save'));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const r = await api('/me', { method: 'PUT', body: { name: name.value, bio: bio.value } });
      if (!r.ok) return (err.textContent = errorText(r.error));
      state.me = r.me;
      toast('Profile saved');
      go('#/@' + state.me.handle);
    });
    render(topbar('Edit profile', { back: true }), form);
    name.focus();
  }

  async function searchView() {
    const input = h('input', { type: 'search', placeholder: 'Search people', 'aria-label': 'Search people', autocomplete: 'off' });
    const results = h('div', {});
    render(topbar('Search'), h('div', { class: 'search-box' }, input), results);
    let timer;
    let seq = 0;
    const run = async () => {
      const mine = ++seq;
      const r = await api('/search?q=' + encodeURIComponent(input.value));
      if (mine !== seq || !r.ok) return;
      results.replaceChildren();
      if (!r.users.length) return results.append(h('div', { class: 'empty' }, 'No people found.'));
      if (!input.value) results.append(h('div', { class: 'section-label' }, 'People on Sanjal'));
      for (const u of r.users) {
        results.append(h('a', { class: 'user-row', href: '#/@' + u.handle },
          avatar(u),
          h('div', { class: 'who' },
            h('div', { class: 'name' }, u.name),
            h('div', { class: 'handle' }, '@' + u.handle),
            u.bio && h('div', { class: 'bio' }, u.bio)),
          state.me && followButton(u)));
      }
    };
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 200); });
    run();
    input.focus();
  }

  function authView(mode) {
    const signup = mode === 'signup';
    const handle = h('input', { name: 'handle', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', required: true, maxlength: '20' });
    const name = signup && h('input', { name: 'name', autocomplete: 'name', maxlength: '50' });
    const password = h('input', { name: 'password', type: 'password', autocomplete: signup ? 'new-password' : 'current-password', required: true, minlength: signup ? '8' : null });
    const err = h('p', { class: 'error', role: 'alert' });
    const submit = h('button', { class: 'primary accent', type: 'submit' }, signup ? 'Create account' : 'Log in');
    const form = h('form', { class: 'auth' },
      h('div', { class: 'logo' }, logoSvg(), h('span', {}, 'Sanjal')),
      h('h1', {}, signup ? 'Join the conversation' : 'Welcome back'),
      h('p', { class: 'lead' }, signup ? 'Short posts and real talk, from Nepal and Nepalis everywhere.' : 'Log in to post, reply and follow people.'),
      h('label', { class: 'field' }, h('span', {}, 'Username'), handle),
      signup && h('label', { class: 'field' }, h('span', {}, 'Display name'), name),
      h('label', { class: 'field' }, h('span', {}, 'Password'), password),
      err,
      submit,
      h('p', { class: 'switch' }, signup ? 'Already have an account? ' : 'New to Sanjal? ',
        h('a', { href: signup ? '#/login' : '#/signup' }, signup ? 'Log in' : 'Create an account')));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      submit.disabled = true;
      err.textContent = '';
      const r = await api(signup ? '/signup' : '/login', { method: 'POST', body: { handle: handle.value, name: name ? name.value : undefined, password: password.value } });
      submit.disabled = false;
      if (!r.ok) return (err.textContent = errorText(r.error));
      state.me = r.me;
      toast(signup ? 'Welcome to Sanjal!' : 'Logged in');
      go(signup ? '#/search' : '#/');
    });
    render(form);
    handle.focus();
  }

  async function logout() {
    await api('/logout', { method: 'POST' });
    state.me = null;
    toast('Logged out');
    go('#/');
  }

  // ---------- composer ----------

  const dialog = document.getElementById('composer');
  const text = document.getElementById('compose-text');
  const count = document.getElementById('compose-count');
  const send = document.getElementById('compose-send');
  let replyTo = null;

  function openComposer(parent) {
    if (!state.me) return go('#/login');
    replyTo = parent || null;
    document.getElementById('composer-title').textContent = parent ? 'Reply' : 'New post';
    document.getElementById('compose-avatar').replaceWith(Object.assign(avatar(state.me), { id: 'compose-avatar' }));
    document.getElementById('compose-handle').textContent = state.me.name;
    const ctx = document.getElementById('compose-context');
    ctx.replaceChildren(parent ? postEl(parent, { focus: true, line: true, inThread: true }) : '');
    text.placeholder = parent ? `Reply to @${parent.author.handle}...` : 'Start a conversation...';
    text.value = '';
    updateCount();
    dialog.showModal();
    text.focus();
  }

  function updateCount() {
    const left = MAX - text.value.trim().length;
    count.textContent = String(left);
    count.classList.toggle('over', left < 0);
    send.disabled = left < 0 || left === MAX;
  }

  text.addEventListener('input', updateCount);
  text.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !send.disabled) document.getElementById('compose-form').requestSubmit();
  });
  document.querySelector('[data-action="close-compose"]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  document.getElementById('compose-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    send.disabled = true;
    const r = await api('/posts', { method: 'POST', body: { body: text.value, parentId: replyTo ? replyTo.id : null } });
    if (!r.ok) { toast(errorText(r.error)); updateCount(); return; }
    dialog.close();
    toast(replyTo ? 'Reply posted' : 'Posted');
    go(replyTo ? '#/post/' + replyTo.id : '#/post/' + r.post.id);
  });
  document.querySelector('[data-action="compose"]').addEventListener('click', () => openComposer());

  // ---------- router ----------

  function render(...nodes) {
    view.replaceChildren(...nodes.filter(Boolean));
  }

  function setNav(name) {
    document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === name));
  }

  async function route() {
    if (!state.loaded) {
      const r = await api('/me');
      state.me = r.ok ? r.me : null;
      state.loaded = true;
    }
    const path = location.hash.replace(/^#/, '') || '/';
    let m;
    window.scrollTo(0, 0);
    if (dialog.open) dialog.close();
    if (path === '/' || path === '/following') { setNav('home'); return homeView(path === '/following' ? 'following' : 'all'); }
    if (path === '/search') { setNav('search'); return searchView(); }
    if (path === '/login' || path === '/signup') { setNav(''); return state.me ? go('#/') : authView(path.slice(1)); }
    if (path === '/me') { return state.me ? go('#/@' + state.me.handle) : go('#/login'); }
    if ((m = path.match(/^\/post\/(\d+)$/))) { setNav(''); return threadView(m[1]); }
    if ((m = path.match(/^\/@([a-z0-9_]{1,20})(\/replies)?$/i))) {
      setNav(state.me && m[1].toLowerCase() === state.me.handle ? 'profile' : '');
      return profileView(m[1].toLowerCase(), m[2] ? 'replies' : 'posts');
    }
    render(topbar('Not found', { back: true }), h('div', { class: 'empty' }, 'That page does not exist.'));
  }

  window.addEventListener('hashchange', route);
  route();
})();
