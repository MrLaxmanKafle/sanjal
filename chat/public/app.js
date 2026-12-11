// Sanjal chat: the whole client, no framework and no build step, to stay small
// on slow connections. Text from people is only ever set with textContent.
(() => {
  'use strict';

  // ---------- words (English and Nepali) ----------
  const WORDS = {
    en: {
      tagline: 'Fast, simple messaging for Nepal and Nepalis everywhere.',
      signInTitle: 'Sign in',
      signInHelp: 'Use your Google account. It takes a few seconds.',
      google: 'Continue with Google',
      or: 'or',
      notSetUp: 'Sign-in is not set up yet.',
      email: 'Email address',
      newChatHelpEmail: 'Enter the email address of someone who uses Sanjal.',
      noChatsEmail: 'No chats yet. Start one with an email address.',
      phoneTitle: 'Your phone number',
      phoneHelp: 'We will send a 6-digit code to check it is yours.',
      phone: 'Phone number',
      next: 'Continue',
      codeTitle: 'Enter the code',
      codeHelp: (p) => `Sent to ${p}`,
      testCode: 'Test mode, SMS is not connected yet. Your code is ',
      changeNumber: 'Change number',
      resend: 'Send again',
      nameTitle: 'Your name',
      nameHelp: 'This is what people see when you message them.',
      name: 'Name',
      done: 'Start chatting',
      chats: 'Chats',
      newChat: 'New chat',
      newChatHelp: 'Enter the phone number of someone who uses Sanjal.',
      open: 'Open chat',
      cancel: 'Cancel',
      noChats: 'No chats yet. Start one with a phone number.',
      pick: 'Choose a chat to start messaging.',
      sayHello: 'No messages yet. Say namaste!',
      message: 'Message',
      send: 'Send',
      back: 'Back to chats',
      signOut: 'Sign out',
      you: 'You: ',
      today: 'Today',
      yesterday: 'Yesterday',
      older: 'Earlier messages',
      connecting: 'Connecting…',
      offline: 'No connection. Messages will send when you are back online.',
      otherLang: 'नेपाली',
      errors: {
        bad_phone: 'That phone number does not look right.',
        bad_email: 'That email address does not look right.',
        google_failed: 'Google sign-in did not work. Please try again.',
        google_not_set_up: 'Google sign-in is not set up yet.',
        bad_code: 'That code is not right. Check and try again.',
        code_expired: 'That code has expired. Send a new one.',
        too_many_tries: 'Too many tries. Send a new code.',
        wait: 'Please wait a moment before asking for another code.',
        sms_not_set_up: 'Sign-in by SMS is not set up yet.',
        bad_name: 'Please enter your name.',
        thats_you: 'That is you.',
        not_on_sanjal: 'They are not on Sanjal yet. Ask them to sign in first.',
        network: 'Could not reach Sanjal. Check your connection.',
        other: 'Something went wrong. Please try again.',
      },
    },
    ne: {
      tagline: 'नेपाल र संसारभरका नेपालीका लागि छिटो, सजिलो सन्देश।',
      signInTitle: 'साइन इन गर्नुहोस्',
      signInHelp: 'आफ्नो Google खाता प्रयोग गर्नुहोस्। केही सेकेन्ड मात्र लाग्छ।',
      google: 'Google बाट अगाडि बढ्नुहोस्',
      or: 'वा',
      notSetUp: 'साइन इन अझै तयार छैन।',
      email: 'इमेल ठेगाना',
      newChatHelpEmail: 'Sanjal चलाउने व्यक्तिको इमेल ठेगाना लेख्नुहोस्।',
      noChatsEmail: 'अहिलेसम्म कुनै कुराकानी छैन। इमेल ठेगानाबाट सुरु गर्नुहोस्।',
      phoneTitle: 'तपाईंको फोन नम्बर',
      phoneHelp: 'नम्बर तपाईंकै हो भनी जाँच्न हामी ६ अङ्कको कोड पठाउँछौं।',
      phone: 'फोन नम्बर',
      next: 'अगाडि बढ्नुहोस्',
      codeTitle: 'कोड लेख्नुहोस्',
      codeHelp: (p) => `${p} मा पठाइयो`,
      testCode: 'परीक्षण मोड, SMS अझै जोडिएको छैन। तपाईंको कोड: ',
      changeNumber: 'नम्बर बदल्नुहोस्',
      resend: 'फेरि पठाउनुहोस्',
      nameTitle: 'तपाईंको नाम',
      nameHelp: 'तपाईंले सन्देश पठाउँदा अरूले यही नाम देख्छन्।',
      name: 'नाम',
      done: 'कुराकानी सुरु गर्नुहोस्',
      chats: 'कुराकानी',
      newChat: 'नयाँ कुराकानी',
      newChatHelp: 'Sanjal चलाउने व्यक्तिको फोन नम्बर लेख्नुहोस्।',
      open: 'खोल्नुहोस्',
      cancel: 'रद्द गर्नुहोस्',
      noChats: 'अहिलेसम्म कुनै कुराकानी छैन। फोन नम्बरबाट सुरु गर्नुहोस्।',
      pick: 'सन्देश पठाउन एउटा कुराकानी छान्नुहोस्।',
      sayHello: 'अहिलेसम्म कुनै सन्देश छैन। नमस्ते भन्नुहोस्!',
      message: 'सन्देश',
      send: 'पठाउनुहोस्',
      back: 'कुराकानीमा फर्कनुहोस्',
      signOut: 'साइन आउट',
      you: 'तपाईं: ',
      today: 'आज',
      yesterday: 'हिजो',
      older: 'पुराना सन्देशहरू',
      connecting: 'जोडिँदै…',
      offline: 'इन्टरनेट छैन। जोडिएपछि सन्देशहरू आफैं जानेछन्।',
      otherLang: 'English',
      errors: {
        bad_phone: 'यो फोन नम्बर मिलेन।',
        bad_email: 'यो इमेल ठेगाना मिलेन।',
        google_failed: 'Google साइन इन भएन। फेरि प्रयास गर्नुहोस्।',
        google_not_set_up: 'Google साइन इन अझै तयार छैन।',
        bad_code: 'कोड मिलेन। फेरि जाँचेर लेख्नुहोस्।',
        code_expired: 'कोडको समय सकियो। नयाँ कोड पठाउनुहोस्।',
        too_many_tries: 'धेरै पटक प्रयास भयो। नयाँ कोड पठाउनुहोस्।',
        wait: 'अर्को कोड माग्नु अघि एकछिन पर्खनुहोस्।',
        sms_not_set_up: 'SMS बाट साइन इन अझै तयार छैन।',
        bad_name: 'कृपया आफ्नो नाम लेख्नुहोस्।',
        thats_you: 'यो त तपाईं नै हो।',
        not_on_sanjal: 'उहाँ अझै Sanjal मा हुनुहुन्न। पहिले साइन इन गर्न भन्नुहोस्।',
        network: 'Sanjal सँग जोडिन सकिएन। इन्टरनेट जाँच्नुहोस्।',
        other: 'केही गडबड भयो। फेरि प्रयास गर्नुहोस्।',
      },
    },
  };
  const COUNTRIES = [
    ['+977', 'Nepal 🇳🇵'], ['+91', 'India 🇮🇳'], ['+974', 'Qatar 🇶🇦'], ['+971', 'UAE 🇦🇪'], ['+966', 'Saudi Arabia 🇸🇦'],
    ['+60', 'Malaysia 🇲🇾'], ['+965', 'Kuwait 🇰🇼'], ['+973', 'Bahrain 🇧🇭'], ['+968', 'Oman 🇴🇲'], ['+81', 'Japan 🇯🇵'],
    ['+82', 'South Korea 🇰🇷'], ['+61', 'Australia 🇦🇺'], ['+44', 'UK 🇬🇧'], ['+1', 'USA / Canada'], ['+351', 'Portugal 🇵🇹'],
    ['+49', 'Germany 🇩🇪'], ['+971', 'Dubai 🇦🇪'],
  ].filter((c, i, all) => all.findIndex((x) => x[0] === c[0]) === i);

  const store = {
    get(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked */ } },
  };

  let lang = store.get('sj_lang', (navigator.language || '').startsWith('ne') ? 'ne' : 'en');
  let t = WORDS[lang];
  const errorText = (code) => t.errors[code] || t.errors.other;

  // ---------- state ----------
  const state = {
    me: null,
    chats: new Map(),      // id -> chat
    messages: new Map(),   // chat id -> { items: [], more: bool, loaded: bool }
    openId: null,
    online: false,
    outbox: store.get('sj_outbox', []), // messages not yet confirmed by the server
  };
  const root = document.getElementById('app');

  // ---------- small helpers ----------
  function h(tag, props = {}, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'text') el.textContent = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const child of children.flat()) if (child != null) el.append(child);
    return el;
  }
  function icon(path, cls) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    if (cls) svg.setAttribute('class', cls);
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', path);
    svg.append(p);
    return svg;
  }
  const ICONS = {
    plus: 'M12 5v14M5 12h14',
    back: 'M15 5l-7 7 7 7',
    send: 'M5 12h13M12 5l7 7-7 7',
    clock: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
    tick: 'M5 13l4 4L19 7',
    ticks: 'M2 13l4 4L16 7M10 15l2 2L22 7',
  };

  async function api(path, body, method) {
    let res;
    try {
      res = await fetch('/api' + path, {
        method: method || (body ? 'POST' : 'GET'),
        headers: body ? { 'content-type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        credentials: 'same-origin',
      });
    } catch {
      return { ok: false, error: 'network' };
    }
    try {
      const data = await res.json();
      if (res.status === 401 && state.me) { state.me = null; store.set('sj_me', null); renderAuth(); }
      return data;
    } catch {
      return { ok: false, error: 'other' };
    }
  }

  const COLORS = ['#c8102e', '#1d3f8f', '#0f8a5f', '#b45f06', '#7b3fa0', '#0b7285', '#a61e4d', '#5c6b1e'];
  function avatar(person, small) {
    const label = (person.name || person.email || person.phone || '?').trim();
    const first = [...label.replace(/^\+/, '')][0] || '?';
    return h('div', { class: 'avatar' + (small ? ' small' : ''), style: `background:${COLORS[person.id % COLORS.length]}`, 'aria-hidden': 'true', text: first.toUpperCase() });
  }
  const handle = (person) => person.email || person.phone || '';
  const displayName = (person) => person.name || handle(person);

  const locale = () => (lang === 'ne' ? 'ne-NP' : undefined);
  const timeOf = (ms) => new Date(ms).toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' });
  const dayKey = (ms) => { const d = new Date(ms); return d.getFullYear() * 10000 + d.getMonth() * 100 + d.getDate(); };
  function dayLabel(ms) {
    const today = dayKey(Date.now());
    const key = dayKey(ms);
    if (key === today) return t.today;
    if (key === dayKey(Date.now() - 86400000)) return t.yesterday;
    const sameYear = new Date(ms).getFullYear() === new Date().getFullYear();
    return new Date(ms).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: sameYear ? undefined : 'numeric' });
  }
  const listTime = (ms) => (dayKey(ms) === dayKey(Date.now()) ? timeOf(ms) : new Date(ms).toLocaleDateString(locale(), { day: 'numeric', month: 'short' }));

  function newClientId() {
    const bytes = crypto.getRandomValues(new Uint8Array(12));
    return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  // ---------- sign-in screens ----------
  let config = { google: false, phone: false }; // which ways of signing in the server offers
  const auth = { step: 'phone', dial: store.get('sj_dial', '+977'), national: '', phone: '', devCode: '', error: '', busy: false };

  function langButton(rerender) {
    return h('button', { class: 'lang', type: 'button', text: t.otherLang, onclick: () => {
      lang = lang === 'en' ? 'ne' : 'en';
      t = WORDS[lang];
      store.set('sj_lang', lang);
      document.documentElement.lang = lang;
      rerender();
    } });
  }

  function countrySelect(value, onchange) {
    return h('select', { 'aria-label': 'Country code', onchange: (e) => onchange(e.target.value) },
      COUNTRIES.map(([dial, name]) => h('option', { value: dial, selected: dial === value, text: `${dial} ${name}` })));
  }

  function googleButton() {
    const NS = 'http://www.w3.org/2000/svg';
    const g = document.createElementNS(NS, 'svg');
    g.setAttribute('viewBox', '0 0 48 48');
    g.setAttribute('aria-hidden', 'true');
    g.setAttribute('class', 'g-logo');
    for (const [fill, d] of [
      ['#EA4335', 'M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.5 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z'],
      ['#4285F4', 'M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.2 5.500-4.700 7.200l7.600 5.900c4.400-4.100 6.900-10.100 6.900-17.600z'],
      ['#FBBC05', 'M10.500 28.700c-.5-1.500-.8-3.100-.8-4.700s.3-3.200.8-4.700l-7.900-6.100C.9 16.500 0 20.100 0 24s.9 7.500 2.600 10.800l7.900-6.100z'],
      ['#34A853', 'M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.600-5.900c-2.100 1.400-4.900 2.300-8.300 2.300-6.300 0-11.600-4.200-13.500-9.900l-7.900 6.100C6.500 42.600 14.600 48 24 48z'],
    ]) {
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('fill', fill);
      path.setAttribute('d', d);
      g.append(path);
    }
    return h('a', { class: 'btn google', href: '/api/auth/google/start' }, g, h('span', { text: t.google }));
  }

  function renderAuth() {
    closeSocket();
    document.title = 'Sanjal';
    const card = h('div', { class: 'auth-card' }, h('div', { class: 'brand' }, h('img', { src: '/icon.svg', alt: '' }), 'Sanjal'));
    const error = h('div', { class: 'error', role: 'alert', text: auth.error });
    const setBusy = (form, busy) => { auth.busy = busy; form.querySelector('.btn').disabled = busy; };

    if (auth.step === 'phone' && !config.phone) {
      // Sign in with Google is the way in for now.
      card.append(h('p', { text: t.tagline }), h('h1', { text: t.signInTitle }),
        h('p', { text: config.google ? t.signInHelp : t.notSetUp }),
        config.google ? googleButton() : null, error,
        h('div', { class: 'auth-foot' }, h('span'), langButton(renderAuth)));
      root.replaceChildren(h('main', { class: 'auth' }, card));
    } else if (auth.step === 'phone') {
      const input = h('input', { class: 'input', type: 'tel', inputmode: 'tel', autocomplete: 'tel-national', placeholder: '98XXXXXXXX', 'aria-label': t.phone, value: auth.national, required: true });
      const form = h('form', { onsubmit: async (e) => {
        e.preventDefault();
        auth.national = input.value;
        const phone = auth.dial + input.value.replace(/\D/g, '').replace(/^0+/, '');
        setBusy(form, true);
        const res = await api('/auth/start', { phone });
        setBusy(form, false);
        if (!res.ok) { auth.error = errorText(res.error); return renderAuth(); }
        store.set('sj_dial', auth.dial);
        Object.assign(auth, { step: 'code', phone: res.phone, devCode: res.devCode || '', error: '' });
        renderAuth();
      } },
        h('h1', { text: t.phoneTitle }), h('p', { text: t.phoneHelp }),
        h('div', { class: 'field' }, countrySelect(auth.dial, (v) => { auth.dial = v; }), input),
        error, h('button', { class: 'btn', text: t.next }));
      card.append(h('p', { text: t.tagline }),
        config.google ? googleButton() : null, config.google ? h('div', { class: 'or', text: t.or }) : null,
        form, h('div', { class: 'auth-foot' }, h('span'), langButton(renderAuth)));
      root.replaceChildren(h('main', { class: 'auth' }, card));
      if (!config.google) input.focus();
    } else if (auth.step === 'code') {
      const input = h('input', { class: 'input code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6', placeholder: '••••••', 'aria-label': t.codeTitle, required: true });
      const form = h('form', { onsubmit: async (e) => {
        e.preventDefault();
        setBusy(form, true);
        const res = await api('/auth/verify', { phone: auth.phone, code: input.value });
        setBusy(form, false);
        if (!res.ok) { auth.error = errorText(res.error); return renderAuth(); }
        auth.error = '';
        signedIn(res.user);
      } },
        h('h1', { text: t.codeTitle }), h('p', { text: t.codeHelp(auth.phone) }),
        auth.devCode ? h('div', { class: 'dev-code' }, t.testCode, h('b', { text: auth.devCode })) : null,
        h('div', { class: 'field' }, input), error, h('button', { class: 'btn', text: t.next }));
      card.append(form, h('div', { class: 'auth-foot' },
        h('button', { class: 'link', type: 'button', text: t.changeNumber, onclick: () => { Object.assign(auth, { step: 'phone', error: '' }); renderAuth(); } }),
        langButton(renderAuth)));
      root.replaceChildren(h('main', { class: 'auth' }, card));
      input.focus();
    } else {
      const input = h('input', { class: 'input', autocomplete: 'name', maxlength: '40', placeholder: t.name, 'aria-label': t.name, required: true });
      const form = h('form', { onsubmit: async (e) => {
        e.preventDefault();
        setBusy(form, true);
        const res = await api('/me', { name: input.value });
        setBusy(form, false);
        if (!res.ok) { auth.error = errorText(res.error); return renderAuth(); }
        auth.error = '';
        signedIn(res.user);
      } },
        h('h1', { text: t.nameTitle }), h('p', { text: t.nameHelp }),
        h('div', { class: 'field' }, input), error, h('button', { class: 'btn', text: t.done }));
      card.append(form, h('div', { class: 'auth-foot' }, h('span'), langButton(renderAuth)));
      root.replaceChildren(h('main', { class: 'auth' }, card));
      input.focus();
    }
  }

  function signedIn(user) {
    state.me = user;
    store.set('sj_me', user);
    if (!user.name) { auth.step = 'name'; return renderAuth(); }
    auth.step = 'phone';
    auth.national = '';
    startApp();
  }

  // ---------- the app shell ----------
  let els = {};

  function startApp() {
    els = {};
    els.status = h('div', { class: 'status', role: 'status', hidden: true });
    els.chats = h('div', { class: 'chats' });
    els.convo = h('section', { class: 'pane convo', 'aria-label': t.message });
    els.shell = h('div', { class: 'shell', 'data-view': 'list' },
      h('section', { class: 'pane list' },
        h('header', { class: 'bar' },
          h('img', { src: '/icon.svg', alt: '', width: '30', height: '30' }),
          h('h1', { text: t.chats }),
          h('button', { class: 'icon-btn', type: 'button', 'aria-label': t.newChat, title: t.newChat, onclick: openNewChat }, icon(ICONS.plus))),
        els.status,
        els.chats,
        h('footer', { class: 'list-foot' },
          avatar(state.me, true),
          h('div', { class: 'who' }, state.me.name, h('small', { text: handle(state.me) })),
          langButton(() => { const id = state.openId; startApp(); if (id) showChat(id); }),
          h('button', { type: 'button', text: t.signOut, onclick: signOut }))),
      els.convo);
    root.replaceChildren(els.shell);
    renderChatList();
    renderConvo();
    connect();
    route();
  }

  async function signOut() {
    await api('/auth/logout', {});
    store.set('sj_me', null);
    state.me = null;
    state.chats.clear();
    state.messages.clear();
    state.openId = null;
    state.outbox = [];
    store.set('sj_outbox', []);
    history.replaceState(null, '', '#/');
    renderAuth();
  }

  function setStatus() {
    if (!els.status) return;
    const text = !navigator.onLine ? t.offline : state.online ? '' : t.connecting;
    els.status.textContent = text;
    els.status.hidden = !text;
  }

  // ---------- chat list ----------
  function sortedChats() {
    return [...state.chats.values()].sort((a, b) => (b.last?.at || 0) - (a.last?.at || 0) || b.id - a.id);
  }

  function renderChatList() {
    if (!els.chats) return;
    const chats = sortedChats();
    let unreadTotal = 0;
    if (!chats.length) {
      els.chats.replaceChildren(h('div', { class: 'empty' }, config.google ? t.noChatsEmail : t.noChats, h('button', { class: 'btn', type: 'button', text: t.newChat, onclick: openNewChat })));
    } else {
      els.chats.replaceChildren(...chats.map((chat) => {
        unreadTotal += chat.unread;
        const last = chat.last;
        return h('button', { class: 'chat-row' + (chat.id === state.openId ? ' active' : ''), type: 'button', onclick: () => { location.hash = '#/c/' + chat.id; } },
          avatar(chat.other),
          h('div', { class: 'chat-main' },
            h('div', { class: 'chat-top' }, h('span', { class: 'chat-name', text: displayName(chat.other) }), last ? h('span', { class: 'chat-time', text: listTime(last.at) }) : null),
            h('div', { class: 'chat-bottom' },
              h('span', { class: 'chat-preview', text: last ? (last.from === state.me.id ? t.you : '') + last.body.replace(/\s+/g, ' ') : '' }),
              chat.unread ? h('span', { class: 'badge', text: chat.unread > 99 ? '99+' : String(chat.unread) }) : null)));
      }));
    }
    document.title = unreadTotal ? `(${unreadTotal}) Sanjal` : 'Sanjal';
  }

  async function loadChats() {
    const res = await api('/chats');
    if (!res.ok) return;
    state.chats = new Map(res.chats.map((c) => [c.id, c]));
    renderChatList();
  }

  function openNewChat() {
    const byEmail = !state.me.phone; // people who signed in with Google find each other by email
    let dial = store.get('sj_dial', '+977');
    const input = byEmail
      ? h('input', { class: 'input', type: 'email', inputmode: 'email', autocomplete: 'off', autocapitalize: 'none', placeholder: 'name@gmail.com', 'aria-label': t.email, required: true })
      : h('input', { class: 'input', type: 'tel', inputmode: 'tel', placeholder: '98XXXXXXXX', 'aria-label': t.phone, required: true });
    const error = h('div', { class: 'error', role: 'alert' });
    const dialog = h('dialog', { 'aria-labelledby': 'new-chat-title', onclose: () => dialog.remove() },
      h('form', { onsubmit: async (e) => {
        e.preventDefault();
        const res = await api('/chats', byEmail ? { email: input.value } : { phone: dial + input.value.replace(/\D/g, '').replace(/^0+/, '') });
        if (!res.ok) { error.textContent = errorText(res.error); return; }
        state.chats.set(res.chat.id, res.chat);
        dialog.close();
        location.hash = '#/c/' + res.chat.id;
        renderChatList();
      } },
        h('h2', { id: 'new-chat-title', text: t.newChat }), h('p', { text: byEmail ? t.newChatHelpEmail : t.newChatHelp }),
        h('div', { class: 'field' }, byEmail ? null : countrySelect(dial, (v) => { dial = v; }), input), error,
        h('div', { class: 'dialog-actions' },
          h('button', { class: 'btn ghost', type: 'button', text: t.cancel, onclick: () => dialog.close() }),
          h('button', { class: 'btn', text: t.open }))));
    document.body.append(dialog);
    dialog.showModal();
    input.focus();
  }

  // ---------- conversation ----------
  function route() {
    const match = location.hash.match(/^#\/c\/(\d+)$/);
    showChat(match ? Number(match[1]) : null);
  }

  function showChat(id) {
    state.openId = id && state.chats.has(id) ? id : null;
    if (id && !state.openId && state.chats.size) history.replaceState(null, '', '#/');
    if (els.shell) els.shell.dataset.view = state.openId ? 'convo' : 'list';
    renderChatList();
    renderConvo();
    if (state.openId) loadMessages(state.openId);
  }

  function bucket(chatId) {
    if (!state.messages.has(chatId)) state.messages.set(chatId, { items: [], more: false, loaded: false });
    return state.messages.get(chatId);
  }

  // Add or replace messages, matching on clientId so a pending message becomes the saved one.
  function mergeMessages(chatId, incoming) {
    const b = bucket(chatId);
    for (const msg of incoming) {
      const at = b.items.findIndex((m) => (msg.id && m.id === msg.id) || (m.clientId === msg.clientId && m.from === msg.from));
      if (at >= 0) b.items[at] = { ...b.items[at], ...msg, pending: msg.pending || false };
      else b.items.push(msg);
    }
    b.items.sort((x, y) => (x.id || Infinity) - (y.id || Infinity) || x.at - y.at);
  }

  async function loadMessages(chatId) {
    const b = bucket(chatId);
    const lastId = b.items.reduce((max, m) => Math.max(max, m.id || 0), 0);
    const res = await api(`/chats/${chatId}/messages` + (b.loaded && lastId ? `?after=${lastId}` : ''));
    if (!res.ok) return;
    mergeMessages(chatId, res.messages);
    if (!b.loaded) b.more = res.more;
    b.loaded = true;
    if (res.chat) state.chats.set(chatId, res.chat);
    if (state.openId === chatId) { renderMessages(true); markRead(); }
    renderChatList();
  }

  async function loadOlder() {
    const chatId = state.openId;
    const b = bucket(chatId);
    const first = b.items.find((m) => m.id);
    if (!first) return;
    const res = await api(`/chats/${chatId}/messages?before=${first.id}`);
    if (!res.ok) return;
    const box = els.messages;
    const fromBottom = box.scrollHeight - box.scrollTop;
    mergeMessages(chatId, res.messages);
    b.more = res.more;
    if (state.openId === chatId) { renderMessages(false); box.scrollTop = box.scrollHeight - fromBottom; }
  }

  function renderConvo() {
    if (!els.convo) return;
    const chat = state.chats.get(state.openId);
    if (!chat) {
      els.messages = null;
      els.convo.replaceChildren(h('div', { class: 'placeholder', text: t.pick }));
      return;
    }
    els.messages = h('div', { class: 'messages', role: 'log', 'aria-live': 'polite' });
    const input = h('textarea', { rows: '1', placeholder: t.message, 'aria-label': t.message, maxlength: '4000', enterkeyhint: 'send' });
    const sendBtn = h('button', { class: 'send', 'aria-label': t.send, title: t.send, disabled: true }, icon(ICONS.send));
    const resize = () => { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight + 2, 140) + 'px'; sendBtn.disabled = !input.value.trim(); };
    const draftKey = 'sj_draft_' + chat.id;
    input.value = store.get(draftKey, '');
    const submit = () => {
      const body = input.value.trim();
      if (!body) return;
      input.value = '';
      store.set(draftKey, '');
      resize();
      sendMessage(chat.id, body);
      input.focus();
    };
    input.addEventListener('input', () => { resize(); store.set(draftKey, input.value); });
    input.addEventListener('keydown', (e) => {
      // Enter sends on a keyboard; on touch screens Enter makes a new line and the button sends.
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !matchMedia('(pointer: coarse)').matches) { e.preventDefault(); submit(); }
    });
    els.convo.replaceChildren(
      h('header', { class: 'bar' },
        h('button', { class: 'icon-btn back', type: 'button', 'aria-label': t.back, onclick: () => { location.hash = '#/'; } }, icon(ICONS.back)),
        avatar(chat.other, true),
        h('h2', {}, displayName(chat.other), chat.other.name ? h('div', { class: 'sub', text: handle(chat.other) }) : null)),
      els.messages,
      h('form', { class: 'composer', onsubmit: (e) => { e.preventDefault(); submit(); } }, input, sendBtn));
    renderMessages(true);
    resize();
    if (!matchMedia('(pointer: coarse)').matches) input.focus();
  }

  function renderMessages(stickToBottom, animateLast) {
    const box = els.messages;
    const chat = state.chats.get(state.openId);
    if (!box || !chat) return;
    const b = bucket(chat.id);
    const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    const nodes = [];
    if (b.more) nodes.push(h('button', { class: 'link older', type: 'button', text: t.older, onclick: loadOlder }));
    if (b.loaded && !b.items.length) nodes.push(h('div', { class: 'placeholder', text: t.sayHello }));
    let prev = null;
    b.items.forEach((msg, i) => {
      if (!prev || dayKey(prev.at) !== dayKey(msg.at)) nodes.push(h('div', { class: 'day', text: dayLabel(msg.at) }));
      const mine = msg.from === state.me.id;
      const meta = h('span', { class: 'meta' }, timeOf(msg.at));
      if (mine) {
        if (msg.pending) meta.append(icon(ICONS.clock));
        else if (msg.id <= chat.otherRead) meta.append(icon(ICONS.ticks, 'seen'));
        else meta.append(icon(ICONS.tick));
      }
      const gap = prev && prev.from !== msg.from && dayKey(prev.at) === dayKey(msg.at);
      const last = i === b.items.length - 1;
      nodes.push(h('div', { class: 'msg' + (mine ? ' mine' : '') + (gap ? ' gap' : '') + (last && animateLast ? ' new' : '') }, msg.body, meta));
      prev = msg;
    });
    box.replaceChildren(...nodes);
    if (stickToBottom || nearBottom) box.scrollTop = box.scrollHeight;
  }

  // ---------- sending ----------
  function sendMessage(chatId, body) {
    const msg = { chatId, from: state.me.id, body, clientId: newClientId(), at: Date.now(), pending: true };
    state.outbox.push(msg);
    store.set('sj_outbox', state.outbox);
    mergeMessages(chatId, [msg]);
    const chat = state.chats.get(chatId);
    if (chat) chat.last = msg;
    renderMessages(true, true);
    renderChatList();
    flushOutbox();
  }

  let flushing = false;
  let flushTimer = 0;
  async function flushOutbox() {
    if (flushing || !state.me) return;
    flushing = true;
    while (state.outbox.length) {
      const msg = state.outbox[0];
      const res = await api(`/chats/${msg.chatId}/messages`, { body: msg.body, clientId: msg.clientId });
      if (!res.ok && (res.error === 'network' || res.error === 'server_error' || res.error === 'other')) {
        clearTimeout(flushTimer);
        flushTimer = setTimeout(flushOutbox, 5000); // try again shortly
        break;
      }
      state.outbox.shift();
      store.set('sj_outbox', state.outbox);
      if (res.ok) applyMessage(res.message);
    }
    flushing = false;
  }

  function applyMessage(message, sender) {
    mergeMessages(message.chatId, [message]);
    const chat = state.chats.get(message.chatId);
    if (!chat) { loadChats(); return; } // a chat we have not seen yet
    if (sender && sender.id !== state.me.id) chat.other = { ...chat.other, ...sender };
    if (!chat.last || !chat.last.id || message.id >= chat.last.id) chat.last = message;
    const viewing = state.openId === message.chatId && document.visibilityState === 'visible';
    if (message.from !== state.me.id && message.id > chat.myRead && !viewing) {
      chat.unread = bucket(chat.id).items.filter((m) => m.id > chat.myRead && m.from !== state.me.id).length || chat.unread + 1;
    }
    if (state.openId === message.chatId) { renderMessages(message.from === state.me.id, true); markRead(); }
    renderChatList();
  }

  function markRead() {
    const chat = state.chats.get(state.openId);
    if (!chat || document.visibilityState !== 'visible') return;
    const top = bucket(chat.id).items.reduce((max, m) => (m.from !== state.me.id && m.id > max ? m.id : max), 0);
    if (top <= chat.myRead) return;
    chat.myRead = top;
    chat.unread = 0;
    renderChatList();
    api(`/chats/${chat.id}/read`, { upTo: top });
  }

  // ---------- live connection ----------
  let socket = null;
  let retry = 0;
  let retryTimer = 0;
  let pingTimer = 0;

  function closeSocket() {
    clearTimeout(retryTimer);
    clearInterval(pingTimer);
    if (socket) { socket.onclose = null; socket.close(); socket = null; }
    state.online = false;
  }

  function connect() {
    closeSocket();
    if (!state.me) return;
    setStatus();
    const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/api/live');
    socket = ws;
    ws.onopen = () => {
      retry = 0;
      state.online = true;
      setStatus();
      // Catch up on anything missed while disconnected, then send anything waiting.
      loadChats().then(() => { if (state.openId) loadMessages(state.openId); else route(); });
      flushOutbox();
      pingTimer = setInterval(() => { if (ws.readyState === 1) ws.send('ping'); }, 25000);
    };
    ws.onmessage = (e) => {
      if (e.data === 'pong') return;
      let event;
      try { event = JSON.parse(e.data); } catch { return; }
      if (event.type === 'message') applyMessage(event.message, event.sender);
      if (event.type === 'read') {
        const chat = state.chats.get(event.chatId);
        if (!chat) return;
        if (event.userId === state.me.id) { chat.myRead = Math.max(chat.myRead, event.upTo); chat.unread = 0; renderChatList(); }
        else { chat.otherRead = Math.max(chat.otherRead, event.upTo); if (state.openId === chat.id) renderMessages(false); }
      }
    };
    ws.onclose = () => {
      if (socket !== ws) return;
      clearInterval(pingTimer);
      state.online = false;
      setStatus();
      retryTimer = setTimeout(connect, Math.min(15000, 1000 * 2 ** retry++));
    };
  }

  addEventListener('hashchange', () => { if (state.me && els.shell) route(); });
  addEventListener('online', () => { setStatus(); flushOutbox(); if (state.me && !state.online) { retry = 0; connect(); } });
  addEventListener('offline', setStatus);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !state.me) return;
    if (!state.online) { retry = 0; connect(); } else markRead();
  });

  // ---------- start ----------
  if ('serviceWorker' in navigator) {
    addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => { /* app still works without it */ }));
  }
  document.documentElement.lang = lang;
  (async () => {
    // Coming back from Google: the signed token is in the address after the #.
    const back = new URLSearchParams(location.hash.slice(1));
    if (back.has('id_token') || back.has('error')) {
      history.replaceState(null, '', location.pathname);
      if (back.has('id_token')) {
        const res = await api('/auth/google', { token: back.get('id_token') });
        if (!res.ok) auth.error = errorText(res.error);
      } else if (back.get('error') !== 'access_denied') {
        auth.error = errorText('google_failed');
      }
    }
    const [me, conf] = await Promise.all([api('/me'), api('/config')]);
    if (conf.ok) { config = { google: conf.google, phone: conf.phone }; store.set('sj_config', config); }
    else config = store.get('sj_config', config);
    if (me.ok) store.set('sj_me', me.user || null);
    const user = me.ok ? me.user : store.get('sj_me', null); // no connection: open with the last known sign-in
    if (user) signedIn(user);
    else renderAuth();
  })();
})();
