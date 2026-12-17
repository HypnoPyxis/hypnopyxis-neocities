function readPreferences(storage, effects) {
  let saved = {};
  try { saved = JSON.parse(storage.read('localStorage', 'hypno.preferences.v1')) || {}; } catch { /* Usar valores iniciales. */ }
  return {
    motion: typeof saved.motion === 'boolean' ? saved.motion : effects.motionEnabledByDefault,
    sound: effects.soundAvailable && (typeof saved.sound === 'boolean' ? saved.sound : effects.soundEnabledByDefault),
    volume: typeof saved.volume === 'number' && Number.isFinite(saved.volume) ? Math.max(0, Math.min(1, saved.volume)) : effects.volume
  };
}

function initialize() {
  const $ = selector => document.querySelector(selector);
  const { effects, assets } = JSON.parse($('#app-options').textContent);
  const exitUrl = JSON.parse($('#exit-url').textContent);
  const body = document.body;
  const screens = { gate: $('#gate'), intro: $('#intro'), profile: $('#profile'), neutral: $('#neutral') };
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const mobileQuery = window.matchMedia('(max-width: 1000px)');
  const characters = [...document.querySelectorAll('.character')];
  const navigation = $('#section-nav');
  const navLinks = [...document.querySelectorAll('[data-section]')];
  const profileSections = [...document.querySelectorAll('.profile-section')];
  let layoutFrame = 0;
  let requestedSection = null;
  const storage = {
    read(kind, key) { try { return window[kind].getItem(key); } catch { return null; } },
    write(kind, key, value) { try { window[kind].setItem(key, value); } catch { /* La lectura sigue funcionando. */ } }
  };
  const preferences = readPreferences(storage, effects);
  let accepted = false;
  let state = 'default';
  let activeCharacters = false;
  let audio;
  let soundFailed = false;
  let soundAttempt = 0;
  let introStartedAt = 0;
  const introSound = $('#intro-sound');
  const introNote = $('#intro-note');
  const transitionNote = introNote.textContent;
  let timers = [];
  const moving = () => preferences.motion && !motionQuery.matches;
  const save = () => storage.write('localStorage', 'hypno.preferences.v1', JSON.stringify(preferences));
  const clearTimers = () => { timers.forEach(window.clearTimeout); timers = []; };
  const stopSound = () => {
    soundAttempt++;
    setSoundBlocked(false);
    if (audio) { audio.pause(); try { audio.currentTime = 0; } catch { /* Audio no decodificado. */ } }
  };

  function setSoundBlocked(blocked) {
    if (!introSound) return;
    const restoreFocus = !blocked && document.activeElement === introSound;
    introSound.hidden = !blocked;
    $('#state-label').hidden = blocked;
    introNote.textContent = blocked ? introSound.dataset.blockedMessage : transitionNote;
    if (restoreFocus) $('#intro-title').focus({ preventScroll: true });
    scheduleLayout();
  }

  function setCurrentSection(id) {
    for (const link of navLinks) {
      if (link.dataset.section === id) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }

  function updateHeaderLayout() {
    const headerHeight = $('.site-header').getBoundingClientRect().height;
    document.documentElement.style.setProperty('--sticky-header-height', `${headerHeight}px`);
    if (navigation && !screens.profile.hidden) {
      document.documentElement.style.setProperty('--bottom-nav-height', `${navigation.getBoundingClientRect().height}px`);
    }
    return headerHeight;
  }

  function positionCharacter(character, pose, origin) {
    const side = character.querySelector('[data-character]').dataset.character;
    const slot = $(`[data-character-slot="${pose}-${side}"]`).getBoundingClientRect();
    const values = { left: slot.left - origin.left, top: slot.top - origin.top, width: slot.width, height: slot.height };
    for (const [key, value] of Object.entries(values)) {
      const property = `--pose-${key}`, next = `${value.toFixed(2)}px`;
      if (character.style.getPropertyValue(property) !== next) character.style.setProperty(property, next);
    }
    if (!character.dataset.positioned) {
      // Aplicar la pose sin transición antes de permitir movimientos posteriores.
      // Un rAF puede habilitarla antes de pintar y animar desde tamaño cero.
      character.getBoundingClientRect();
      character.dataset.positioned = 'true';
    }
  }

  function positionCharacters() {
    if (!mobileQuery.matches || state === 'default' || body.dataset.neutral === 'true') return;
    const origin = $('.universe').getBoundingClientRect();
    const pose = state === 'transitioning' ? 'intro' : 'profile';
    for (const character of characters) positionCharacter(character, pose, origin);
  }

  function updateActiveSection(headerHeight) {
    if (state !== 'hypnotized' || screens.profile.hidden || !profileSections.length) return;
    let current = profileSections[0].id;
    for (const section of profileSections) if (section.getBoundingClientRect().top <= headerHeight + 32) current = section.id;
    setCurrentSection(requestedSection || current);
  }

  function updateLayout() {
    const headerHeight = updateHeaderLayout();
    positionCharacters();
    updateActiveSection(headerHeight);
  }

  function scheduleLayout() {
    if (layoutFrame) return;
    layoutFrame = window.requestAnimationFrame(() => { layoutFrame = 0; updateLayout(); });
  }

  function updateCharacters() {
    for (const image of document.querySelectorAll('[data-character]')) {
      const media = assets[image.dataset.character];
      const still = (activeCharacters ? media.activeStill : media.defaultStill) || media.defaultStill || media.fallback;
      const animated = activeCharacters ? media.active : media.default;
      const source = accepted && moving() && animated ? animated : still;
      image.dataset.staticFallback = still;
      if (image.getAttribute('src') !== source) image.setAttribute('src', source);
    }
  }

  function bindImageFallback(image) {
    const loaded = () => {
      image.style.visibility = '';
      if (image.dataset.character && image.naturalHeight) {
        const ratio = image.naturalWidth / image.naturalHeight;
        for (const slot of document.querySelectorAll(`[data-character-slot$="-${image.dataset.character}"]`)) {
          slot.style.setProperty('--media-ratio', ratio);
        }
        scheduleLayout();
      }
    };
    image.addEventListener('load', loaded);
    const fallback = () => {
      const current = image.getAttribute('src');
      const still = image.dataset.staticFallback;
      const next = still && current !== still && current !== image.dataset.fallback ? still : image.dataset.fallback;
      if (current !== next) image.src = next;
      else image.style.visibility = 'hidden';
    };
    image.addEventListener('error', fallback);
    if (image.complete) image.naturalWidth === 0 ? fallback() : loaded();
  }

  document.querySelectorAll('img[data-fallback]').forEach(bindImageFallback);

  function syncControls() {
    body.dataset.motion = moving() ? 'on' : 'off';
    for (const id of ['entry-motion-status', 'profile-motion-status']) {
      $(`#${id}`).hidden = !motionQuery.matches;
    }
    for (const id of ['entry-motion', 'profile-motion']) {
      $( `#${id}` ).checked = moving();
      $( `#${id}` ).disabled = motionQuery.matches;
    }
    for (const id of ['entry-sound', 'profile-sound']) {
      const control = $(`#${id}`);
      if (!control) continue;
      control.checked = preferences.sound && Boolean(assets.sound) && !soundFailed;
      control.disabled = !assets.sound || soundFailed;
    }
    if ($('#volume')) {
      $('#volume').value = preferences.volume;
      $('#volume').disabled = !assets.sound || soundFailed;
    }
    if (audio) audio.volume = preferences.volume;
    updateCharacters();
  }

  function playSound() {
    if (!effects.soundAvailable || !assets.sound || !preferences.sound || !moving() || soundFailed) return;
    const attempt = ++soundAttempt;
    const failed = error => {
      if (attempt !== soundAttempt) return;
      stopSound();
      if (error?.name === 'NotAllowedError' && state === 'transitioning') setSoundBlocked(true);
    };
    try {
      if (!audio) {
        audio = new Audio(assets.sound);
        audio.preload = 'none';
        audio.addEventListener('error', () => { soundFailed = true; stopSound(); syncControls(); });
      }
      audio.volume = preferences.volume;
      if (state === 'transitioning') audio.currentTime = Math.max(0, (performance.now() - introStartedAt) / 1000);
      const play = audio.play();
      if (play) play.then(() => { if (attempt === soundAttempt) setSoundBlocked(false); }, failed);
    } catch (error) { failed(error); }
  }

  function show(screen, focusTarget) {
    $('.skip-link').setAttribute('href', `#${{ gate: 'gate-title', intro: 'intro-title', profile: 'profile', neutral: 'neutral-title' }[screen]}`);
    screens.gate.classList.remove('leaving');
    screens.gate.inert = false;
    screens.intro.classList.remove('ending');
    for (const [name, element] of Object.entries(screens)) element.hidden = name !== screen;
    body.dataset.neutral = screen === 'neutral' ? 'true' : 'false';
    if (focusTarget) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      $(focusTarget).focus({ preventScroll: true });
    }
    updateLayout();
  }

  function reveal(focus = true) {
    clearTimers();
    stopSound();
    state = 'hypnotized';
    activeCharacters = true;
    body.dataset.state = state;
    delete body.dataset.introPhase;
    $('#state-label').textContent = $('#active-label').textContent;
    show('profile', focus ? '#profile' : null);
    syncControls();
  }

  function startEntry({ fromGate = false } = {}) {
    if (!moving()) { reveal(fromGate); return; }
    // Solo alternativas estáticas permitidas; nunca bloquear la entrada por su carga.
    for (const side of ['left', 'right']) {
      if (assets[side].activeStill) {
        const preview = new Image();
        preview.decoding = 'async';
        preview.src = assets[side].activeStill;
      }
    }
    state = 'transitioning';
    introStartedAt = performance.now();
    body.dataset.state = state;
    body.dataset.introPhase = 'expanded';
    syncControls();
    show('intro', '#intro-title');
    if (fromGate) {
      screens.gate.classList.add('leaving');
      screens.gate.inert = true;
      screens.gate.hidden = false;
      timers.push(window.setTimeout(() => { screens.gate.hidden = true; screens.gate.classList.remove('leaving'); screens.gate.inert = false; }, 240));
    }
    playSound();
    timers.push(
      window.setTimeout(() => { activeCharacters = true; updateCharacters(); }, effects.durationMs * 0.5),
      window.setTimeout(() => { body.dataset.introPhase = 'docking'; }, effects.durationMs - effects.dockDurationMs),
      window.setTimeout(() => screens.intro.classList.add('ending'), effects.durationMs - 300),
      window.setTimeout(reveal, effects.durationMs)
    );
  }

  function enter() {
    if (!$('#age-confirm').checked || state !== 'default') return;
    accepted = true;
    storage.write('sessionStorage', 'hypno.accepted.v1', '1');
    save();
    startEntry({ fromGate: true });
  }

  function bindEntryEvents() {
    const ageConfirmation = $('#age-confirm');
    const enterButton = $('#enter');
    const syncConfirmation = () => { enterButton.disabled = !ageConfirmation.checked; };
    ageConfirmation.addEventListener('input', syncConfirmation);
    ageConfirmation.addEventListener('change', syncConfirmation);
    // Browsers may restore form controls after pageshow without firing change.
    window.addEventListener('pageshow', () => window.setTimeout(syncConfirmation, 0));
    syncConfirmation();
    $('#entry-form').addEventListener('submit', event => { event.preventDefault(); enter(); });
    $('#skip-intro').addEventListener('click', () => reveal());
    introSound?.addEventListener('click', () => { if (state === 'transitioning') playSound(); });
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && state === 'transitioning') reveal(); });
    $('#exit').addEventListener('click', () => {
      stopSound();
      if (exitUrl) window.location.assign(exitUrl);
      else show('neutral', '#neutral-title');
    });
    $('#return').addEventListener('click', () => show('gate', '#gate-title'));
  }

  function bindPreferenceEvents() {
    for (const id of ['entry-motion', 'profile-motion']) {
      $(`#${id}`).addEventListener('change', event => {
        preferences.motion = event.target.checked;
        save();
        if (!moving()) stopSound();
        if (!moving() && state === 'transitioning') reveal();
        syncControls();
      });
    }
    for (const id of ['entry-sound', 'profile-sound']) {
      $(`#${id}`)?.addEventListener('change', event => {
        preferences.sound = event.target.checked;
        save();
        if (!preferences.sound) stopSound();
        else if (accepted) playSound();
        syncControls();
      });
    }
    $('#volume')?.addEventListener('input', event => { preferences.volume = Number(event.target.value); save(); syncControls(); });
    motionQuery.addEventListener('change', () => {
      if (!moving()) stopSound();
      if (!moving() && state === 'transitioning') reveal();
      syncControls();
    });
  }

  function bindNavigationEvents() {
    for (const link of navLinks) {
      link.addEventListener('click', () => {
        requestedSection = link.dataset.section;
        setCurrentSection(link.dataset.section);
        window.requestAnimationFrame(() => document.getElementById(link.dataset.section)?.focus({ preventScroll: true }));
      });
    }
    for (const event of ['wheel', 'touchmove']) window.addEventListener(event, () => { requestedSection = null; }, { passive: true });
    document.addEventListener('keydown', event => {
      if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(event.key)) requestedSection = null;
    });
    window.addEventListener('hashchange', () => {
      const id = window.location.hash.slice(1);
      requestedSection = profileSections.some(section => section.id === id) ? id : null;
      scheduleLayout();
    });
  }

  function bindLayoutEvents() {
    window.addEventListener('scroll', scheduleLayout, { passive: true });
    window.addEventListener('resize', () => {
      for (const character of characters) delete character.dataset.positioned;
      scheduleLayout();
    });
    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(scheduleLayout);
      [$('.site-header'), $('.profile-heading'), $('.intro-stage'), navigation].filter(Boolean).forEach(element => observer.observe(element));
    }
  }

  bindEntryEvents();
  bindPreferenceEvents();
  bindNavigationEvents();
  bindLayoutEvents();
  // La lectura estática conserva el aviso si falla cualquier parte de la inicialización.
  syncControls();
  if (storage.read('sessionStorage', 'hypno.accepted.v1') === '1') { accepted = true; startEntry(); }
  else show('gate');
  window.hypnoReady = true;
  window.clearTimeout(window.hypnoBootTimeout);
  document.documentElement.classList.add('js');
}

try { initialize(); }
catch {
  window.clearTimeout(window.hypnoBootTimeout);
  document.documentElement.classList.remove('js');
  for (const id of ['gate', 'profile']) document.getElementById(id).hidden = false;
  for (const id of ['intro', 'neutral']) document.getElementById(id).hidden = true;
  document.body.dataset.state = 'default';
  document.body.dataset.motion = 'off';
}
