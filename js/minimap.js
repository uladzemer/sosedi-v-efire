(function (root) {
  'use strict';

  function walkToRoom(logic, state, roomId) {
    const zone = logic.ZONES.find(room => room.id === roomId);
    if (!zone) return false;
    const fromRight = zone.index === 0 || (zone.index < logic.ZONES.length - 1 &&
      state.player.x > zone.artX + logic.ROOM_WIDTH / 2);
    // Arrive far enough inside the room for the door to close behind the puppet.
    return logic.commandWalkTo(state, zone.artX + (fromRight ? logic.ROOM_WIDTH - 40 : 40), .36);
  }

  function getRoomIndex(logic, zoneId) {
    for (let i = 0; i < logic.ZONES.length; i++) {
      if (logic.ZONES[i].id === zoneId) return i;
    }
    return -1;
  }

  function getNeighbourStatus(state) {
    const n = state.neighbour;
    if (state.cutaway && state.cutaway.phase !== 'gag') return 'cutaway';
    if (state.finale) return 'finale_' + state.finale.stage;
    if (n.noticeTimer) return 'noticed';
    return n.mode === 'routine' ? n.stepId : n.mode;
  }

  function isNeighbourAgitated(state, status) {
    const st = status || getNeighbourStatus(state);
    return st === 'angry' || st === 'noticed' || st === 'scold' || st === 'slip' ||
      Boolean(state.neighbour && state.neighbour.noticeTimer > 0);
  }

  function computeRoomStripState(logic, state) {
    const n = state.neighbour;
    const step = logic.ROUTINE_STEPS[n.stepIndex];
    const playerZone = state.player.zone;
    const neighbourZone = n.zone;
    const destination = step.type === 'walk' ? logic.getZoneAtX(step.targetX) : neighbourZone;
    const headingThrough = step.type === 'walk' && n.mode === 'routine' && logic.ZONES.some(function (zone) {
      return zone.id === playerZone && zone.x0 <= Math.max(n.x, step.targetX) && zone.x1 >= Math.min(n.x, step.targetX);
    });
    const danger = !state.finale && !state.cutaway &&
      (neighbourZone === playerZone || destination === playerZone || headingThrough);
    const status = getNeighbourStatus(state);
    const armedByZone = {};
    Object.values(logic.HOTSPOTS).forEach(function (spot) {
      if (spot.prankId && state.pranks[spot.prankId].status === 'armed') {
        armedByZone[spot.zone] = (armedByZone[spot.zone] || 0) + 1;
      }
    });
    const playerRoomIndex = getRoomIndex(logic, playerZone);
    const neighbourRoomIndex = getRoomIndex(logic, neighbourZone);

    return {
      playerZone: playerZone,
      neighbourZone: neighbourZone,
      playerRoomIndex: playerRoomIndex,
      neighbourRoomIndex: neighbourRoomIndex,
      sameRoom: playerRoomIndex !== -1 && playerRoomIndex === neighbourRoomIndex,
      playerHidden: Boolean(state.player.hiddenIn),
      neighbourStatus: status,
      neighbourAngry: isNeighbourAgitated(state, status),
      danger: danger,
      armedByZone: armedByZone
    };
  }

  function computePortraitPositions(slotRects, containerRect, playerIndex, neighbourIndex, portraitSize, pairGap) {
    const gap = typeof pairGap === 'number' ? pairGap : 4;
    const size = portraitSize || 36;
    const half = size / 2;

    function centerOf(index, shiftX) {
      const rect = slotRects[index];
      if (!rect) return null;
      const cx = (rect.left - containerRect.left) + rect.width / 2 + shiftX;
      const cy = (rect.top - containerRect.top) + rect.height / 2;
      return { x: Math.round(cx - half), y: Math.round(cy - half) };
    }

    const sameRoom = playerIndex !== -1 && playerIndex === neighbourIndex;
    const shift = sameRoom ? (size + gap) / 2 : 0;
    return {
      player: centerOf(playerIndex, -shift),
      neighbour: centerOf(neighbourIndex, shift)
    };
  }

  const api = {
    walkToRoom: walkToRoom,
    getRoomIndex: getRoomIndex,
    getNeighbourStatus: getNeighbourStatus,
    isNeighbourAgitated: isNeighbourAgitated,
    computeRoomStripState: computeRoomStripState,
    computePortraitPositions: computePortraitPositions
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FloorMap = api;
})(globalThis);
