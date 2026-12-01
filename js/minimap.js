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

  const api = { walkToRoom };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FloorMap = api;
})(globalThis);
