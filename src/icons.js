const icons = {
  share: '<path d="M8 9H5q-2 0-2 2v8q0 2 2 2h14q2 0 2-2v-8q0-2-2-2h-3M12 14V2m-4 4 4-4 4 4"/>',
  gear: '<path d="M9 4 10 2h4l1 2 2 1 2 .1 2 3.5-1.3 1.8v3.2l1.3 1.8-2 3.5-2 .1-2 1-1 2h-4l-1-2-2-1-2-.1-2-3.5 1.3-1.8v-3.2L3 8.6l2-3.5L7 5z"/><circle cx="12" cy="12" r="3.5"/>',
  edit: '<path d="m3 21 5-1 13-13-4-4L4 16zM14 6l4 4M12 21h9"/>',
  more: '<path stroke-width="3.4" d="M5 12h.1m6.9 0h.1m6.9 0h.1"/>',
  search: '<circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/>',
  refresh: '<path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4m8-4v4M3 10h18m-13 5h2m4 0h2"/>',
  key: '<circle cx="15.5" cy="8.5" r="6"/><path d="m11 13-8 8m3-3 2 2m1-5 2 2"/>',
  star: '<path d="M12 2l3 6 7 1-5 5 1.5 7L12 18l-6.5 3L7 14 2 9l7-1z"/>',

  cat: '<path d="M3 10 4 3l5 3q3-1 6 0l5-3 1 7c6 15-24 15-18 0Z" fill="#fff6e0" stroke="#613929"/><path d="M4 9l.7-5 5 3-3 4ZM20 9l-.8-5-5 3 3 4Z" fill="#ffab56" stroke="none"/><path d="M8 12v1m8-1v1m-6 2q1 2 2 0 1 2 2 0" stroke="#613929"/><path d="M5 15h1m12 0h1" stroke="#fca794"/>',
  paw: '<g fill="currentColor" stroke="none" transform="rotate(-15 12 12)"><ellipse cx="4" cy="10" rx="2.5" ry="3.5"/><ellipse cx="20" cy="10" rx="2.5" ry="3.5"/><ellipse cx="9" cy="5.5" rx="2.6" ry="3.6"/><ellipse cx="15.7" cy="5.5" rx="2.6" ry="3.6"/><path d="M5 16Q12 5 19 16Q23 23 13 21Q2 24 5 16"/></g>',
  plus: '<path d="M12 4v16M4 12h16"/>',
  back: '<path d="m15 5-7 7 7 7"/>',
  heart: '<path d="M12 21 4 13C-3 5 7 0 12 7c5-7 15-2 8 6Z"/>',
  home: '<path d="m2 11 10-9 10 9m-18-1v9q0 2 2 2h12q2 0 2-2v-9M9 21v-6a3 3 0 0 1 6 0v6"/>',
  fish: '<g transform="rotate(-20 12 12)"><path d="M2 12Q9 1 18 11l4-4v10l-4-4Q9 23 2 12Z" fill="#ffb65c" stroke="#e77c36"/><circle cx="7" cy="11" r="1" fill="#a9512d" stroke="none"/><path d="M11 7q-3 5 0 10" stroke="#e77c36"/></g>',
  dice: '<g transform="rotate(-15 12 12)"><rect x="3" y="3" width="18" height="18" rx="5"/><path stroke-width="3" d="M8 8h.1m4 4h.1m4 4h.1"/></g>',
  camera:
    '<path d="m8 6 2-3h4l2 3h3q3 0 3 3v9q0 3-3 3H5q-3 0-3-3V9q0-3 3-3Z"/><circle cx="12" cy="13" r="4"/>',
  card: '<rect x="2" y="4" width="20" height="16" rx="3"/><path d="M14 10h4m-4 4h3M6 15q2-3 5 0"/><circle cx="8.5" cy="10" r="1.6"/>',
  down: '<path d="M12 3v12m-5-5 5 5 5-5m-14 6v4h18v-4"/>',
  chat: '<path d="M7 20 3 21l1-5a10 9 0 1 1 3 4Z"/><path d="M8 12h.1m4 0h.1m4 0h.1"/>',
  close: '<path d="m5 5 14 14M5 19 19 5"/>',
}
export const I = (k, on = false) =>
  '<svg viewBox="0 0 24 24" fill="' +
  (on ? 'currentColor' : 'none') +
  '" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' +
  icons[k] +
  '</svg>'
