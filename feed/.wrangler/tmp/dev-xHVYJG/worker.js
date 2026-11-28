var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// dist/worker.js
var ASSETS = { "/app.js": { "type": "text/javascript; charset=utf-8", "body": "// Sanjal feed: the single-page client. Plain JavaScript, no build step.\n// All user text is inserted with textContent (never innerHTML) to keep it safe.\n(() => {\n  'use strict';\n\n  const view = document.getElementById('view');\n  const state = { me: null, loaded: false };\n  const MAX = 500;\n\n  // ---------- helpers ----------\n\n  function h(tag, attrs = {}, ...children) {\n    const el = document.createElement(tag);\n    for (const [k, v] of Object.entries(attrs)) {\n      if (v == null || v === false) continue;\n      if (k === 'class') el.className = v;\n      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);\n      else el.setAttribute(k, v === true ? '' : v);\n    }\n    for (const c of children.flat()) {\n      if (c == null || c === false) continue;\n      el.append(c instanceof Node ? c : document.createTextNode(String(c)));\n    }\n    return el;\n  }\n\n  const ICONS = {\n    back: 'M15 18l-6-6 6-6',\n    reply: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z',\n    like: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',\n    repost: 'M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4',\n    trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',\n    logout: 'M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3',\n  };\n  function icon(name) {\n    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');\n    svg.setAttribute('viewBox', '0 0 24 24');\n    svg.setAttribute('aria-hidden', 'true');\n    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');\n    path.setAttribute('d', ICONS[name]);\n    svg.append(path);\n    return svg;\n  }\n\n  const logoSvg = () => {\n    const wrap = h('span');\n    wrap.innerHTML = '<svg viewBox=\"0 0 32 32\" aria-hidden=\"true\"><circle cx=\"8\" cy=\"9\" r=\"3.2\"/><circle cx=\"24\" cy=\"9\" r=\"3.2\"/><circle cx=\"16\" cy=\"23\" r=\"3.2\"/><path d=\"M8 9 16 23 24 9M8 9h16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\"/></svg>';\n    return wrap.firstChild;\n  };\n\n  // A stable colour per handle, picked from a warm palette.\n  function avatar(user, big) {\n    let n = 0;\n    for (const ch of user.handle) n = (n * 31 + ch.charCodeAt(0)) >>> 0;\n    const letter = [...(user.name || user.handle).trim()][0] || '?';\n    return h('div', { class: `avatar c${n % 8}` + (big ? ' big' : ''), 'aria-hidden': 'true' }, letter);\n  }\n\n  function ago(ts) {\n    const s = Math.max(1, Math.floor((Date.now() - ts) / 1000));\n    if (s < 60) return s + 's';\n    if (s < 3600) return Math.floor(s / 60) + 'm';\n    if (s < 86400) return Math.floor(s / 3600) + 'h';\n    if (s < 86400 * 7) return Math.floor(s / 86400) + 'd';\n    return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });\n  }\n\n  // Turn @handles and links into anchors without ever parsing HTML.\n  function richText(text) {\n    const out = [];\n    const re = /(@[a-z0-9_]{3,20})|(https?:\\/\\/[^\\s<]+[^\\s<.,:;\"')\\]!?])/gi;\n    let last = 0;\n    let m;\n    while ((m = re.exec(text))) {\n      if (m.index > last) out.push(text.slice(last, m.index));\n      if (m[1]) out.push(h('a', { href: '#/@' + m[1].slice(1).toLowerCase(), onclick: (e) => e.stopPropagation() }, m[1]));\n      else out.push(h('a', { href: m[2], target: '_blank', rel: 'noopener noreferrer nofollow', onclick: (e) => e.stopPropagation() }, m[2]));\n      last = m.index + m[0].length;\n    }\n    if (last < text.length) out.push(text.slice(last));\n    return out;\n  }\n\n  let toastTimer;\n  function toast(msg) {\n    const t = document.getElementById('toast');\n    t.textContent = msg;\n    t.classList.add('show');\n    clearTimeout(toastTimer);\n    toastTimer = setTimeout(() => t.classList.remove('show'), 2200);\n  }\n\n  async function api(path, { method = 'GET', body } = {}) {\n    const res = await fetch('/api' + path, {\n      method,\n      headers: body ? { 'content-type': 'application/json' } : {},\n      body: body ? JSON.stringify(body) : undefined,\n      credentials: 'same-origin',\n    });\n    let data;\n    try { data = await res.json(); } catch { data = { ok: false, error: 'network' }; }\n    if (data.error === 'sign_in_required') {\n      state.me = null;\n      go('#/login');\n    }\n    return data;\n  }\n\n  const ERRORS = {\n    invalid_handle: 'Usernames are 3 to 20 letters, numbers or underscores.',\n    weak_password: 'Use a password of at least 8 characters.',\n    handle_taken: 'That username is taken. Try another.',\n    wrong_login: 'Wrong username or password.',\n    empty_post: 'Write something first.',\n    too_long: 'Posts can be up to 500 characters.',\n    not_found: 'That no longer exists.',\n    network: 'Could not reach Sanjal. Check your connection.',\n  };\n  const errorText = (code) => ERRORS[code] || 'Something went wrong. Please try again.';\n\n  function go(hash) {\n    if (location.hash === hash) route();\n    else location.hash = hash;\n  }\n\n  // ---------- post rendering ----------\n\n  function postEl(p, opts = {}) {\n    const open = () => go('#/post/' + p.id);\n    const likeBtn = h('button', { class: 'act' + (p.liked ? ' liked' : ''), type: 'button', 'aria-label': 'Like', 'aria-pressed': String(p.liked) }, icon('like'), h('span', {}, p.likes || ''));\n    const repostBtn = h('button', { class: 'act' + (p.reposted ? ' reposted' : ''), type: 'button', 'aria-label': 'Repost', 'aria-pressed': String(p.reposted) }, icon('repost'), h('span', {}, p.reposts || ''));\n    const replyBtn = h('button', { class: 'act', type: 'button', 'aria-label': 'Reply' }, icon('reply'), h('span', {}, p.replies || ''));\n\n    likeBtn.addEventListener('click', async (e) => {\n      e.stopPropagation();\n      if (!state.me) return go('#/login');\n      p.liked = !p.liked;\n      p.likes += p.liked ? 1 : -1;\n      likeBtn.classList.toggle('liked', p.liked);\n      likeBtn.setAttribute('aria-pressed', String(p.liked));\n      likeBtn.lastChild.textContent = p.likes || '';\n      const r = await api(`/posts/${p.id}/like`, { method: p.liked ? 'POST' : 'DELETE' });\n      if (r.ok) { p.likes = r.count; likeBtn.lastChild.textContent = r.count || ''; }\n    });\n    repostBtn.addEventListener('click', async (e) => {\n      e.stopPropagation();\n      if (!state.me) return go('#/login');\n      p.reposted = !p.reposted;\n      p.reposts += p.reposted ? 1 : -1;\n      repostBtn.classList.toggle('reposted', p.reposted);\n      repostBtn.setAttribute('aria-pressed', String(p.reposted));\n      repostBtn.lastChild.textContent = p.reposts || '';\n      const r = await api(`/posts/${p.id}/repost`, { method: p.reposted ? 'POST' : 'DELETE' });\n      if (r.ok) { p.reposts = r.count; repostBtn.lastChild.textContent = r.count || ''; toast(p.reposted ? 'Reposted' : 'Repost removed'); }\n    });\n    replyBtn.addEventListener('click', (e) => {\n      e.stopPropagation();\n      openComposer(p);\n    });\n\n    const actions = h('div', { class: 'actions' }, replyBtn, repostBtn, likeBtn);\n    if (state.me && state.me.handle === p.author.handle) {\n      const del = h('button', { class: 'act del', type: 'button', 'aria-label': 'Delete post' }, icon('trash'));\n      del.addEventListener('click', async (e) => {\n        e.stopPropagation();\n        if (!window.confirm('Delete this post? Replies to it will be removed too.')) return;\n        const r = await api(`/posts/${p.id}`, { method: 'DELETE' });\n        if (r.ok) {\n          toast('Post deleted');\n          if (opts.focus) history.length > 1 ? history.back() : go('#/');\n          else el.remove();\n        } else toast(errorText(r.error));\n      });\n      actions.append(del);\n    }\n\n    const profileLink = (child) => h('a', { href: '#/@' + p.author.handle, onclick: (e) => e.stopPropagation() }, child);\n    const el = h('article', { class: 'post' + (opts.focus ? ' focus' : ' clickable') + (opts.line ? ' has-line' : '') },\n      h('div', { class: 'rail' }, profileLink(avatar(p.author))),\n      h('div', { class: 'post-main' },\n        p.repostedBy && h('div', { class: 'repost-note' }, icon('repost'), h('a', { href: '#/@' + p.repostedBy, onclick: (e) => e.stopPropagation() }, '@' + p.repostedBy), ' reposted'),\n        h('div', { class: 'meta' },\n          profileLink(h('span', { class: 'name' }, p.author.name)),\n          h('span', { class: 'handle' }, '@' + p.author.handle),\n          h('time', { class: 'time', datetime: new Date(p.createdAt).toISOString(), title: new Date(p.createdAt).toLocaleString() }, ago(p.createdAt)),\n        ),\n        p.parentHandle && !opts.inThread && h('div', { class: 'reply-note' }, 'Replying to ', h('a', { href: '#/post/' + p.parentId, onclick: (e) => e.stopPropagation() }, '@' + p.parentHandle)),\n        h('div', { class: 'body' }, richText(p.body)),\n        actions,\n      ),\n    );\n    if (!opts.focus) el.addEventListener('click', (e) => { if (!getSelection().toString()) open(); });\n    return el;\n  }\n\n  function list(posts, opts) {\n    return posts.map((p) => postEl(p, opts));\n  }\n\n  // ---------- views ----------\n\n  function topbar(title, { back, tabs, right } = {}) {\n    const row = h('div', { class: 'topbar-row' },\n      back ? h('button', { class: 'back', type: 'button', 'aria-label': 'Back', onclick: () => (history.length > 1 ? history.back() : go('#/')) }, icon('back'))\n        : h('a', { class: 'mobile-logo', href: '#/', 'aria-label': 'Sanjal home' }, logoSvg()),\n      h('h1', {}, title),\n      right,\n    );\n    return h('header', { class: 'topbar' }, row, tabs);\n  }\n\n  function pager(loadMore) {\n    const btn = h('button', { class: 'more', type: 'button' }, 'Show more');\n    btn.addEventListener('click', async () => {\n      btn.disabled = true;\n      btn.textContent = 'Loading...';\n      await loadMore(btn);\n    });\n    return btn;\n  }\n\n  async function homeView(tab) {\n    if (!state.me) tab = 'all';\n    const tabs = state.me && h('nav', { class: 'tabs' },\n      h('a', { href: '#/', class: tab === 'all' ? 'active' : '' }, 'For you'),\n      h('a', { href: '#/following', class: tab === 'following' ? 'active' : '' }, 'Following'),\n    );\n    const right = state.me ? null : h('a', { class: 'primary accent', href: '#/login' }, 'Log in');\n    const body = h('div', {}, h('div', { class: 'loading' }, 'Loading...'));\n    render(topbar('Sanjal', { tabs, right }),\n      state.me && h('div', { class: 'inline-compose', onclick: () => openComposer() }, avatar(state.me), h('span', { class: 'fake' }, \"What's new?\"), h('span', { class: 'secondary' }, 'Post')),\n      body);\n\n    const load = async (before) => api(`/feed?tab=${tab}${before ? '&before=' + before : ''}`);\n    const data = await load();\n    body.replaceChildren();\n    if (!data.ok) return body.append(h('div', { class: 'empty' }, errorText(data.error)));\n    if (!data.posts.length) {\n      body.append(tab === 'following'\n        ? h('div', { class: 'empty' }, h('h2', {}, 'Nothing here yet'), h('p', {}, 'Follow people to see their posts here.'), h('a', { class: 'primary accent', href: '#/search' }, 'Find people'))\n        : h('div', { class: 'empty' }, h('h2', {}, 'Welcome to Sanjal'), h('p', {}, 'Be the first to start a conversation.')));\n      return;\n    }\n    body.append(...list(data.posts));\n    let next = data.next;\n    if (next) {\n      const more = pager(async (btn) => {\n        const d = await load(next);\n        btn.remove();\n        if (!d.ok) return;\n        body.append(...list(d.posts));\n        next = d.next;\n        if (next) body.append(more), (more.disabled = false), (more.textContent = 'Show more');\n      });\n      body.append(more);\n    }\n  }\n\n  async function threadView(id) {\n    const body = h('div', {}, h('div', { class: 'loading' }, 'Loading...'));\n    render(topbar('Thread', { back: true }), body);\n    const data = await api('/posts/' + id);\n    body.replaceChildren();\n    if (!data.ok) return body.append(h('div', { class: 'empty' }, errorText(data.error)));\n    data.ancestors.forEach((a) => body.append(postEl(a, { line: true, inThread: true })));\n    const focus = postEl(data.post, { focus: true, inThread: true });\n    body.append(focus);\n    body.append(h('div', { class: 'section-label' }, data.replies.length ? `Replies` : 'No replies yet'));\n    body.append(...list(data.replies, { inThread: true }));\n    if (data.ancestors.length) focus.scrollIntoView({ block: 'start' });\n  }\n\n  async function profileView(handle, tab) {\n    const body = h('div', {}, h('div', { class: 'loading' }, 'Loading...'));\n    render(topbar('@' + handle, { back: true }), body);\n    const data = await api(`/users/${encodeURIComponent(handle)}?tab=${tab}`);\n    body.replaceChildren();\n    if (!data.ok) return body.append(h('div', { class: 'empty' }, h('h2', {}, 'No one here'), h('p', {}, `@${handle} doesn't exist.`)));\n    const u = data.user;\n    const stats = h('div', { class: 'stats' }, h('span', {}, h('b', {}, String(u.followers)), ' followers'), h('span', {}, h('b', {}, String(u.following)), ' following'));\n    let buttons;\n    if (u.isMe) {\n      buttons = h('div', { class: 'profile-buttons' },\n        h('button', { class: 'secondary', type: 'button', onclick: () => editProfile(u) }, 'Edit profile'),\n        h('button', { class: 'secondary', type: 'button', onclick: logout }, 'Log out'));\n    } else {\n      const btn = followButton(u, (followers) => { stats.firstChild.firstChild.textContent = String(followers); });\n      btn.classList.add('wide');\n      buttons = h('div', { class: 'profile-buttons' }, btn);\n    }\n    body.append(\n      h('section', { class: 'profile-head' },\n        h('div', { class: 'profile-top' },\n          h('div', {}, h('h2', {}, u.name), h('div', { class: 'handle' }, '@' + u.handle)),\n          avatar(u, true)),\n        u.bio && h('p', { class: 'bio' }, u.bio),\n        stats,\n        buttons),\n      h('nav', { class: 'tabs' },\n        h('a', { href: `#/@${u.handle}`, class: tab === 'posts' ? 'active' : '' }, 'Posts'),\n        h('a', { href: `#/@${u.handle}/replies`, class: tab === 'replies' ? 'active' : '' }, 'Replies')),\n    );\n    if (!data.posts.length) body.append(h('div', { class: 'empty' }, tab === 'posts' ? 'No posts yet.' : 'No replies yet.'));\n    body.append(...list(data.posts));\n    let next = data.next;\n    if (next) {\n      const more = pager(async (btn) => {\n        const d = await api(`/users/${u.handle}?tab=${tab}&before=${next}`);\n        btn.remove();\n        if (!d.ok) return;\n        body.append(...list(d.posts));\n        next = d.next;\n        if (next) body.append(more), (more.disabled = false), (more.textContent = 'Show more');\n      });\n      body.append(more);\n    }\n  }\n\n  function followButton(u, onChange) {\n    const btn = h('button', { class: 'follow-btn' + (u.followed ? ' on' : ''), type: 'button' }, u.followed ? 'Following' : 'Follow');\n    btn.addEventListener('click', async (e) => {\n      e.stopPropagation();\n      if (!state.me) return go('#/login');\n      btn.disabled = true;\n      const r = await api(`/users/${u.handle}/follow`, { method: u.followed ? 'DELETE' : 'POST' });\n      btn.disabled = false;\n      if (!r.ok) return toast(errorText(r.error));\n      u.followed = r.followed;\n      btn.classList.toggle('on', u.followed);\n      btn.textContent = u.followed ? 'Following' : 'Follow';\n      if (onChange) onChange(r.followers);\n    });\n    return btn;\n  }\n\n  function editProfile(u) {\n    const name = h('input', { value: u.name, maxlength: '50' });\n    const bio = h('textarea', { rows: '3', maxlength: '160' });\n    bio.value = u.bio || '';\n    const err = h('p', { class: 'error' });\n    const form = h('form', { class: 'auth' },\n      h('h1', {}, 'Edit profile'),\n      h('label', { class: 'field' }, h('span', {}, 'Name'), name),\n      h('label', { class: 'field' }, h('span', {}, 'Bio'), bio),\n      err,\n      h('button', { class: 'primary', type: 'submit' }, 'Save'));\n    form.addEventListener('submit', async (e) => {\n      e.preventDefault();\n      const r = await api('/me', { method: 'PUT', body: { name: name.value, bio: bio.value } });\n      if (!r.ok) return (err.textContent = errorText(r.error));\n      state.me = r.me;\n      toast('Profile saved');\n      go('#/@' + state.me.handle);\n    });\n    render(topbar('Edit profile', { back: true }), form);\n    name.focus();\n  }\n\n  async function searchView() {\n    const input = h('input', { type: 'search', placeholder: 'Search people', 'aria-label': 'Search people', autocomplete: 'off' });\n    const results = h('div', {});\n    render(topbar('Search'), h('div', { class: 'search-box' }, input), results);\n    let timer;\n    let seq = 0;\n    const run = async () => {\n      const mine = ++seq;\n      const r = await api('/search?q=' + encodeURIComponent(input.value));\n      if (mine !== seq || !r.ok) return;\n      results.replaceChildren();\n      if (!r.users.length) return results.append(h('div', { class: 'empty' }, 'No people found.'));\n      if (!input.value) results.append(h('div', { class: 'section-label' }, 'People on Sanjal'));\n      for (const u of r.users) {\n        results.append(h('a', { class: 'user-row', href: '#/@' + u.handle },\n          avatar(u),\n          h('div', { class: 'who' },\n            h('div', { class: 'name' }, u.name),\n            h('div', { class: 'handle' }, '@' + u.handle),\n            u.bio && h('div', { class: 'bio' }, u.bio)),\n          state.me && followButton(u)));\n      }\n    };\n    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 200); });\n    run();\n    input.focus();\n  }\n\n  function authView(mode) {\n    const signup = mode === 'signup';\n    const handle = h('input', { name: 'handle', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', required: true, maxlength: '20' });\n    const name = signup && h('input', { name: 'name', autocomplete: 'name', maxlength: '50' });\n    const password = h('input', { name: 'password', type: 'password', autocomplete: signup ? 'new-password' : 'current-password', required: true, minlength: signup ? '8' : null });\n    const err = h('p', { class: 'error', role: 'alert' });\n    const submit = h('button', { class: 'primary accent', type: 'submit' }, signup ? 'Create account' : 'Log in');\n    const form = h('form', { class: 'auth' },\n      h('div', { class: 'logo' }, logoSvg(), h('span', {}, 'Sanjal')),\n      h('h1', {}, signup ? 'Join the conversation' : 'Welcome back'),\n      h('p', { class: 'lead' }, signup ? 'Short posts and real talk, from Nepal and Nepalis everywhere.' : 'Log in to post, reply and follow people.'),\n      h('label', { class: 'field' }, h('span', {}, 'Username'), handle),\n      signup && h('label', { class: 'field' }, h('span', {}, 'Display name'), name),\n      h('label', { class: 'field' }, h('span', {}, 'Password'), password),\n      err,\n      submit,\n      h('p', { class: 'switch' }, signup ? 'Already have an account? ' : 'New to Sanjal? ',\n        h('a', { href: signup ? '#/login' : '#/signup' }, signup ? 'Log in' : 'Create an account')));\n    form.addEventListener('submit', async (e) => {\n      e.preventDefault();\n      submit.disabled = true;\n      err.textContent = '';\n      const r = await api(signup ? '/signup' : '/login', { method: 'POST', body: { handle: handle.value, name: name ? name.value : undefined, password: password.value } });\n      submit.disabled = false;\n      if (!r.ok) return (err.textContent = errorText(r.error));\n      state.me = r.me;\n      toast(signup ? 'Welcome to Sanjal!' : 'Logged in');\n      go(signup ? '#/search' : '#/');\n    });\n    render(form);\n    handle.focus();\n  }\n\n  async function logout() {\n    await api('/logout', { method: 'POST' });\n    state.me = null;\n    toast('Logged out');\n    go('#/');\n  }\n\n  // ---------- composer ----------\n\n  const dialog = document.getElementById('composer');\n  const text = document.getElementById('compose-text');\n  const count = document.getElementById('compose-count');\n  const send = document.getElementById('compose-send');\n  let replyTo = null;\n\n  function openComposer(parent) {\n    if (!state.me) return go('#/login');\n    replyTo = parent || null;\n    document.getElementById('composer-title').textContent = parent ? 'Reply' : 'New post';\n    document.getElementById('compose-avatar').replaceWith(Object.assign(avatar(state.me), { id: 'compose-avatar' }));\n    document.getElementById('compose-handle').textContent = state.me.name;\n    const ctx = document.getElementById('compose-context');\n    ctx.replaceChildren(parent ? postEl(parent, { focus: true, line: true, inThread: true }) : '');\n    text.placeholder = parent ? `Reply to @${parent.author.handle}...` : 'Start a conversation...';\n    text.value = '';\n    updateCount();\n    dialog.showModal();\n    text.focus();\n  }\n\n  function updateCount() {\n    const left = MAX - text.value.trim().length;\n    count.textContent = String(left);\n    count.classList.toggle('over', left < 0);\n    send.disabled = left < 0 || left === MAX;\n  }\n\n  text.addEventListener('input', updateCount);\n  text.addEventListener('keydown', (e) => {\n    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !send.disabled) document.getElementById('compose-form').requestSubmit();\n  });\n  document.querySelector('[data-action=\"close-compose\"]').addEventListener('click', () => dialog.close());\n  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });\n  document.getElementById('compose-form').addEventListener('submit', async (e) => {\n    e.preventDefault();\n    send.disabled = true;\n    const r = await api('/posts', { method: 'POST', body: { body: text.value, parentId: replyTo ? replyTo.id : null } });\n    if (!r.ok) { toast(errorText(r.error)); updateCount(); return; }\n    dialog.close();\n    toast(replyTo ? 'Reply posted' : 'Posted');\n    go(replyTo ? '#/post/' + replyTo.id : '#/post/' + r.post.id);\n  });\n  document.querySelector('[data-action=\"compose\"]').addEventListener('click', () => openComposer());\n\n  // ---------- router ----------\n\n  function render(...nodes) {\n    view.replaceChildren(...nodes.filter(Boolean));\n  }\n\n  function setNav(name) {\n    document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === name));\n  }\n\n  async function route() {\n    if (!state.loaded) {\n      const r = await api('/me');\n      state.me = r.ok ? r.me : null;\n      state.loaded = true;\n    }\n    const path = location.hash.replace(/^#/, '') || '/';\n    let m;\n    window.scrollTo(0, 0);\n    if (dialog.open) dialog.close();\n    if (path === '/' || path === '/following') { setNav('home'); return homeView(path === '/following' ? 'following' : 'all'); }\n    if (path === '/search') { setNav('search'); return searchView(); }\n    if (path === '/login' || path === '/signup') { setNav(''); return state.me ? go('#/') : authView(path.slice(1)); }\n    if (path === '/me') { return state.me ? go('#/@' + state.me.handle) : go('#/login'); }\n    if ((m = path.match(/^\\/post\\/(\\d+)$/))) { setNav(''); return threadView(m[1]); }\n    if ((m = path.match(/^\\/@([a-z0-9_]{1,20})(\\/replies)?$/i))) {\n      setNav(state.me && m[1].toLowerCase() === state.me.handle ? 'profile' : '');\n      return profileView(m[1].toLowerCase(), m[2] ? 'replies' : 'posts');\n    }\n    render(topbar('Not found', { back: true }), h('div', { class: 'empty' }, 'That page does not exist.'));\n  }\n\n  window.addEventListener('hashchange', route);\n  route();\n})();\n" }, "/index.html": { "type": "text/html; charset=utf-8", "body": '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n<title>Sanjal</title>\n<meta name="description" content="Sanjal: short posts and conversations for Nepal and Nepalis everywhere.">\n<meta name="theme-color" content="#fbfaf7">\n<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link href="https://fonts.googleapis.com/css2?family=Mukta:wght@400;500;600;700&display=swap" rel="stylesheet">\n<link rel="stylesheet" href="/style.css">\n</head>\n<body>\n<div class="shell">\n  <nav class="side" aria-label="Main">\n    <a class="logo" href="#/" aria-label="Sanjal home">\n      <svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="8" cy="9" r="3.2"/><circle cx="24" cy="9" r="3.2"/><circle cx="16" cy="23" r="3.2"/><path d="M8 9 16 23 24 9M8 9h16" fill="none" stroke="currentColor" stroke-width="2"/></svg>\n      <span>Sanjal</span>\n    </a>\n    <a class="nav" data-nav="home" href="#/"><svg viewBox="0 0 24 24"><path d="M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg><span>Home</span></a>\n    <a class="nav" data-nav="search" href="#/search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg><span>Search</span></a>\n    <button class="nav compose-btn" type="button" data-action="compose"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg><span>New post</span></button>\n    <a class="nav" data-nav="profile" href="#/me"><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/></svg><span>Profile</span></a>\n  </nav>\n  <main id="view" tabindex="-1"></main>\n</div>\n\n<dialog id="composer" aria-labelledby="composer-title">\n  <form method="dialog" id="compose-form">\n    <div class="dialog-head">\n      <button type="button" class="link" data-action="close-compose">Cancel</button>\n      <h2 id="composer-title">New post</h2>\n      <span></span>\n    </div>\n    <div id="compose-context"></div>\n    <div class="compose-row">\n      <div class="avatar" id="compose-avatar"></div>\n      <div class="compose-main">\n        <div class="handle-line" id="compose-handle"></div>\n        <textarea id="compose-text" rows="4" maxlength="520" placeholder="Start a conversation..." aria-label="Post text"></textarea>\n      </div>\n    </div>\n    <div class="dialog-foot">\n      <span id="compose-count" class="muted">500</span>\n      <button type="submit" class="primary" id="compose-send" disabled>Post</button>\n    </div>\n  </form>\n</dialog>\n\n<div id="toast" role="status" aria-live="polite"></div>\n<script src="/app.js"><\/script>\n</body>\n</html>\n' }, "/style.css": { "type": "text/css; charset=utf-8", "body": ':root {\n  --bg: #fbfaf7;\n  --panel: #ffffff;\n  --text: #16181d;\n  --muted: #6a707b;\n  --line: #e6e2da;\n  --accent: #c8102e;\n  --accent-soft: #fbe9ec;\n  --blue: #1d3f8f;\n  --like: #e0245e;\n  --repost: #0f8a5f;\n  --radius: 14px;\n  color-scheme: light;\n}\n@media (prefers-color-scheme: dark) {\n  :root {\n    --bg: #0d0f12;\n    --panel: #15181c;\n    --text: #f1efe9;\n    --muted: #9aa1ab;\n    --line: #262a30;\n    --accent: #ff4d5e;\n    --accent-soft: #2a1519;\n    --blue: #8fb0ff;\n    --like: #ff5c8a;\n    --repost: #3ccf95;\n    color-scheme: dark;\n  }\n}\n* { box-sizing: border-box; }\nhtml, body { margin: 0; }\nbody {\n  background: var(--bg);\n  color: var(--text);\n  font: 16px/1.45 "Mukta", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;\n  -webkit-font-smoothing: antialiased;\n}\na { color: inherit; text-decoration: none; }\nbutton { font: inherit; color: inherit; background: none; border: 0; cursor: pointer; padding: 0; }\nsvg { width: 24px; height: 24px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }\n:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 6px; }\n.muted { color: var(--muted); }\n\n/* ---------- layout ---------- */\n.shell { display: flex; justify-content: center; min-height: 100vh; }\nmain { width: 100%; max-width: 620px; border-inline: 1px solid var(--line); background: var(--panel); min-height: 100vh; padding-bottom: 80px; }\nmain:focus { outline: none; }\n\n.side {\n  position: sticky; top: 0; height: 100vh; width: 220px; padding: 20px 12px;\n  display: flex; flex-direction: column; gap: 4px;\n}\n.logo { display: flex; align-items: center; gap: 10px; padding: 8px 12px 20px; color: var(--accent); font-weight: 700; font-size: 1.35rem; }\n.logo svg { width: 30px; height: 30px; fill: currentColor; stroke: currentColor; }\n.logo svg path { stroke-width: 2; }\n.nav { display: flex; align-items: center; gap: 14px; padding: 11px 14px; border-radius: 12px; font-size: 1.05rem; color: var(--muted); }\n.nav:hover { background: var(--accent-soft); color: var(--text); }\n.nav.active { color: var(--text); font-weight: 600; }\n.nav.active svg { stroke-width: 2.4; }\n.compose-btn { color: var(--accent); }\n\n@media (max-width: 760px) {\n  .shell { display: block; }\n  main { border: 0; }\n  .side {\n    position: fixed; z-index: 10; bottom: 0; top: auto; left: 0; right: 0; height: auto; width: auto;\n    flex-direction: row; justify-content: space-around; padding: 6px 8px calc(6px + env(safe-area-inset-bottom));\n    background: color-mix(in srgb, var(--panel) 92%, transparent); backdrop-filter: blur(12px);\n    border-top: 1px solid var(--line);\n  }\n  .side .logo, .nav span { display: none; }\n  .nav { padding: 10px 18px; }\n  .compose-btn { background: var(--accent-soft); }\n}\n\n/* ---------- top bar & tabs ---------- */\n.topbar {\n  position: sticky; top: 0; z-index: 5; background: color-mix(in srgb, var(--panel) 90%, transparent);\n  backdrop-filter: blur(12px); border-bottom: 1px solid var(--line);\n}\n.topbar-row { display: flex; align-items: center; gap: 12px; padding: 12px 16px; min-height: 56px; }\n.topbar h1 { font-size: 1.1rem; margin: 0; flex: 1; }\n.mobile-logo { display: none; color: var(--accent); }\n.mobile-logo svg { width: 28px; height: 28px; fill: currentColor; }\n@media (max-width: 760px) { .mobile-logo { display: block; } }\n.tabs { display: flex; }\n.tabs a { flex: 1; text-align: center; padding: 12px 0 10px; color: var(--muted); font-weight: 600; border-bottom: 2px solid transparent; }\n.tabs a.active { color: var(--text); border-bottom-color: var(--text); }\n.back { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 50%; }\n.back:hover { background: var(--accent-soft); }\n\n/* ---------- inline composer ---------- */\n.inline-compose { display: flex; gap: 12px; align-items: center; padding: 14px 16px; border-bottom: 1px solid var(--line); cursor: text; }\n.inline-compose .fake { flex: 1; color: var(--muted); }\n\n/* ---------- posts ---------- */\n.avatar {\n  flex: none; width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center;\n  color: #fff; font-weight: 700; font-size: 1rem; text-transform: uppercase; user-select: none;\n}\n.avatar.c0 { background: #c8102e; } .avatar.c1 { background: #1d3f8f; } .avatar.c2 { background: #0f8a5f; } .avatar.c3 { background: #b4530a; }\n.avatar.c4 { background: #6b3fa0; } .avatar.c5 { background: #0e7490; } .avatar.c6 { background: #9d174d; } .avatar.c7 { background: #4d7c0f; }\n.avatar.big { width: 72px; height: 72px; font-size: 1.8rem; }\n.post { display: flex; gap: 12px; padding: 14px 16px 10px; border-bottom: 1px solid var(--line); position: relative; }\n.post.clickable { cursor: pointer; }\n.post.clickable:hover { background: color-mix(in srgb, var(--accent-soft) 35%, transparent); }\n.post .rail { display: flex; flex-direction: column; align-items: center; }\n.post.has-line .rail::after { content: ""; flex: 1; width: 2px; background: var(--line); margin-top: 6px; border-radius: 2px; }\n.post.has-line { border-bottom: 0; }\n.post.focus .body { font-size: 1.15rem; }\n.post-main { flex: 1; min-width: 0; }\n.meta { display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap; }\n.meta .name { font-weight: 600; }\n.meta .handle, .meta .time { color: var(--muted); font-size: .92rem; }\n.meta .time { margin-left: auto; }\n.repost-note, .reply-note { font-size: .86rem; color: var(--muted); margin: -4px 0 4px; display: flex; gap: 6px; align-items: center; }\n.repost-note svg { width: 15px; height: 15px; }\n.reply-note a { color: var(--blue); }\n.body { white-space: pre-wrap; overflow-wrap: anywhere; margin: 2px 0 6px; }\n.body a { color: var(--blue); }\n.actions { display: flex; gap: 4px; margin-left: -8px; }\n.act { display: flex; align-items: center; gap: 4px; padding: 6px 8px; border-radius: 999px; color: var(--muted); font-size: .9rem; min-width: 52px; }\n.act svg { width: 19px; height: 19px; }\n.act:hover { background: var(--accent-soft); color: var(--text); }\n.act.liked { color: var(--like); }\n.act.liked svg { fill: currentColor; }\n.act.reposted { color: var(--repost); }\n.act.del { margin-left: auto; min-width: 0; }\n\n.empty { padding: 48px 24px; text-align: center; color: var(--muted); }\n.empty h2 { color: var(--text); font-size: 1.2rem; margin: 0 0 6px; }\n.more { display: block; width: 100%; padding: 16px; color: var(--accent); font-weight: 600; }\n.loading { padding: 32px; text-align: center; color: var(--muted); }\n.section-label { padding: 12px 16px; font-weight: 600; border-bottom: 1px solid var(--line); color: var(--muted); font-size: .92rem; }\n\n/* ---------- profile ---------- */\n.profile-head { padding: 20px 16px 8px; }\n.profile-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }\n.profile-head h2 { margin: 0; font-size: 1.6rem; line-height: 1.15; }\n.profile-head .handle { color: var(--muted); }\n.profile-head .bio { margin: 12px 0 8px; white-space: pre-wrap; }\n.stats { color: var(--muted); font-size: .95rem; display: flex; gap: 14px; margin-bottom: 14px; }\n.stats b { color: var(--text); }\n.profile-buttons { display: flex; gap: 8px; margin-bottom: 8px; }\n.profile-buttons > * { flex: 1; }\n\n/* ---------- buttons, forms ---------- */\n.primary, .secondary {\n  display: inline-flex; justify-content: center; align-items: center; padding: 9px 18px; border-radius: 10px; font-weight: 600;\n}\n.primary { background: var(--text); color: var(--panel); }\n.primary:disabled { opacity: .35; cursor: default; }\n.primary.accent { background: var(--accent); color: #fff; }\n.secondary { border: 1px solid var(--line); }\n.secondary:hover { background: var(--accent-soft); }\n.link { color: var(--muted); }\n\n.auth { padding: 40px 24px; max-width: 420px; margin: 0 auto; }\n.auth .logo { padding: 0 0 16px; justify-content: center; font-size: 1.8rem; }\n.auth h1 { font-size: 1.6rem; text-align: center; margin: 0 0 6px; line-height: 1.2; }\n.auth p.lead { text-align: center; color: var(--muted); margin: 0 0 24px; }\n.field { display: block; margin-bottom: 12px; }\n.field span { display: block; font-size: .88rem; color: var(--muted); margin-bottom: 4px; }\n.field input, .field textarea, .search-box input {\n  width: 100%; padding: 12px 14px; font: inherit; color: var(--text); background: var(--bg);\n  border: 1px solid var(--line); border-radius: 10px;\n}\n.field textarea { resize: vertical; }\n.auth .primary { width: 100%; padding: 13px; margin-top: 6px; }\n.auth .switch { text-align: center; margin-top: 18px; color: var(--muted); }\n.auth .switch a { color: var(--accent); font-weight: 600; }\n.error { color: var(--accent); min-height: 1.4em; font-size: .92rem; margin: 4px 0; }\n\n.search-box { padding: 12px 16px; border-bottom: 1px solid var(--line); }\n.user-row { display: flex; gap: 12px; align-items: center; padding: 12px 16px; border-bottom: 1px solid var(--line); }\n.user-row .who { flex: 1; min-width: 0; }\n.user-row .who .name { font-weight: 600; }\n.user-row .who .handle, .user-row .who .bio { color: var(--muted); font-size: .92rem; }\n.user-row .who .bio { color: var(--text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n.follow-btn { padding: 7px 16px; border-radius: 10px; font-weight: 600; border: 1px solid var(--line); min-width: 96px; }\n.follow-btn.on { color: var(--muted); }\n.follow-btn:not(.on) { background: var(--text); color: var(--panel); border-color: var(--text); }\n\n/* ---------- composer dialog ---------- */\ndialog {\n  width: min(600px, calc(100vw - 24px)); border: 1px solid var(--line); border-radius: 18px; padding: 0;\n  background: var(--panel); color: var(--text); box-shadow: 0 20px 60px rgba(0,0,0,.25);\n}\ndialog::backdrop { background: rgba(10, 12, 16, .55); }\n.dialog-head { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; padding: 14px 16px; border-bottom: 1px solid var(--line); }\n.dialog-head h2 { margin: 0; font-size: 1rem; }\n.dialog-head .link { justify-self: start; }\n#compose-context .post { border-bottom: 0; padding-bottom: 0; }\n#compose-context .actions { display: none; }\n.compose-row { display: flex; gap: 12px; padding: 14px 16px 4px; }\n.compose-main { flex: 1; min-width: 0; }\n.handle-line { font-weight: 600; }\n#compose-text { width: 100%; border: 0; resize: none; background: transparent; color: var(--text); font: inherit; font-size: 1.05rem; padding: 4px 0; min-height: 96px; }\n#compose-text:focus { outline: none; }\n.dialog-foot { display: flex; justify-content: space-between; align-items: center; padding: 10px 16px 16px; }\n#compose-count.over { color: var(--accent); font-weight: 600; }\n\n#toast {\n  position: fixed; left: 50%; bottom: 90px; transform: translateX(-50%) translateY(20px); opacity: 0;\n  background: var(--text); color: var(--panel); padding: 10px 18px; border-radius: 10px; pointer-events: none;\n  transition: opacity .2s, transform .2s; z-index: 50; font-weight: 500;\n}\n#toast.show { opacity: 1; transform: translateX(-50%) translateY(0); }\n' }, "/": { "type": "text/html; charset=utf-8", "body": '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n<title>Sanjal</title>\n<meta name="description" content="Sanjal: short posts and conversations for Nepal and Nepalis everywhere.">\n<meta name="theme-color" content="#fbfaf7">\n<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link href="https://fonts.googleapis.com/css2?family=Mukta:wght@400;500;600;700&display=swap" rel="stylesheet">\n<link rel="stylesheet" href="/style.css">\n</head>\n<body>\n<div class="shell">\n  <nav class="side" aria-label="Main">\n    <a class="logo" href="#/" aria-label="Sanjal home">\n      <svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="8" cy="9" r="3.2"/><circle cx="24" cy="9" r="3.2"/><circle cx="16" cy="23" r="3.2"/><path d="M8 9 16 23 24 9M8 9h16" fill="none" stroke="currentColor" stroke-width="2"/></svg>\n      <span>Sanjal</span>\n    </a>\n    <a class="nav" data-nav="home" href="#/"><svg viewBox="0 0 24 24"><path d="M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg><span>Home</span></a>\n    <a class="nav" data-nav="search" href="#/search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg><span>Search</span></a>\n    <button class="nav compose-btn" type="button" data-action="compose"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg><span>New post</span></button>\n    <a class="nav" data-nav="profile" href="#/me"><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/></svg><span>Profile</span></a>\n  </nav>\n  <main id="view" tabindex="-1"></main>\n</div>\n\n<dialog id="composer" aria-labelledby="composer-title">\n  <form method="dialog" id="compose-form">\n    <div class="dialog-head">\n      <button type="button" class="link" data-action="close-compose">Cancel</button>\n      <h2 id="composer-title">New post</h2>\n      <span></span>\n    </div>\n    <div id="compose-context"></div>\n    <div class="compose-row">\n      <div class="avatar" id="compose-avatar"></div>\n      <div class="compose-main">\n        <div class="handle-line" id="compose-handle"></div>\n        <textarea id="compose-text" rows="4" maxlength="520" placeholder="Start a conversation..." aria-label="Post text"></textarea>\n      </div>\n    </div>\n    <div class="dialog-foot">\n      <span id="compose-count" class="muted">500</span>\n      <button type="submit" class="primary" id="compose-send" disabled>Post</button>\n    </div>\n  </form>\n</dialog>\n\n<div id="toast" role="status" aria-live="polite"></div>\n<script src="/app.js"><\/script>\n</body>\n</html>\n' } };
var MAX_POST = 500;
var PAGE_SIZE = 20;
var HANDLE = /^[a-z0-9_]{3,20}$/;
var SESSION_DAYS = 30;
function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers }
  });
}
__name(json, "json");
var fail = /* @__PURE__ */ __name((error, status = 400) => json({ ok: false, error }, status), "fail");
var now = /* @__PURE__ */ __name(() => Date.now(), "now");
function toHex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(toHex, "toHex");
function randomHex(bytes) {
  return toHex(crypto.getRandomValues(new Uint8Array(bytes)));
}
__name(randomHex, "randomHex");
async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: 1e5 },
    key,
    256
  );
  return toHex(bits);
}
__name(hashPassword, "hashPassword");
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
__name(safeEqual, "safeEqual");
function readCookie(request, name) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return "";
}
__name(readCookie, "readCookie");
function sessionCookie(request, token, maxAge) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `sid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}
__name(sessionCookie, "sessionCookie");
async function startSession(request, env, userId) {
  const token = randomHex(32);
  await env.DB.prepare("INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)").bind(token, userId, now()).run();
  return sessionCookie(request, token, SESSION_DAYS * 86400);
}
__name(startSession, "startSession");
async function currentUser(request, env) {
  const token = readCookie(request, "sid");
  if (!/^[0-9a-f]{64}$/.test(token)) return null;
  const row = await env.DB.prepare(
    `SELECT u.id, u.handle, u.name, u.bio, s.created_at AS session_at
       FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?`
  ).bind(token).first();
  if (!row) return null;
  if (now() - row.session_at > SESSION_DAYS * 86400 * 1e3) return null;
  return { id: row.id, handle: row.handle, name: row.name, bio: row.bio };
}
__name(currentUser, "currentUser");
async function readJson(request) {
  const type = request.headers.get("content-type") || "";
  if (!type.includes("application/json")) return null;
  try {
    return await request.json();
  } catch {
    return null;
  }
}
__name(readJson, "readJson");
function cleanText(value, max) {
  return String(value ?? "").replace(/\r\n/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
}
__name(cleanText, "cleanText");
var POST_COLUMNS = `
  p.id, p.body, p.parent_id, p.created_at, p.reply_count, p.like_count, p.repost_count,
  u.handle, u.name,
  EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = ?1) AS liked,
  EXISTS(SELECT 1 FROM reposts r WHERE r.post_id = p.id AND r.user_id = ?1) AS reposted,
  (SELECT pu.handle FROM posts pp JOIN users pu ON pu.id = pp.user_id WHERE pp.id = p.parent_id) AS parent_handle`;
function shape(row) {
  return {
    id: row.id,
    body: row.body,
    parentId: row.parent_id,
    parentHandle: row.parent_handle || null,
    createdAt: row.created_at,
    replies: row.reply_count,
    likes: row.like_count,
    reposts: row.repost_count,
    liked: !!row.liked,
    reposted: !!row.reposted,
    author: { handle: row.handle, name: row.name },
    repostedBy: row.reposted_by || null,
    sortAt: row.sort_at || row.created_at
  };
}
__name(shape, "shape");
async function signup(request, env) {
  const body = await readJson(request);
  if (!body) return fail("bad_request");
  const handle = String(body.handle || "").trim().toLowerCase().replace(/^@/, "");
  const name = cleanText(body.name, 50) || handle;
  const password = String(body.password || "");
  if (!HANDLE.test(handle)) return fail("invalid_handle");
  if (password.length < 8 || password.length > 200) return fail("weak_password");
  const taken = await env.DB.prepare("SELECT 1 FROM users WHERE handle = ?").bind(handle).first();
  if (taken) return fail("handle_taken", 409);
  const salt = randomHex(16);
  const hash = await hashPassword(password, salt);
  const res = await env.DB.prepare(
    "INSERT INTO users (handle, name, pass_hash, salt, created_at) VALUES (?, ?, ?, ?, ?)"
  ).bind(handle, name, hash, salt, now()).run();
  const id = res.meta.last_row_id;
  const cookie = await startSession(request, env, id);
  return json({ ok: true, me: { id, handle, name, bio: "" } }, 200, { "set-cookie": cookie });
}
__name(signup, "signup");
async function login(request, env) {
  const body = await readJson(request);
  if (!body) return fail("bad_request");
  const handle = String(body.handle || "").trim().toLowerCase().replace(/^@/, "");
  const password = String(body.password || "");
  const user = await env.DB.prepare("SELECT * FROM users WHERE handle = ?").bind(handle).first();
  const hash = await hashPassword(password, user ? user.salt : "no-such-user");
  if (!user || !safeEqual(hash, user.pass_hash)) return fail("wrong_login", 401);
  const cookie = await startSession(request, env, user.id);
  return json({ ok: true, me: { id: user.id, handle: user.handle, name: user.name, bio: user.bio } }, 200, { "set-cookie": cookie });
}
__name(login, "login");
async function logout(request, env) {
  const token = readCookie(request, "sid");
  if (token) await env.DB.prepare("DELETE FROM sessions WHERE token = ?").bind(token).run();
  return json({ ok: true }, 200, { "set-cookie": sessionCookie(request, "", 0) });
}
__name(logout, "logout");
async function updateMe(request, env, me) {
  const body = await readJson(request);
  if (!body) return fail("bad_request");
  const name = cleanText(body.name, 50) || me.handle;
  const bio = cleanText(body.bio, 160);
  await env.DB.prepare("UPDATE users SET name = ?, bio = ? WHERE id = ?").bind(name, bio, me.id).run();
  return json({ ok: true, me: { ...me, name, bio } });
}
__name(updateMe, "updateMe");
function cursor(url) {
  const before = Number(url.searchParams.get("before"));
  return Number.isFinite(before) && before > 0 ? before : Number.MAX_SAFE_INTEGER;
}
__name(cursor, "cursor");
async function feed(url, env, me) {
  const viewer = me ? me.id : 0;
  const before = cursor(url);
  const tab = url.searchParams.get("tab") === "following" && me ? "following" : "all";
  let rows;
  if (tab === "following") {
    rows = (await env.DB.prepare(
      `SELECT * FROM (
         SELECT ${POST_COLUMNS}, NULL AS reposted_by, p.created_at AS sort_at
           FROM posts p JOIN users u ON u.id = p.user_id
          WHERE p.parent_id IS NULL
            AND (p.user_id = ?1 OR p.user_id IN (SELECT followee_id FROM follows WHERE follower_id = ?1))
         UNION ALL
         SELECT ${POST_COLUMNS}, ru.handle AS reposted_by, r.created_at AS sort_at
           FROM reposts r JOIN posts p ON p.id = r.post_id JOIN users u ON u.id = p.user_id JOIN users ru ON ru.id = r.user_id
          WHERE r.user_id IN (SELECT followee_id FROM follows WHERE follower_id = ?1)
       ) WHERE sort_at < ?2 ORDER BY sort_at DESC LIMIT ${PAGE_SIZE}`
    ).bind(viewer, before).all()).results;
  } else {
    rows = (await env.DB.prepare(
      `SELECT ${POST_COLUMNS}, p.created_at AS sort_at FROM posts p JOIN users u ON u.id = p.user_id
        WHERE p.parent_id IS NULL AND p.created_at < ?2 ORDER BY p.created_at DESC LIMIT ${PAGE_SIZE}`
    ).bind(viewer, before).all()).results;
  }
  const all = rows.map(shape);
  const next = all.length === PAGE_SIZE ? all[all.length - 1].sortAt : null;
  const seen = /* @__PURE__ */ new Set();
  const posts = all.filter((p) => !seen.has(p.id) && seen.add(p.id));
  return json({ ok: true, tab, posts, next });
}
__name(feed, "feed");
async function createPost(request, env, me) {
  const body = await readJson(request);
  if (!body) return fail("bad_request");
  const text = cleanText(body.body, MAX_POST + 1);
  if (!text) return fail("empty_post");
  if (text.length > MAX_POST) return fail("too_long");
  let parentId = null;
  if (body.parentId != null) {
    parentId = Number(body.parentId);
    const parent = await env.DB.prepare("SELECT id FROM posts WHERE id = ?").bind(parentId).first();
    if (!parent) return fail("not_found", 404);
  }
  const stmts = [
    env.DB.prepare("INSERT INTO posts (user_id, body, parent_id, created_at) VALUES (?, ?, ?, ?)").bind(me.id, text, parentId, now())
  ];
  if (parentId) stmts.push(env.DB.prepare("UPDATE posts SET reply_count = reply_count + 1 WHERE id = ?").bind(parentId));
  const [res] = await env.DB.batch(stmts);
  const row = await env.DB.prepare(`SELECT ${POST_COLUMNS} FROM posts p JOIN users u ON u.id = p.user_id WHERE p.id = ?2`).bind(me.id, res.meta.last_row_id).first();
  return json({ ok: true, post: shape(row) });
}
__name(createPost, "createPost");
async function getThread(env, me, id) {
  const viewer = me ? me.id : 0;
  const row = await env.DB.prepare(`SELECT ${POST_COLUMNS} FROM posts p JOIN users u ON u.id = p.user_id WHERE p.id = ?2`).bind(viewer, id).first();
  if (!row) return fail("not_found", 404);
  const ancestors = [];
  let parentId = row.parent_id;
  while (parentId && ancestors.length < 30) {
    const p = await env.DB.prepare(`SELECT ${POST_COLUMNS} FROM posts p JOIN users u ON u.id = p.user_id WHERE p.id = ?2`).bind(viewer, parentId).first();
    if (!p) break;
    ancestors.unshift(shape(p));
    parentId = p.parent_id;
  }
  const replies = (await env.DB.prepare(
    `SELECT ${POST_COLUMNS} FROM posts p JOIN users u ON u.id = p.user_id WHERE p.parent_id = ?2 ORDER BY p.created_at ASC LIMIT 200`
  ).bind(viewer, id).all()).results.map(shape);
  return json({ ok: true, post: shape(row), ancestors, replies });
}
__name(getThread, "getThread");
async function deletePost(env, me, id) {
  const post = await env.DB.prepare("SELECT user_id, parent_id FROM posts WHERE id = ?").bind(id).first();
  if (!post) return fail("not_found", 404);
  if (post.user_id !== me.id) return fail("forbidden", 403);
  const stmts = [
    env.DB.prepare("DELETE FROM likes WHERE post_id = ?").bind(id),
    env.DB.prepare("DELETE FROM reposts WHERE post_id = ?").bind(id),
    env.DB.prepare("DELETE FROM posts WHERE id = ?").bind(id)
  ];
  if (post.parent_id) {
    stmts.push(env.DB.prepare("UPDATE posts SET reply_count = MAX(reply_count - 1, 0) WHERE id = ?").bind(post.parent_id));
  }
  await env.DB.batch(stmts);
  return json({ ok: true });
}
__name(deletePost, "deletePost");
async function toggle(env, me, id, table, column, on) {
  const exists = await env.DB.prepare("SELECT 1 FROM posts WHERE id = ?").bind(id).first();
  if (!exists) return fail("not_found", 404);
  const has = await env.DB.prepare(`SELECT 1 FROM ${table} WHERE user_id = ? AND post_id = ?`).bind(me.id, id).first();
  if (on && !has) {
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO ${table} (user_id, post_id, created_at) VALUES (?, ?, ?)`).bind(me.id, id, now()),
      env.DB.prepare(`UPDATE posts SET ${column} = ${column} + 1 WHERE id = ?`).bind(id)
    ]);
  } else if (!on && has) {
    await env.DB.batch([
      env.DB.prepare(`DELETE FROM ${table} WHERE user_id = ? AND post_id = ?`).bind(me.id, id),
      env.DB.prepare(`UPDATE posts SET ${column} = MAX(${column} - 1, 0) WHERE id = ?`).bind(id)
    ]);
  }
  const row = await env.DB.prepare(`SELECT ${column} AS n FROM posts WHERE id = ?`).bind(id).first();
  return json({ ok: true, on, count: row.n });
}
__name(toggle, "toggle");
async function profile(url, env, me, handle) {
  const viewer = me ? me.id : 0;
  const user = await env.DB.prepare(
    `SELECT u.id, u.handle, u.name, u.bio, u.created_at,
       (SELECT COUNT(*) FROM follows WHERE followee_id = u.id) AS followers,
       (SELECT COUNT(*) FROM follows WHERE follower_id = u.id) AS following,
       EXISTS(SELECT 1 FROM follows WHERE follower_id = ?1 AND followee_id = u.id) AS followed
     FROM users u WHERE u.handle = ?2`
  ).bind(viewer, handle).first();
  if (!user) return fail("not_found", 404);
  const tab = url.searchParams.get("tab") === "replies" ? "replies" : "posts";
  const before = cursor(url);
  const rows = (await env.DB.prepare(
    `SELECT ${POST_COLUMNS} FROM posts p JOIN users u ON u.id = p.user_id
      WHERE p.user_id = ?2 AND p.parent_id IS ${tab === "replies" ? "NOT NULL" : "NULL"} AND p.created_at < ?3
      ORDER BY p.created_at DESC LIMIT ${PAGE_SIZE}`
  ).bind(viewer, user.id, before).all()).results;
  const posts = rows.map(shape);
  return json({
    ok: true,
    tab,
    user: {
      handle: user.handle,
      name: user.name,
      bio: user.bio,
      joinedAt: user.created_at,
      followers: user.followers,
      following: user.following,
      followed: !!user.followed,
      isMe: viewer === user.id
    },
    posts,
    next: posts.length === PAGE_SIZE ? posts[posts.length - 1].createdAt : null
  });
}
__name(profile, "profile");
async function follow(env, me, handle, on) {
  const user = await env.DB.prepare("SELECT id FROM users WHERE handle = ?").bind(handle).first();
  if (!user) return fail("not_found", 404);
  if (user.id === me.id) return fail("self_follow");
  if (on) {
    await env.DB.prepare("INSERT OR IGNORE INTO follows (follower_id, followee_id, created_at) VALUES (?, ?, ?)").bind(me.id, user.id, now()).run();
  } else {
    await env.DB.prepare("DELETE FROM follows WHERE follower_id = ? AND followee_id = ?").bind(me.id, user.id).run();
  }
  const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM follows WHERE followee_id = ?").bind(user.id).first();
  return json({ ok: true, followed: on, followers: row.n });
}
__name(follow, "follow");
async function search(url, env, me) {
  const q = String(url.searchParams.get("q") || "").trim().replace(/^@/, "").slice(0, 40);
  const viewer = me ? me.id : 0;
  const like = "%" + q.replace(/[%_\\]/g, (c) => "\\" + c) + "%";
  const rows = (await env.DB.prepare(
    `SELECT u.handle, u.name, u.bio,
       (SELECT COUNT(*) FROM follows WHERE followee_id = u.id) AS followers,
       EXISTS(SELECT 1 FROM follows WHERE follower_id = ?1 AND followee_id = u.id) AS followed
     FROM users u
     WHERE u.id != ?1 AND (?2 = '' OR u.handle LIKE ?3 ESCAPE '\\' OR u.name LIKE ?3 ESCAPE '\\')
     ORDER BY followers DESC, u.created_at DESC LIMIT 20`
  ).bind(viewer, q, like).all()).results;
  return json({ ok: true, users: rows.map((r) => ({ handle: r.handle, name: r.name, bio: r.bio, followers: r.followers, followed: !!r.followed })) });
}
__name(search, "search");
async function handleApi(request, env) {
  if (!env.DB) return fail("not_configured", 503);
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api/, "");
  const method = request.method;
  if (method !== "GET") {
    const origin = request.headers.get("origin");
    if (origin && origin !== url.origin) return fail("bad_origin", 403);
  }
  const me = await currentUser(request, env);
  const needMe = /* @__PURE__ */ __name(() => me ? null : fail("sign_in_required", 401), "needMe");
  let m;
  if (path === "/signup" && method === "POST") return signup(request, env);
  if (path === "/login" && method === "POST") return login(request, env);
  if (path === "/logout" && method === "POST") return logout(request, env);
  if (path === "/me" && method === "GET") return json({ ok: true, me });
  if (path === "/me" && method === "PUT") return needMe() || updateMe(request, env, me);
  if (path === "/feed" && method === "GET") return feed(url, env, me);
  if (path === "/posts" && method === "POST") return needMe() || createPost(request, env, me);
  if (path === "/search" && method === "GET") return search(url, env, me);
  if (m = path.match(/^\/posts\/(\d+)$/)) {
    const id = Number(m[1]);
    if (method === "GET") return getThread(env, me, id);
    if (method === "DELETE") return needMe() || deletePost(env, me, id);
  }
  if (m = path.match(/^\/posts\/(\d+)\/(like|repost)$/)) {
    const id = Number(m[1]);
    const [table, column] = m[2] === "like" ? ["likes", "like_count"] : ["reposts", "repost_count"];
    if (method === "POST") return needMe() || toggle(env, me, id, table, column, true);
    if (method === "DELETE") return needMe() || toggle(env, me, id, table, column, false);
  }
  if (m = path.match(/^\/users\/([a-z0-9_]{1,20})$/i)) {
    if (method === "GET") return profile(url, env, me, m[1].toLowerCase());
  }
  if (m = path.match(/^\/users\/([a-z0-9_]{1,20})\/follow$/i)) {
    const handle = m[1].toLowerCase();
    if (method === "POST") return needMe() || follow(env, me, handle, true);
    if (method === "DELETE") return needMe() || follow(env, me, handle, false);
  }
  return fail("not_found", 404);
}
__name(handleApi, "handleApi");
var SECURITY_HEADERS = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-frame-options": "DENY",
  "content-security-policy": "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
};
var worker_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      try {
        return await handleApi(request, env);
      } catch (err) {
        console.error(err);
        return new Response(JSON.stringify({ ok: false, error: "server_error" }), {
          status: 500,
          headers: { "content-type": "application/json" }
        });
      }
    }
    const asset = ASSETS[url.pathname] || ASSETS["/index.html"];
    return new Response(asset.body, {
      headers: { "content-type": asset.type, "cache-control": "no-cache", ...SECURITY_HEADERS }
    });
  }
};

// ../../../../tmp/claude-0/-home-user/31f68529-f2c6-5e9d-a582-c9dd0d5adf08/scratchpad/wr/node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// ../../../../tmp/claude-0/-home-user/31f68529-f2c6-5e9d-a582-c9dd0d5adf08/scratchpad/wr/node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    return Response.json(error, {
      status: 500,
      headers: { "MF-Experimental-Error-Stack": "true" }
    });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-1L9biQ/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = worker_default;

// ../../../../tmp/claude-0/-home-user/31f68529-f2c6-5e9d-a582-c9dd0d5adf08/scratchpad/wr/node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-1L9biQ/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=worker.js.map
