(function (root) {
  'use strict';

  var Logic = root.GameLogic;
  var Render = root.GameRender;
  var Audio = root.GameAudio;
  var I18N = root.I18N;
  var Icons = root.GameIcons;
  var Onboarding = root.Onboarding;


  // DOM references
  var stageWrap = document.getElementById('stage-wrap');
  var canvas = document.getElementById('game-canvas');
  var hudEl = document.getElementById('hud');
  var feedbackToastEl = document.getElementById('feedback-toast');
  var hintTextEl = document.getElementById('hint-text');
  var inventoryTitleEl = document.getElementById('inventory-title');
  var inventorySlotsEl = document.getElementById('inventory-slots');

  var btnHelp = document.getElementById('btn-help');
  var btnMute = document.getElementById('btn-mute');

  var screenTitle = document.getElementById('screen-title');
  var screenTutorial = document.getElementById('screen-tutorial');
  var screenResults = document.getElementById('screen-results');

  var btnStart = document.getElementById('btn-start');
  var btnHowToPlay = document.getElementById('btn-how-to-play');
  var btnTutorialClose = document.getElementById('btn-tutorial-close');
  var btnTutorialReplay = document.getElementById('btn-tutorial-replay');
  var btnPlayAgain = document.getElementById('btn-play-again');
  var btnToTitle = document.getElementById('btn-to-title');
  var coach = document.getElementById('coach');
  var coachText = document.getElementById('coach-text');
  var coachDots = document.getElementById('coach-dots');
  var coachDirection = document.getElementById('coach-direction');
  var coachHighlight = document.getElementById('coach-highlight');
  var coachAnnouncement = document.getElementById('coach-announcement');
  var btnCoachOk = document.getElementById('btn-coach-ok');
  var btnCoachSkip = document.getElementById('btn-coach-skip');
  var coachTexts = I18N.onboarding;
  var prankSpots = Object.values(Logic.HOTSPOTS).filter(spot => spot.kind === 'prank_target');

  var itemArt = { superglue: 'superglue', broom: 'broom', trash_bag: 'trash_bag',
    husks: 'husks_dustpan', banana_peel: 'banana_peel' };
  var mapEl = document.getElementById('floor-map');
  var statsEl = document.getElementById('show-stats');
  var hudTime = document.getElementById('hud-time');
  var hudPranks = document.getElementById('hud-pranks');
  var hudWarnings = document.getElementById('hud-warnings');
  var hudRating = document.getElementById('hud-rating');
  var hudTimeVal = null;
  var hudPranksVal = null;
  var hudWarningsVal = null;
  var hudRatingVal = null;
  var mapCells = [];
  var mapActorsEl = null;
  var playerPortraitEl = null;
  var playerHidingEl = null;
  var neighbourPortraitEl = null;
  var neighbourImgEl = null;
  var neighbourActivityEl = null;
  var lastNeighbourActivity = '';
  var lastNeighbourAngry = null;
  var lastStripState = null;
  var portraitsPositioned = false;
  var mapKey = '';
  var statKey = '';
  var ready = false;

  // Runtime state
  var state = Logic.createInitialState('title');
  var renderer = new Render.Renderer(canvas);
  var speedMultiplier = parseSpeedFromUrl();
  var tutorialOpen = false;
  var onboardingPreference = Onboarding.createPreference(() => root.localStorage);
  var onboarding = { current: null };
  var replayConfirm = {};
  var loggedFrameErrors = {};

  var feedbackTimeout = null;
  var featuredToastUntil = 0;
  var lastInventoryKey = '';
  var lastHintText = '';
  var pendingWaiter = null;

  function parseSpeedFromUrl() {
    try {
      var params = new URLSearchParams(root.location.search || '');
      var raw = params.get('speed');
      if (raw !== null) {
        var val = parseFloat(raw);
        if (isFinite(val) && val > 0) {
          return Math.max(0.1, Math.min(25, val));
        }
      }
    } catch (err) {
      // Ignore malformed URLs
    }
    return 1;
  }

  function mountChip(chipEl, iconName) {
    chipEl.innerHTML = '';
    if (iconName) {
      chipEl.appendChild(Icons.createIcon(iconName, 'ui-icon-dense'));
    }
    var val = document.createElement('span');
    val.className = 'hud-chip-val';
    chipEl.appendChild(val);
    return val;
  }

  function populateI18nText() {
    document.title = I18N.showTitle + ' — ' + I18N.episodeLabel;

    document.getElementById('title-on-air').textContent = I18N.onAir;
    document.getElementById('title-episode-label').textContent = I18N.episodeLabel;
    document.getElementById('title-show').textContent = I18N.showTitle;
    document.getElementById('title-slogan').textContent = I18N.slogan;
    document.getElementById('title-episode-name').textContent = I18N.episodeTitle;
    document.getElementById('title-rules-note').textContent = I18N.rulesNote;

    btnStart.textContent = I18N.buttons.start;
    btnHowToPlay.textContent = I18N.buttons.howToPlay;
    btnTutorialClose.textContent = I18N.buttons.understood;
    btnTutorialReplay.textContent = coachTexts.replay;
    buildReplayConfirm();
    btnCoachOk.textContent = coachTexts.acknowledge;
    btnCoachSkip.textContent = coachTexts.skip;
    coachDirection.appendChild(Icons.createIcon('act_walk'));
    for (var step = 0; step < Onboarding.LAST_STEP; step++) {
      coachDots.appendChild(document.createElement('span'));
    }
    btnPlayAgain.textContent = I18N.buttons.playAgain;
    btnToTitle.textContent = I18N.buttons.toTitle;

    document.getElementById('tutorial-title').textContent = I18N.tutorial.title;
    var stepsEl = document.getElementById('tutorial-steps');
    stepsEl.innerHTML = '';
    for (var i = 0; i < I18N.tutorial.steps.length; i++) {
      var li = document.createElement('li');
      li.textContent = I18N.tutorial.steps[i];
      stepsEl.appendChild(li);
    }

    inventoryTitleEl.textContent = I18N.inventoryTitle;
    document.getElementById('results-rating-label').textContent = I18N.results.statRating;
    document.getElementById('results-threshold-note').textContent = I18N.results.winThresholdNote;
    document.getElementById('stat-pranks-label').textContent = I18N.results.statPranks;
    document.getElementById('stat-warnings-label').textContent = I18N.results.statWarnings;
    document.getElementById('stat-combos-label').textContent = I18N.results.statCombos;

    document.getElementById('loading-label').textContent = I18N.loading;
    inventoryTitleEl.parentElement.setAttribute('aria-label', I18N.inventoryTitle);
    btnHelp.innerHTML = Icons.svgString('help');
    btnHelp.setAttribute('aria-label', I18N.buttons.help);
    btnHelp.title = I18N.buttons.help;
    hudTimeVal = mountChip(hudTime, 'timer');
    hudPranksVal = mountChip(hudPranks, 'prank');
    hudWarningsVal = mountChip(hudWarnings, 'warning');
    hudRatingVal = mountChip(hudRating, null);
    hudTime.title = I18N.timerLabel;
    hudPranks.title = I18N.pranksLabel;
    hudWarnings.title = I18N.warningsLabel;
    hudRating.title = I18N.ratingLabel;
    buildMap();

    updateMuteButton();
  }

  function updateMuteButton() {
    var muted = Audio.isMuted();
    btnMute.innerHTML = Icons.svgString(muted ? 'sound_off' : 'sound_on');
    btnMute.setAttribute('aria-label', muted ? I18N.buttons.mute : I18N.buttons.unmute);
    btnMute.title = muted ? I18N.buttons.mute : I18N.buttons.unmute;
    btnMute.classList.toggle('is-muted', muted);
    btnMute.setAttribute('aria-pressed', muted ? 'true' : 'false');
  }

  function updateStageScale() {
    var portrait = root.innerHeight >= root.innerWidth;
    stageWrap.classList.toggle('portrait', portrait);
    renderer.resize(portrait);
    positionPortraits(true);
  }

  function buildMap() {
    mapEl.innerHTML = '';
    mapCells = [];
    mapEl.setAttribute('aria-label', I18N.mapLabel);

    var cardsWrap = document.createElement('div');
    cardsWrap.className = 'map-cards';

    Logic.ZONES.forEach(function (zone, index) {
      var cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'map-cell';
      if (zone.id === 'hallway') cell.id = 'map-hallway';
      if (index < Logic.ZONES.length - 1) cell.classList.add('has-door');
      cell.dataset.room = zone.id;

      var slot = document.createElement('span');
      slot.className = 'map-portrait-slot';
      slot.setAttribute('aria-hidden', 'true');

      var footer = document.createElement('span');
      footer.className = 'map-footer';

      var icon = document.createElement('span');
      icon.className = 'map-room-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.appendChild(Icons.createIcon(Icons.ROOM_ICON_KEYS[zone.id], 'ui-icon-dense'));

      var name = document.createElement('span');
      name.className = 'map-name';
      name.textContent = I18N.mapRooms[index];
      footer.append(icon, name);

      var trapBadge = document.createElement('span');
      trapBadge.className = 'map-trap-badge';
      trapBadge.hidden = true;
      trapBadge.title = I18N.mapArmed;
      trapBadge.setAttribute('aria-hidden', 'true');
      trapBadge.appendChild(Icons.createIcon('trap_armed', 'ui-icon-dense'));

      cell.append(slot, footer, trapBadge);
      cell.addEventListener('click', function () {
        if (tutorialOpen) return;
        if (root.FloorMap.walkToRoom(Logic, state, zone.id)) {
          cancelPendingWaiter('user_input');
          processEvents({ type: 'room_order' });
        }
      });
      cardsWrap.appendChild(cell);
      mapCells.push({ cell: cell, slot: slot, trapBadge: trapBadge });
    });

    mapActorsEl = document.createElement('div');
    mapActorsEl.className = 'map-actors';
    mapActorsEl.setAttribute('aria-hidden', 'true');

    playerPortraitEl = document.createElement('div');
    playerPortraitEl.id = 'map-portrait-player';
    playerPortraitEl.className = 'map-portrait map-portrait-player no-anim';
    playerPortraitEl.title = I18N.mapPlayer;
    var playerFrame = document.createElement('span');
    playerFrame.className = 'map-portrait-frame';
    var playerImg = document.createElement('img');
    playerImg.className = 'map-portrait-img';
    playerImg.src = root.ASSETS.chars.tima.head_neutral;
    playerImg.alt = '';
    playerFrame.appendChild(playerImg);
    playerHidingEl = document.createElement('span');
    playerHidingEl.className = 'map-portrait-badge map-portrait-hiding';
    playerHidingEl.hidden = true;
    playerHidingEl.appendChild(Icons.createIcon('hiding', 'ui-icon-dense'));
    playerPortraitEl.append(playerFrame, playerHidingEl);

    neighbourPortraitEl = document.createElement('div');
    neighbourPortraitEl.id = 'map-portrait-neighbour';
    neighbourPortraitEl.className = 'map-portrait map-portrait-neighbour no-anim';
    neighbourPortraitEl.title = I18N.mapNeighbour;
    var neighbourFrame = document.createElement('span');
    neighbourFrame.className = 'map-portrait-frame';
    neighbourImgEl = document.createElement('img');
    neighbourImgEl.className = 'map-portrait-img';
    neighbourImgEl.src = root.ASSETS.chars.zhora.head_neutral;
    neighbourImgEl.alt = '';
    neighbourFrame.appendChild(neighbourImgEl);
    neighbourActivityEl = document.createElement('span');
    neighbourActivityEl.className = 'map-portrait-badge map-portrait-activity';
    neighbourPortraitEl.append(neighbourFrame, neighbourActivityEl);

    mapActorsEl.append(playerPortraitEl, neighbourPortraitEl);
    mapEl.append(cardsWrap, mapActorsEl);

    if (typeof root.ResizeObserver === 'function') {
      var ro = new root.ResizeObserver(function () {
        positionPortraits(true);
      });
      ro.observe(mapEl);
    }
  }

  function positionPortraits(instant) {
    if (!lastStripState || !playerPortraitEl || !neighbourPortraitEl) return;
    var containerRect = mapEl.getBoundingClientRect();
    if (!containerRect.width || !containerRect.height) {
      portraitsPositioned = false;
      return;
    }
    // Portraits live in the padding box; the measured rect is the border box.
    var originX = containerRect.left + mapEl.clientLeft;
    var originY = containerRect.top + mapEl.clientTop;
    var slotRects = mapCells.map(function (row) { return row.slot.getBoundingClientRect(); });
    var size = playerPortraitEl.offsetWidth || 36;
    var pairGap = parseFloat(root.getComputedStyle(mapEl).getPropertyValue('--map-portrait-gap'));
    if (!isFinite(pairGap)) pairGap = 4;
    var pos = root.FloorMap.computePortraitPositions(
      slotRects,
      { left: originX, top: originY },
      lastStripState.playerRoomIndex,
      lastStripState.neighbourRoomIndex,
      size,
      pairGap
    );

    var snap = instant || !portraitsPositioned;
    if (snap) {
      playerPortraitEl.classList.add('no-anim');
      neighbourPortraitEl.classList.add('no-anim');
    }
    if (pos.player) {
      playerPortraitEl.style.transform = 'translate3d(' + pos.player.x + 'px, ' + pos.player.y + 'px, 0)';
    }
    if (pos.neighbour) {
      neighbourPortraitEl.style.transform = 'translate3d(' + pos.neighbour.x + 'px, ' + pos.neighbour.y + 'px, 0)';
    }
    if (snap) {
      void mapEl.offsetWidth;
      playerPortraitEl.classList.remove('no-anim');
      neighbourPortraitEl.classList.remove('no-anim');
      portraitsPositioned = true;
    }
  }

  function updateStatus() {
    var seconds = Math.ceil(state.timeLeft);
    var pranks = Logic.countTriggeredPranks(state);
    var key = [seconds, pranks, state.warnings, state.rating].join('/');
    if (key !== statKey) {
      statKey = key;
      hudTimeVal.textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
      hudPranksVal.textContent = pranks + '/' + Logic.PRANK_IDS.length;
      hudWarningsVal.textContent = state.warnings + '/' + state.maxWarnings;
      hudRatingVal.textContent = Math.round(state.rating) + '%';
      hudRating.classList.toggle('is-empty', state.rating === 0);
      hudRating.style.setProperty('--rating', state.rating + '%');
    }

    var strip = root.FloorMap.computeRoomStripState(Logic, state);
    var armedKey = Logic.PRANK_IDS.map(function (id) { return state.pranks[id].status; }).join('/');
    key = [
      strip.neighbourZone,
      strip.playerZone,
      strip.playerHidden ? 1 : 0,
      strip.neighbourStatus,
      strip.neighbourAngry ? 1 : 0,
      armedKey,
      strip.danger ? 1 : 0
    ].join('/');
    if (key === mapKey) return;
    mapKey = key;
    lastStripState = strip;

    playerPortraitEl.classList.toggle('is-hidden', strip.playerHidden);
    playerHidingEl.hidden = !strip.playerHidden;

    if (lastNeighbourAngry !== strip.neighbourAngry) {
      lastNeighbourAngry = strip.neighbourAngry;
      neighbourImgEl.src = strip.neighbourAngry
        ? root.ASSETS.chars.zhora.head_angry
        : root.ASSETS.chars.zhora.head_neutral;
      neighbourPortraitEl.classList.toggle('is-angry', strip.neighbourAngry);
    }

    var actIconKey = Icons.ACTIVITY_ICON_KEYS[strip.neighbourStatus] || 'act_walk';
    if (lastNeighbourActivity !== actIconKey) {
      lastNeighbourActivity = actIconKey;
      neighbourActivityEl.innerHTML = Icons.svgString(actIconKey, 'ui-icon-dense');
    }
    var statusText = I18N.neighbourStatus[strip.neighbourStatus] || '';
    neighbourPortraitEl.title = I18N.mapNeighbour + (statusText ? ' — ' + statusText : '');

    Logic.ZONES.forEach(function (zone, i) {
      var row = mapCells[i];
      var isPlayer = zone.id === strip.playerZone;
      var isNeighbour = zone.id === strip.neighbourZone;
      var armedCount = strip.armedByZone[zone.id] || 0;
      row.cell.classList.toggle('current', isPlayer);
      row.cell.classList.toggle('danger', (isPlayer || isNeighbour) && strip.danger);
      row.cell.classList.toggle('has-trap', armedCount > 0);
      row.trapBadge.hidden = armedCount === 0;
      var label = I18N.zones[zone.id];
      if (isPlayer) label += ' · ' + I18N.mapPlayer;
      if (isNeighbour) label += ' · ' + I18N.mapNeighbour + (statusText ? ' — ' + statusText : '');
      if (armedCount > 0) label += ' · ' + I18N.mapArmed;
      row.cell.setAttribute('aria-label', label);
    });

    positionPortraits(false);
  }

  function showToast(text, kind, featured) {
    var now = performance.now();
    // A prank toast holds the line for a moment, but warnings must always get through.
    if (!text || (!featured && kind !== 'warn' && now < featuredToastUntil)) return;
    if (featured) featuredToastUntil = now + 1700;
    feedbackToastEl.textContent = text;
    feedbackToastEl.classList.remove('is-warn', 'is-good', 'is-visible');
    if (kind === 'warn') feedbackToastEl.classList.add('is-warn');
    else if (kind === 'good') feedbackToastEl.classList.add('is-good');
    // Force reflow so rapid toasts re-animate
    void feedbackToastEl.offsetWidth;
    feedbackToastEl.classList.add('is-visible');

    if (feedbackTimeout) {
      clearTimeout(feedbackTimeout);
    }
    feedbackTimeout = setTimeout(function () {
      feedbackToastEl.classList.remove('is-visible');
    }, 2700);
  }

  function clearToast() {
    featuredToastUntil = 0;
    if (feedbackTimeout) {
      clearTimeout(feedbackTimeout);
      feedbackTimeout = null;
    }
    feedbackToastEl.classList.remove('is-visible', 'is-warn', 'is-good');
    feedbackToastEl.textContent = '';
  }

  function computeHintText() {
    if (state.cutaway) return I18N.hints.cutaway;
    if (state.finale) {
      return I18N.hints.finale;
    }
    if (state.neighbour.noticeTimer > 0) {
      return onboarding.prompt && !tutorialOpen ? I18N.neighbourStatus.noticed : I18N.hints.noticed;
    }
    if (state.player.hiddenIn) {
      return I18N.hints.hiding;
    }
    if (state.player.yielding && state.player.yielding.elapsed > 0.3) {
      return I18N.hints.yielding;
    }
    if (onboarding.prompt && !tutorialOpen) {
      return I18N.mapNeighbour + ' · ' + I18N.neighbourStatus[root.FloorMap.getNeighbourStatus(state)];
    }
    if (state.selectedItem && I18N.hints.items[state.selectedItem]) {
      return I18N.hints.items[state.selectedItem];
    }
    if (Logic.countArmedOrTriggeredPranks(state) >= Logic.PRANK_IDS.length) {
      return I18N.hints.allArmed;
    }
    var waitingForTrash =
      !state.world.landingBagAvailable &&
      state.pranks.trash_in_slippers.status === 'unarmed' &&
      !Logic.hasItem(state, 'trash_bag');
    var waitingForHusks =
      !state.world.landingHusksAvailable &&
      state.pranks.husks_in_sugar.status === 'unarmed' &&
      !Logic.hasItem(state, 'husks');
    if ((waitingForTrash || waitingForHusks) &&
        state.world.superglueTaken &&
        state.world.broomTaken &&
        state.world.bananaTaken) {
      return I18N.hints.waitForNeighbour;
    }
    return I18N.hints.defaultEmpty;
  }

  function syncHud() {
    updateStatus();
    hudEl.classList.toggle('is-cutaway', Boolean(state.cutaway));
    inventorySlotsEl.inert = Boolean(state.cutaway);
    var hint = computeHintText();
    if (hint !== lastHintText) {
      lastHintText = hint;
      hintTextEl.textContent = hint;
    }

    var invKey = state.inventory.join(',') + '|' + (state.selectedItem || '');
    if (invKey !== lastInventoryKey) {
      lastInventoryKey = invKey;
      renderInventory();
    }
  }

  function renderInventory() {
    inventorySlotsEl.innerHTML = '';
    for (var i = 0; i < state.inventory.length; i++) {
      var itemId = state.inventory[i];
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'inv-slot' + (state.selectedItem === itemId ? ' is-selected' : '');
      btn.setAttribute('data-item-id', itemId);

      var icon = document.createElement('img');
      icon.className = 'inv-icon';
      icon.src = root.ASSETS.props[itemArt[itemId]];
      icon.alt = '';
      btn.title = I18N.items[itemId];
      btn.setAttribute('aria-label', I18N.items[itemId]);
      btn.setAttribute('aria-pressed', state.selectedItem === itemId);
      btn.appendChild(icon);

      (function (id) {
        btn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          Audio.unlock();
          Logic.selectItem(state, id);
          syncHud();
        });
      })(itemId);

      inventorySlotsEl.appendChild(btn);
    }
    for (var e = state.inventory.length; e < 4; e++) {
      var placeholder = document.createElement('div');
      placeholder.className = 'inv-empty';
      placeholder.setAttribute('aria-hidden', 'true');
      inventorySlotsEl.appendChild(placeholder);
    }
  }

  function syncScreens() {
    var isTitle = state.phase === 'title';
    var isResults = state.phase === 'results' && !renderer.bump;
    var isPlaying = state.phase === 'playing' || (state.phase === 'results' && !isResults);

    screenTitle.hidden = !ready || !isTitle || tutorialOpen;
    statsEl.hidden = !isPlaying;
    hudEl.hidden = !isPlaying;
    btnHelp.hidden = !isPlaying;
    screenResults.hidden = !isResults;
    screenTutorial.hidden = !tutorialOpen;
    if (!tutorialOpen && !replayConfirm.el.hidden) setReplayConfirm(false);
    if (!isPlaying || tutorialOpen) renderer.pointer = null;
    stageWrap.classList.toggle('playing', isPlaying);
    if (!isPlaying || tutorialOpen) hideCoach();
    if (!isPlaying) portraitsPositioned = false;
    updateStageScale();
  }

  function renderResultsScreen(res) {
    if (!res) return;
    var titleEl = document.getElementById('results-title');
    var subEl = document.getElementById('results-subtitle');

    if (res.won) {
      if (res.endReason === 'finale') {
        titleEl.textContent = I18N.results.winFinaleTitle;
        subEl.textContent = I18N.results.winFinaleSubtitle;
      } else {
        titleEl.textContent = I18N.results.winTimeoutTitle;
        subEl.textContent = I18N.results.winTimeoutSubtitle;
      }
    } else {
      if (res.endReason === 'warnings') {
        titleEl.textContent = I18N.results.loseWarningsTitle;
        subEl.textContent = I18N.results.loseWarningsSubtitle;
      } else {
        titleEl.textContent = I18N.results.loseRatingTitle;
        subEl.textContent = I18N.results.loseRatingSubtitle;
      }
    }

    var starNodes = document.querySelectorAll('#results-stars .star');
    for (var i = 0; i < starNodes.length; i++) {
      starNodes[i].src = i < res.stars ? root.ASSETS.ui.star : root.ASSETS.ui.star_empty;
    }

    var ratingValEl = document.getElementById('results-rating-value');
    ratingValEl.textContent = Math.round(res.rating) + '%';
    ratingValEl.classList.toggle('is-loss', !res.won);

    document.getElementById('stat-pranks-value').textContent = res.pranksTriggered + ' / ' + res.pranksTotal;
    document.getElementById('stat-warnings-value').textContent = res.warnings + ' / ' + res.maxWarnings;
    document.getElementById('stat-combos-value').textContent = String(res.combos);
  }

  function resolveWaiter(payload) {
    if (!pendingWaiter) return;
    var fn = pendingWaiter.resolve;
    pendingWaiter = null;
    fn(payload);
  }

  function cancelPendingWaiter(reason) {
    if (!pendingWaiter) return;
    var w = pendingWaiter;
    pendingWaiter = null;
    w.resolve({ ok: false, reason: reason || 'cancelled', hotspotId: w.hotspotId });
  }

  function startSession(playStartJingle) {
    if (!ready) return assetsReady.then(function () { return startSession(playStartJingle); });
    cancelPendingWaiter('restarted');
    Audio.stopNoticeAlarm();
    Logic.startGame(state);
    Logic.drainEvents(state);
    renderer.reset(state);
    tutorialOpen = false;
    onboarding = { current: onboardingPreference.start() };
    updateOnboarding([]);
    lastInventoryKey = '';
    lastHintText = '';
    mapKey = '';
    statKey = '';
    portraitsPositioned = false;
    lastStripState = null;
    clearToast();
    syncScreens();
    syncHud();
    positionPortraits(true);
    if (playStartJingle) {
      Audio.playJingle('title');
    }
    return state;
  }

  function returnToTitle() {
    cancelPendingWaiter('to_title');
    Audio.stopNoticeAlarm();
    var fresh = Logic.createInitialState('title');
    var keys = Object.keys(fresh);
    for (var i = 0; i < keys.length; i++) {
      state[keys[i]] = fresh[keys[i]];
    }
    renderer.reset(state);
    updateOnboarding([]);
    tutorialOpen = false;
    clearToast();
    syncScreens();
  }

  function processEvents(order) {
    var events = Logic.drainEvents(state);
    updateOnboarding(order ? events.concat(order) : events);
    var caughtThisTick = false;

    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      renderer.handleEvent(ev, state);

      if (ev.type === 'footstep') {
        Audio.playFootstep(ev.who === 'neighbour');

      } else if (ev.type === 'pickup') {
        Audio.playPickup();
        var itemName = I18N.items[ev.itemId] || ev.itemId;
        var msg = ev.swept
          ? I18N.feedback.sweptHusks
          : I18N.feedback.pickedUp.replace('{item}', itemName);
        showToast(msg, 'good');

      } else if (ev.type === 'hide') {
        Audio.playHide(true);
        showToast(I18N.feedback.hidden, 'good');

      } else if (ev.type === 'unhide') {
        Audio.playHide(false);
        showToast(I18N.feedback.unhidden);

      } else if (ev.type === 'prank_armed') {
        Audio.playArm();
        var armMsg = I18N.feedback.prankArmed[ev.prankId] || '';
        showToast(armMsg, 'good');

      } else if (ev.type === 'blocked') {
        Audio.playBlocked();
        showToast(I18N.feedback[ev.reason] || '', 'warn');

      } else if (ev.type === 'feedback') {
        showToast(I18N.feedback[ev.key] || '');

      } else if (ev.type === 'prank_triggered') {
        if (ev.prankId === 'banana_on_floor') {
          Audio.playSlip();
          Audio.playNeighbourGrumble(state.neighbour.angerLevel);
        } else {
          Audio.playNeighbourGrumble(state.neighbour.angerLevel);
        }

        var gagTitle = I18N.gags[ev.prankId] || '';

        if (ev.isCombo) {
          Audio.playLaugh(true);
          Audio.playApplause(false);
          renderer.triggerAudience('applause', 3.4);
          var comboText = I18N.gags.combo.replace('{count}', String(ev.comboCount)) + ' +' + ev.ratingGain + '%';
          showToast(gagTitle + ' ' + comboText, 'good', true);
        } else {
          Audio.playLaugh(false);
          renderer.triggerAudience('laugh', 3.0);
          showToast(gagTitle + ' (+' + ev.ratingGain + '%)', 'good', true);
        }

      } else if (ev.type === 'noticed') {
        Audio.playNoticeAlarm(Logic.NOTICE_GRACE_DURATION);
        Audio.playGasp();
        renderer.triggerAudience('gasp', Logic.NOTICE_GRACE_DURATION + 0.15);

      } else if (ev.type === 'notice_cancelled') {
        Audio.stopNoticeAlarm();
        renderer.triggerAudience('idle', 0);

      } else if (ev.type === 'caught') {
        caughtThisTick = true;
        Audio.stopNoticeAlarm();
        Audio.playNeighbourGrumble(3);
        Audio.playBoo();
        renderer.triggerAudience('boo', 2.4);
        showToast(ev.reason === 'bump' ? I18N.feedback.caughtBump : I18N.feedback.caught, 'warn');

      } else if (ev.type === 'finale_start') {
        renderer.triggerAudience('big_laugh', 3.0);
        showToast(I18N.hints.finale, 'good');

      } else if (ev.type === 'finale_toss') {
        Audio.playApplause(true);
        Audio.playJingle('win');
        renderer.triggerAudience('applause', 4.5);
        showToast(I18N.gags.ovation, 'good', true);

      } else if (ev.type === 'interaction_complete') {
        if (pendingWaiter && pendingWaiter.type === 'interact' && pendingWaiter.hotspotId === ev.hotspotId) {
          resolveWaiter(ev.result);
        }

      } else if (ev.type === 'game_over') {
        Audio.stopNoticeAlarm();
        renderResultsScreen(ev.result);
        syncScreens();
        if (ev.result) {
          if (ev.result.won && ev.result.endReason !== 'finale') {
            Audio.playJingle('win');
            Audio.playApplause(true);
          } else if (!ev.result.won) {
            Audio.playJingle('lose');
            Audio.playBoo();
          }
        }
        cancelPendingWaiter('game_over');
      }
    }

    if (caughtThisTick && pendingWaiter) {
      cancelPendingWaiter('caught');
    }

    // Check waiter completion for goTo or interrupted interact
    if (pendingWaiter) {
      if (state.phase !== 'playing' || state.finale) {
        cancelPendingWaiter(state.finale ? 'finale' : 'not_playing');
      } else if (pendingWaiter.type === 'goTo' && state.player.targetX === null) {
        resolveWaiter({
          ok: true,
          hotspotId: pendingWaiter.hotspotId,
          x: state.player.x,
          zone: state.player.zone
        });
      } else if (pendingWaiter.type === 'interact' &&
                 state.player.targetX === null &&
                 state.player.pendingInteract !== pendingWaiter.hotspotId &&
                 state.player.action?.id !== pendingWaiter.hotspotId) {
        cancelPendingWaiter('interrupted');
      }
    }

    if (state.phase === 'playing') {
      syncHud();
    }
  }

  function issueUserInteract(hotspotId) {
    cancelPendingWaiter('user_input');
    var result = Logic.commandInteract(state, hotspotId);
    processEvents(result.action === 'walking' ? { type: 'walk_order' } : undefined);
  }

  function updateOnboarding(events) {
    if (onboarding.current) {
      var available = prankSpots.filter(spot => Logic.isHotspotActionable(state, spot.id));
      var prank = available.find(spot => spot.requiredItem === state.selectedItem) || available[0];
      onboarding = Onboarding.advance(onboarding.current, {
        ...state,
        inNeighbourFlat: Logic.ZONES_BY_ID[state.player.zone].neighbourFlat,
        prankTarget: prank?.id
      }, events);
      if (onboarding.remember) onboardingPreference.remember(onboarding.remember);
    }
    renderer.onboardingHoldsCamera = Boolean(onboarding.holdCamera);
  }

  // The coach recomputes its layout only when its inputs change: at once for a new step, text,
  // urgency or viewport, and at most COACH_LAYOUT_INTERVAL ms apart while the camera moves.
  var COACH_LAYOUT_INTERVAL = 100;
  var COACH_ROUND = 4;
  var coachMetrics = { key: '' };
  var coachLayout = { structural: '', movement: '', at: 0 };
  var coachShownStep = 0;
  var coachRing = '';

  // The restart confirmation lives inside the rules card instead of a browser modal.
  function buildReplayConfirm() {
    var actions = btnTutorialReplay.parentElement;
    replayConfirm.el = document.createElement('div');
    replayConfirm.el.className = 'tutorial-confirm';
    replayConfirm.el.hidden = true;
    var message = document.createElement('p');
    message.className = 'tutorial-confirm-text';
    message.textContent = coachTexts.confirmReplay;
    var buttons = document.createElement('div');
    buttons.className = 'card-actions';
    replayConfirm.yes = document.createElement('button');
    replayConfirm.yes.type = 'button';
    replayConfirm.yes.className = 'btn-primary';
    replayConfirm.yes.textContent = coachTexts.confirmYes;
    replayConfirm.no = document.createElement('button');
    replayConfirm.no.type = 'button';
    replayConfirm.no.className = 'btn-secondary';
    replayConfirm.no.textContent = coachTexts.confirmNo;
    buttons.append(replayConfirm.yes, replayConfirm.no);
    replayConfirm.el.append(message, buttons);
    replayConfirm.actions = actions;
    actions.after(replayConfirm.el);
    replayConfirm.yes.addEventListener('click', function () {
      Audio.unlock();
      setReplayConfirm(false);
      onboardingPreference.replay();
      startSession(true);
    });
    replayConfirm.no.addEventListener('click', function () {
      setReplayConfirm(false);
      btnTutorialReplay.focus();
    });
  }

  function setReplayConfirm(open) {
    replayConfirm.el.hidden = !open;
    replayConfirm.actions.hidden = open;
    if (open) replayConfirm.no.focus();
  }

  function hideCoach() {
    coach.hidden = true;
    coachHighlight.hidden = true;
    coachAnnouncement.textContent = '';
    coachShownStep = 0;
    coachRing = '';
    coachLayout.structural = '';
    coachLayout.movement = '';
  }

  function coachTarget(target, view, radius) {
    if (target.kind === 'dom') {
      return { box: document.getElementById(target.id).getBoundingClientRect(), direction: 0 };
    }
    var point = target.id === 'floor'
      ? renderer.floorPosition(state.player.x + Logic.ROOM_WIDTH * .18, .35)
      : renderer.markerPosition(target.id);
    var direction = point.x < radius ? -1 : point.x > renderer.width - radius ? 1 : 0;
    var x = view.left + Math.max(radius, Math.min(renderer.width - radius, point.x));
    var y = view.top + point.y;
    return {
      box: { left: x - radius, right: x + radius, top: y - radius, bottom: y + radius },
      direction,
      outsideStage: point.y < renderer.stageTop || point.y > renderer.stageBottom
    };
  }

  function coachSize(compact) {
    coach.classList.toggle('compact', compact);
    var { width, height } = coach.getBoundingClientRect();
    return { width: width, height: height };
  }

  function coachObstacles(view, radius, gap) {
    var dock = document.getElementById('hud-dock');
    var panels = [document.getElementById('top-controls')];
    if (dock.getClientRects().length) panels.push(dock);
    else panels.push(hintTextEl.parentElement, inventoryTitleEl.parentElement, mapEl);
    var obstacles = panels.map(el => el.getBoundingClientRect());
    var actor = renderer.frames.tima;
    var head = renderer.visibleHead(actor);
    if (head) {
      // Include Tima's stride and reach below the rendered head.
      var margin = radius * 1.5;
      obstacles.push({
        left: view.left + renderer.originX + Math.min(head.left, actor.layout.supportX) * renderer.scale - margin,
        right: view.left + renderer.originX + Math.max(head.right, actor.layout.supportX) * renderer.scale + margin,
        top: view.top + renderer.originY + head.top * renderer.scale,
        bottom: view.top + renderer.originY + actor.ground * renderer.scale + gap
      });
    } else if (state.player.hiddenIn) {
      var hiding = renderer.markerPosition(state.player.hiddenIn);
      obstacles.push({ left: view.left + hiding.x - radius, right: view.left + hiding.x + radius,
        top: view.top + hiding.y - radius, bottom: view.top + hiding.y + radius });
    }
    return obstacles;
  }

  function renderCoach() {
    var prompt = onboarding.prompt;
    if (!prompt || tutorialOpen) {
      if (!coach.hidden || !coachHighlight.hidden) hideCoach();
      return;
    }

    var step = onboarding.current.step;
    var viewportKey = [root.innerWidth, root.innerHeight, renderer.width, renderer.height].join('x');
    if (coachMetrics.key !== viewportKey) {
      var styles = root.getComputedStyle(coach);
      coachMetrics = {
        key: viewportKey,
        gap: parseFloat(styles.getPropertyValue('--space-2')),
        radius: parseFloat(styles.getPropertyValue('--touch-min')) / 2,
        stage: stageWrap.getBoundingClientRect(),
        view: canvas.getBoundingClientRect()
      };
      coachLayout.structural = '';
    }
    var { gap, radius, stage, view } = coachMetrics;
    var { box, direction, outsideStage } = coachTarget(prompt.target, view, radius);
    var baseText = coachTexts[prompt.text];
    var text = baseText;
    var spot = Logic.HOTSPOTS[prompt.target.id];
    if (direction && spot && prompt.target.kind === 'canvas') {
      var room = Logic.ZONES_BY_ID[spot.zone];
      var approach = state.player.zone === room.id
        ? coachTexts.offscreenWalk
        : coachTexts.offscreenRoom.replace('{room}', I18N.mapRooms[room.index].replace(/\u00ad/g, ''));
      text += ' ' + approach;
    }
    var urgent = state.neighbour.noticeTimer > 0 && !prompt.text.startsWith('hide');
    if (urgent) text = I18N.hints.noticed;

    var toastEl = feedbackToastEl.classList.contains('is-visible') ? feedbackToastEl : null;
    var showRing = !direction && !outsideStage && !urgent;
    var structural = [step, text, Boolean(prompt.acknowledge), urgent, viewportKey].join('|');
    var movement = [box.left, box.top, box.right, box.bottom].map(v => Math.round(v / COACH_ROUND))
      .concat(direction, outsideStage, state.player.hiddenIn, Boolean(toastEl),
        // The hero's place on screen moves with the camera even when he stands still.
        Math.round((renderer.originX + state.player.x * renderer.scale) / COACH_ROUND)).join('|');
    var now = performance.now();
    var due = structural !== coachLayout.structural ||
      (movement !== coachLayout.movement && now - coachLayout.at >= COACH_LAYOUT_INTERVAL);

    if (due) {
      if (structural !== coachLayout.structural) {
        coachText.textContent = text;
        btnCoachOk.hidden = !prompt.acknowledge;
        var announced = step + ':' + prompt.text;
        if (coachShownStep !== announced) {
          // The live region is set once per instruction so it is not re-announced on every layout change.
          coachAnnouncement.textContent = coachTexts.progress
            .replace('{step}', step).replace('{total}', Onboarding.LAST_STEP).replace('{text}', baseText);
          for (var i = 0; i < coachDots.children.length; i++) {
            coachDots.children[i].classList.toggle('current', i === step - 1);
          }
          coachShownStep = announced;
        }
      }
      coachDirection.hidden = !direction || urgent;
      coachDirection.classList.toggle('left', direction < 0);
      // While a step has a prompt the bubble is never hidden: it is measured visible and always placed.
      coach.hidden = false;
      var full = coachSize(false);
      var compact = coachSize(true);
      var obstacles = coachObstacles(view, radius, gap);
      if (showRing) obstacles.push(box);
      var placement = Onboarding.placeCoach({
        stage: stage,
        full: full,
        compact: compact,
        target: box,
        obstacles: obstacles,
        toast: toastEl && toastEl.getBoundingClientRect(),
        gap: gap,
        safeTop: document.getElementById('top-controls').getBoundingClientRect().bottom
      });
      coach.classList.toggle('compact', placement.compact);
      coach.style.left = placement.left - stage.left + 'px';
      coach.style.top = placement.top - stage.top + 'px';
      coachLayout.structural = structural;
      coachLayout.movement = movement;
      coachLayout.at = now;
    }

    // The ring only writes styles, so it can follow the target on every frame.
    var ring = showRing
      ? [prompt.target.kind, box.left, box.top, box.right, box.bottom].map(v => typeof v === 'number' ? Math.round(v) : v).join('|')
      : '';
    if (ring !== coachRing) {
      coachRing = ring;
      coachHighlight.hidden = !showRing;
      if (showRing) {
        coachHighlight.classList.toggle('canvas-target', prompt.target.kind === 'canvas');
        coachHighlight.style.left = box.left - stage.left + 'px';
        coachHighlight.style.top = box.top - stage.top + 'px';
        coachHighlight.style.width = box.right - box.left + 'px';
        coachHighlight.style.height = box.bottom - box.top + 'px';
      }
    }
  }

  function coachAction(type) {
    updateOnboarding([{ type: type }]);
    syncHud();
    renderCoach();
  }

  // ==================== INPUT BINDINGS ====================
  function unlockOnFirstGesture() {
    Audio.unlock();
  }

  document.addEventListener('pointerdown', unlockOnFirstGesture, { passive: true });
  document.addEventListener('keydown', unlockOnFirstGesture, { passive: true });

  btnStart.addEventListener('click', function () {
    Audio.unlock();
    startSession(true);
  });

  btnHowToPlay.addEventListener('click', function () {
    Audio.unlock();
    tutorialOpen = true;
    syncScreens();
  });

  btnHelp.addEventListener('click', function () {
    Audio.unlock();
    tutorialOpen = !tutorialOpen;
    syncScreens();
  });

  btnTutorialClose.addEventListener('click', function () {
    Audio.unlock();
    tutorialOpen = false;
    syncScreens();
  });

  btnTutorialReplay.addEventListener('click', function () {
    var playing = state.phase === 'playing';
    Audio.unlock();
    if (playing) {
      setReplayConfirm(true);
      return;
    }
    onboardingPreference.replay();
    tutorialOpen = false;
    syncScreens();
    btnStart.focus();
  });

  btnCoachOk.addEventListener('click', () => coachAction('acknowledge'));
  btnCoachSkip.addEventListener('click', () => coachAction('skip'));

  btnPlayAgain.addEventListener('click', function () {
    Audio.unlock();
    startSession(true);
  });

  btnToTitle.addEventListener('click', function () {
    Audio.unlock();
    returnToTitle();
  });

  btnMute.addEventListener('click', function () {
    Audio.unlock();
    Audio.toggleMute();
    updateMuteButton();
  });

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && tutorialOpen && !replayConfirm.el.hidden) {
      setReplayConfirm(false);
      btnTutorialReplay.focus();
    } else if (ev.key === 'Escape' && tutorialOpen) {
      tutorialOpen = false;
      syncScreens();
    } else if (ev.key === 'Escape' && onboarding.current) {
      coachAction('skip');
    } else if (ev.code === 'KeyM') {
      Audio.unlock();
      Audio.toggleMute();
      updateMuteButton();
    }
  });

  canvas.addEventListener('pointerdown', function (ev) {
    if (!ev.isPrimary || ev.button !== 0 || state.phase !== 'playing' || tutorialOpen || state.finale || state.cutaway) return;
    Audio.unlock();
    var rect = canvas.getBoundingClientRect();
    var x = ev.clientX - rect.left;
    var y = ev.clientY - rect.top;
    renderer.setPointer(x, y, ev.pointerType);
    var hitId = renderer.hitTestHotspot(state, x, y, ev.pointerType);
    if (hitId) {
      issueUserInteract(hitId);
    } else if (renderer.inRoom(x, y)) {
      cancelPendingWaiter('user_input');
      var walked = Logic.commandWalkTo(state, renderer.screenToWorldX(x), renderer.yToDepth(y));
      processEvents(walked ? { type: 'walk_order' } : undefined);
    }
  });

  canvas.addEventListener('pointermove', function (ev) {
    if (tutorialOpen) return;
    var rect = canvas.getBoundingClientRect();
    renderer.setPointer(ev.clientX - rect.left, ev.clientY - rect.top, ev.pointerType);
  });
  canvas.addEventListener('pointerleave', function () { renderer.pointer = null; });

  // ==================== DEBUG / TEST HOOK (window.__game) ====================
  root.__game = {
    getState: function () {
      return state;
    },

    setSpeed: function (multiplier) {
      var num = Number(multiplier);
      if (isFinite(num) && num > 0) {
        speedMultiplier = Math.max(0.1, Math.min(25, num));
      }
      return speedMultiplier;
    },

    start: function () {
      return startSession(false);
    },

    listHotspots: function () {
      var raw = renderer.listHotspots(state);
      for (var i = 0; i < raw.length; i++) {
        raw[i].label = I18N.hotspots[raw[i].id] || raw[i].id;
      }
      return raw;
    },

    goTo: function (hotspotId) {
      return new Promise(function (resolve) {
        if (state.phase !== 'playing' || state.finale || state.cutaway) {
          resolve({ ok: false, reason: 'not_playing', hotspotId: hotspotId });
          return;
        }
        var hs = Logic.HOTSPOTS[hotspotId];
        if (!hs) {
          resolve({ ok: false, reason: 'unknown_hotspot', hotspotId: hotspotId });
          return;
        }
        cancelPendingWaiter('superseded');
        var walked = Logic.commandWalkTo(state, hs.x, hs.depth);
        processEvents(walked ? { type: 'walk_order' } : undefined);

        if (!state.player.yielding && !state.player.action && Math.abs(state.player.x - hs.x) <= 12) {
          state.player.x = hs.x;
          state.player.targetX = null;
          state.player.zone = Logic.getZoneAtX(state.player.x);
          resolve({ ok: true, hotspotId: hotspotId, x: state.player.x, zone: state.player.zone });
          return;
        }

        pendingWaiter = {
          type: 'goTo',
          hotspotId: hotspotId,
          targetX: hs.x,
          resolve: resolve
        };
      });
    },

    interact: function (hotspotId) {
      return new Promise(function (resolve) {
        if (state.phase !== 'playing' || state.finale || state.cutaway) {
          resolve({ ok: false, reason: 'not_playing', hotspotId: hotspotId });
          return;
        }
        cancelPendingWaiter('superseded');
        var res = Logic.commandInteract(state, hotspotId);
        processEvents(res.action === 'walking' ? { type: 'walk_order' } : undefined);

        if (!res.ok || !['walking', 'acting'].includes(res.action)) {
          resolve(res);
          return;
        }

        pendingWaiter = {
          type: 'interact',
          hotspotId: hotspotId,
          resolve: resolve
        };
      });
    }
  };

  // ==================== MAIN LOOP ====================
  var lastFrameTime = performance.now();

  function frame(now) {
    root.requestAnimationFrame(frame);
    try {
      var realDt = Math.min(0.1, Math.max(0, (now - lastFrameTime) / 1000));
      lastFrameTime = now;

      var simDt = renderer.simulationStep(realDt) * speedMultiplier;
      if (state.phase === 'playing' && !tutorialOpen) {
        Logic.update(state, simDt);
        processEvents();
      }

      var visualDt = (state.phase === 'playing' && !tutorialOpen) ? Math.min(0.25, simDt) : realDt;
      renderer.paused = tutorialOpen;
      renderer.updateVisuals(state, visualDt, realDt);
      if (state.phase === 'results' && screenResults.hidden && !renderer.bump) syncScreens();
      renderer.doors.forEach(function (door, index) {
        mapCells[index].cell.classList.toggle('door-open', door.amount >= .125);
      });
      renderer.render(state);
      renderCoach();
    } catch (err) {
      var errKey = (err && err.message) ? String(err.message) : String(err);
      if (!loggedFrameErrors[errKey]) {
        loggedFrameErrors[errKey] = true;
        if (root.console && typeof root.console.error === 'function') {
          root.console.error('Game frame error:', err);
        }
      }
    }
  }

  // Boot
  populateI18nText();
  syncScreens();
  var loadingProgress = document.getElementById('loading-progress');
  var loadingCount = document.getElementById('loading-count');
  var assetsReady = Render.loadAssets(function (loaded, total) {
    loadingProgress.max = total;
    loadingProgress.value = loaded;
    loadingCount.textContent = loaded + ' / ' + total;
  }).then(function (missing) {
    if (missing.length) console.warn('Missing game artwork', missing);
    renderer.start();
    ready = true;
    document.getElementById('screen-loading').hidden = true;
    syncScreens();
  });
  root.addEventListener('resize', updateStageScale);
  root.addEventListener('orientationchange', updateStageScale);
  root.requestAnimationFrame(frame);
})(window);
