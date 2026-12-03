(function (root) {
  'use strict';

  var Logic = root.GameLogic;
  var Render = root.GameRender;
  var Audio = root.GameAudio;
  var I18N = root.I18N;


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
  var btnPlayAgain = document.getElementById('btn-play-again');
  var btnToTitle = document.getElementById('btn-to-title');

  var itemArt = { superglue: 'superglue', broom: 'broom', trash_bag: 'trash_bag',
    husks: 'husks_dustpan', banana_peel: 'banana_peel' };
  var mapEl = document.getElementById('floor-map');
  var statsEl = document.getElementById('show-stats');
  var hudTime = document.getElementById('hud-time');
  var hudPranks = document.getElementById('hud-pranks');
  var hudWarnings = document.getElementById('hud-warnings');
  var hudRating = document.getElementById('hud-rating');
  var mapCells = [];
  var mapKey = '';
  var statKey = '';
  var ready = false;

  // Runtime state
  var state = Logic.createInitialState('title');
  var renderer = new Render.Renderer(canvas);
  var speedMultiplier = parseSpeedFromUrl();
  var tutorialOpen = false;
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
    btnHelp.setAttribute('aria-label', I18N.buttons.help);
    hudTime.title = I18N.timerLabel;
    hudPranks.title = I18N.pranksLabel;
    hudWarnings.title = I18N.warningsLabel;
    hudRating.title = I18N.ratingLabel;
    buildMap();

    updateMuteButton();
  }

  function updateMuteButton() {
    var muted = Audio.isMuted();
    btnMute.textContent = muted ? '🔇' : '🔊';
    btnMute.setAttribute('aria-label', muted ? I18N.buttons.mute : I18N.buttons.unmute);
    btnMute.classList.toggle('is-muted', muted);
    btnMute.setAttribute('aria-pressed', muted ? 'true' : 'false');
  }

  function updateStageScale() {
    var portrait = root.innerHeight >= root.innerWidth;
    stageWrap.classList.toggle('portrait', portrait);
    renderer.resize(portrait);
  }

  function buildMap() {
    mapEl.setAttribute('aria-label', I18N.mapLabel);
    var roomIcons = ['⌂', '▥', '▤', '♨', '▣'];
    Logic.ZONES.forEach(function (zone, index) {
      var cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'map-cell';
      if (index < Logic.ZONES.length - 1) cell.classList.add('has-door');
      cell.dataset.room = zone.id;
      var name = document.createElement('span');
      name.className = 'map-name';
      name.textContent = I18N.mapRooms[index];
      var icon = document.createElement('span');
      icon.className = 'map-room-icon';
      icon.textContent = roomIcons[index];
      icon.setAttribute('aria-hidden', 'true');
      var markers = document.createElement('span');
      markers.className = 'map-markers';
      var player = document.createElement('span');
      player.className = 'map-player';
      player.title = I18N.mapPlayer;
      var neighbour = document.createElement('span');
      neighbour.className = 'map-neighbour';
      var armed = document.createElement('span');
      armed.className = 'map-armed';
      armed.title = I18N.mapArmed;
      markers.append(player, neighbour, armed);
      cell.append(markers, name, icon);
      cell.addEventListener('click', function () {
        if (tutorialOpen) return;
        if (root.FloorMap.walkToRoom(Logic, state, zone.id)) {
          cancelPendingWaiter('user_input');
          processEvents();
        }
      });
      mapEl.appendChild(cell);
      mapCells.push({ cell: cell, player: player, neighbour: neighbour, armed: armed });
    });
  }

  var activityIcons = {
    watch_tv: '📺', walk_to_kettle: '♨', boil_kettle: '♨', walk_to_bin: '▣',
    take_bin_bag: '▣', walk_to_landing: '▣', dump_trash: '▣', walk_to_slippers: '▸',
    put_on_slippers: '♟', walk_to_tea: '☕', drink_tea: '☕', walk_to_sofa: '📺',
    cutaway: '◈', angry: '!!', noticed: '!', slip: '✦', scold: '!', finale_think: '💭', finale_pickup: '▣', finale_carry: '▣', finale_toss: '♥'
  };

  function updateStatus() {
    var seconds = Math.ceil(state.timeLeft);
    var pranks = Logic.countTriggeredPranks(state);
    var key = [seconds, pranks, state.warnings, state.rating].join('/');
    if (key !== statKey) {
      statKey = key;
      hudTime.textContent = '◷ ' + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
      hudPranks.textContent = '✦ ' + pranks + '/' + Logic.PRANK_IDS.length;
      hudWarnings.textContent = '! ' + state.warnings + '/' + state.maxWarnings;
      hudRating.textContent = Math.round(state.rating) + '%';
      hudRating.classList.toggle('is-empty', state.rating === 0);
      hudRating.style.setProperty('--rating', state.rating + '%');
    }

    var n = state.neighbour;
    var step = Logic.ROUTINE_STEPS[n.stepIndex];
    var playerZone = state.player.zone;
    var destination = step.type === 'walk' ? Logic.getZoneAtX(step.targetX) : n.zone;
    var headingThrough = step.type === 'walk' && n.mode === 'routine' && Logic.ZONES.some(function (zone) {
      return zone.id === playerZone && zone.x0 <= Math.max(n.x, step.targetX) && zone.x1 >= Math.min(n.x, step.targetX);
    });
    var danger = !state.finale && !state.cutaway && (n.zone === playerZone || destination === playerZone || headingThrough);
    var status = state.cutaway && state.cutaway.phase !== 'gag' ? 'cutaway' : state.finale ? 'finale_' + state.finale.stage : n.noticeTimer ? 'noticed' :
      n.mode === 'routine' ? n.stepId : n.mode;
    var armedKey = Logic.PRANK_IDS.map(function (id) { return state.pranks[id].status; }).join('/');
    key = [n.zone, playerZone, status, armedKey, danger].join('/');
    if (key === mapKey) return;
    mapKey = key;
    var armed = {};
    Object.values(Logic.HOTSPOTS).forEach(function (spot) {
      if (spot.prankId && state.pranks[spot.prankId].status === 'armed') armed[spot.zone] = (armed[spot.zone] || '') + '✓';
    });
    Logic.ZONES.forEach(function (zone, i) {
      var row = mapCells[i];
      var isPlayer = zone.id === playerZone;
      var isNeighbour = zone.id === n.zone;
      row.cell.classList.toggle('current', isPlayer);
      row.cell.classList.toggle('danger', (isPlayer || isNeighbour) && danger);
      row.player.textContent = isPlayer ? '●' : '';
      row.neighbour.textContent = isNeighbour ? activityIcons[status] : '';
      row.neighbour.title = isNeighbour ? I18N.neighbourStatus[status] : '';
      row.armed.textContent = armed[zone.id] || '';
      var label = I18N.zones[zone.id];
      if (isPlayer) label += ' · ' + I18N.mapPlayer;
      if (isNeighbour) label += ' · ' + I18N.mapNeighbour + ' — ' + I18N.neighbourStatus[status];
      if (armed[zone.id]) label += ' · ' + I18N.mapArmed;
      row.cell.setAttribute('aria-label', label);
    });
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
      return I18N.hints.noticed;
    }
    if (state.player.hiddenIn) {
      return I18N.hints.hiding;
    }
    if (state.player.yielding && state.player.yielding.elapsed > 0.3) {
      return I18N.hints.yielding;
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
    if (!isPlaying || tutorialOpen) renderer.pointer = null;
    stageWrap.classList.toggle('playing', isPlaying);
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
    lastInventoryKey = '';
    lastHintText = '';
    clearToast();
    syncScreens();
    syncHud();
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
    tutorialOpen = false;
    clearToast();
    syncScreens();
  }

  function processEvents() {
    var events = Logic.drainEvents(state);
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
    Logic.commandInteract(state, hotspotId);
    processEvents();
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
    if (ev.key === 'Escape' && tutorialOpen) {
      tutorialOpen = false;
      syncScreens();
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
      Logic.commandWalkTo(state, renderer.screenToWorldX(x), renderer.yToDepth(y));
      processEvents();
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
        Logic.commandWalkTo(state, hs.x, hs.depth);
        processEvents();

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
        processEvents();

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
      renderer.updateVisuals(state, visualDt, realDt);
      if (state.phase === 'results' && screenResults.hidden && !renderer.bump) syncScreens();
      renderer.doors.forEach(function (door, index) {
        mapCells[index].cell.classList.toggle('door-open', door.amount >= .125);
      });
      renderer.render(state);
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
