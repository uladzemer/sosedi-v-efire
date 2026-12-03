(function (root) {
  'use strict';

  // Original inline SVG icon set (24x24 viewBox, 2px rounded strokes, currentColor).
  var ICONS = {
    // Top HUD & controls
    timer:
      '<circle cx="12" cy="13" r="8"/>' +
      '<path d="M12 9v4l2.5 2"/>' +
      '<path d="M9.5 3h5"/>',
    prank:
      '<path d="M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4Z"/>',
    warning:
      '<path d="M10.4 4.3L3.1 17.2A1.8 1.8 0 0 0 4.7 20h14.6a1.8 1.8 0 0 0 1.6-2.8L13.6 4.3a1.8 1.8 0 0 0-3.2 0Z"/>' +
      '<path d="M12 9.5v4"/>' +
      '<path d="M12 16.8h.01"/>',
    help:
      '<circle cx="12" cy="12" r="9"/>' +
      '<path d="M9.5 9.5a2.6 2.6 0 0 1 5 .8c0 1.7-2.5 2-2.5 3.5"/>' +
      '<path d="M12 17h.01"/>',
    sound_on:
      '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z"/>' +
      '<path d="M15.8 8.8a4.6 4.6 0 0 1 0 6.4"/>' +
      '<path d="M18.6 6.2a8.2 8.2 0 0 1 0 11.6"/>',
    sound_off:
      '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z"/>' +
      '<path d="M16 9l5 6"/>' +
      '<path d="M21 9l-5 6"/>',

    // Five floor rooms
    room_player_flat:
      '<path d="M3.5 11L12 4l8.5 7"/>' +
      '<path d="M6 9.5V19.5h12V9.5"/>' +
      '<path d="M10 19.5V14h4v5.5"/>',
    room_landing:
      '<path d="M4 19h16"/>' +
      '<path d="M5 19v-4h4v-4h4V7h6v12"/>',
    room_hallway:
      '<rect x="6" y="3.5" width="12" height="17" rx="1.5"/>' +
      '<path d="M4 20.5h16"/>' +
      '<path d="M14.5 12h.01"/>',
    room_kitchen:
      '<path d="M5 13h11v4.5A2.5 2.5 0 0 1 13.5 20h-6A2.5 2.5 0 0 1 5 17.5V13Z"/>' +
      '<path d="M16 14h2a2 2 0 0 1 0 4h-2"/>' +
      '<path d="M8.5 9.5c0-1.4 1.2-1.6 1.2-3"/>' +
      '<path d="M12.5 9.5c0-1.4 1.2-1.6 1.2-3"/>',
    room_living_room:
      '<rect x="3.5" y="7.5" width="17" height="11.5" rx="2"/>' +
      '<path d="M8.5 4l3.5 3.5L15.5 4"/>' +
      '<path d="M8 19v2"/>' +
      '<path d="M16 19v2"/>',

    // Room strip status badges
    trap_armed:
      '<path d="M13 3L5.5 13.5H12L11 21l7.5-10.5H12L13 3Z"/>',
    hiding:
      '<path d="M3 12c2.2-3.8 5.4-5.5 9-5.5s6.8 1.7 9 5.5"/>' +
      '<path d="M3 12c2.2 3.8 5.4 5.5 9 5.5s6.8-1.7 9-5.5"/>' +
      '<path d="M4 4l16 16"/>',

    // Neighbour activity indicators
    act_tv:
      '<rect x="3.5" y="8" width="17" height="11" rx="2"/>' +
      '<path d="M9 4.5L12 8l3-3.5"/>',
    act_kettle:
      '<path d="M6.5 11.5h10l1 7.5a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19l1-7.5Z"/>' +
      '<path d="M8 11.5V9a3.5 3.5 0 0 1 7 0v2.5"/>' +
      '<path d="M17.2 13.5h2.3l-1.5 2.5"/>' +
      '<path d="M11.5 4c0 1.2 1 1.4 1 2.4"/>',
    act_trash:
      '<path d="M9 5l1.5 2.5h3L15 5"/>' +
      '<path d="M8.5 9.5c-2.2 1.8-3 4.5-2.5 7.5a3 3 0 0 0 3 2.5h6a3 3 0 0 0 3-2.5c.5-3-.3-5.7-2.5-7.5H8.5Z"/>',
    act_walk:
      '<path d="M9 6l6 6-6 6"/>' +
      '<path d="M4 12h11"/>',
    act_slippers:
      '<path d="M5 14c0-3 1.8-6 4.5-6S14 11 14 14v3.5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V14Z"/>' +
      '<path d="M14.5 14.5h3.5a2 2 0 0 1 2 2v1a2 2 0 0 1-2 2h-4"/>',
    act_tea:
      '<path d="M4.5 10.5h11v5a4 4 0 0 1-4 4h-3a4 4 0 0 1-4-4v-5Z"/>' +
      '<path d="M15.5 11.5h2a2 2 0 0 1 0 4h-2"/>' +
      '<path d="M8.5 7c0-1.2 1-1.5 1-2.5"/>' +
      '<path d="M12 7c0-1.2 1-1.5 1-2.5"/>',
    act_cutaway:
      '<rect x="3.5" y="7" width="17" height="13" rx="2"/>' +
      '<path d="M3.5 11h17"/>' +
      '<path d="M8 7l2 4"/>' +
      '<path d="M14 7l2 4"/>',
    act_alert:
      '<path d="M12 5v9"/>' +
      '<path d="M12 18.5h.01"/>',
    act_angry:
      '<path d="M9 5v9"/>' +
      '<path d="M9 18.5h.01"/>' +
      '<path d="M15 5v9"/>' +
      '<path d="M15 18.5h.01"/>',
    act_slip:
      '<path d="M5 17c4-1 8-1 14 1"/>' +
      '<path d="M12 4l1.4 3.6L17 9l-3.6 1.4L12 14l-1.4-3.6L7 9l3.6-1.4Z"/>',
    act_think:
      '<path d="M7.5 15.5a3.2 3.2 0 0 1-.4-6.3A4.6 4.6 0 0 1 16 8.2a3.3 3.3 0 0 1 .7 6.5H7.5Z"/>' +
      '<path d="M7 18.5h.01"/>' +
      '<path d="M5 20.5h.01"/>',
    act_heart:
      '<path d="M12 19.5s-6.8-4.3-8.2-8.2A4.4 4.4 0 0 1 12 7.5a4.4 4.4 0 0 1 8.2 3.8c-1.4 3.9-8.2 8.2-8.2 8.2Z"/>'
  };

  var ROOM_ICON_KEYS = {
    player_flat: 'room_player_flat',
    landing: 'room_landing',
    hallway: 'room_hallway',
    kitchen: 'room_kitchen',
    living_room: 'room_living_room'
  };

  var ACTIVITY_ICON_KEYS = {
    watch_tv: 'act_tv',
    walk_to_kettle: 'act_kettle',
    boil_kettle: 'act_kettle',
    walk_to_bin: 'act_trash',
    take_bin_bag: 'act_trash',
    walk_to_landing: 'act_trash',
    dump_trash: 'act_trash',
    walk_to_slippers: 'act_walk',
    put_on_slippers: 'act_slippers',
    walk_to_tea: 'act_tea',
    drink_tea: 'act_tea',
    walk_to_sofa: 'act_tv',
    cutaway: 'act_cutaway',
    angry: 'act_angry',
    noticed: 'act_alert',
    slip: 'act_slip',
    scold: 'act_alert',
    finale_think: 'act_think',
    finale_pickup: 'act_trash',
    finale_carry: 'act_trash',
    finale_toss: 'act_heart'
  };

  function svgString(name, className) {
    var body = ICONS[name];
    if (!body) return '';
    var cls = className ? 'ui-icon ' + className : 'ui-icon';
    return '<svg class="' + cls + '" viewBox="0 0 24 24" width="24" height="24" ' +
      'fill="none" stroke="currentColor" stroke-width="2" ' +
      'stroke-linecap="round" stroke-linejoin="round" ' +
      'aria-hidden="true" focusable="false">' + body + '</svg>';
  }

  function createIcon(name, className) {
    var markup = svgString(name, className);
    if (!markup || typeof document === 'undefined') return null;
    var tpl = document.createElement('template');
    tpl.innerHTML = markup;
    return tpl.content.firstChild;
  }

  var api = {
    ICONS: ICONS,
    ROOM_ICON_KEYS: ROOM_ICON_KEYS,
    ACTIVITY_ICON_KEYS: ACTIVITY_ICON_KEYS,
    svgString: svgString,
    createIcon: createIcon
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.GameIcons = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
