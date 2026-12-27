const icons = {
  mini: 'M3 4h18v16H3zM11 11h7v6h-7zM6 7l3 3M6 10h3V7',
  recap: 'M5 4h14v17H5zM8 2v4m7-4v4M8 10h8m-8 4h5m-5 4h7',
  copy: 'M8 8h12v13H8ZM4 16H3V3h12v1',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM16 16l5 5',
  phone: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2ZM10 5h4M11 19h2',
  camera:
    'M4 7h3l2-3h6l2 3h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  zoom: 'M18 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 5 6M8 10h6m-3-3v6',
  home: 'M3 9 12 3l9 6v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM9 21v-7h6v7',
  office: 'M2 16V9a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v7M5 13h14M6 13v8m12-8v8M9 7V3h6v4M9 17h6',
  walk: 'M9 13H4c0-6 0-10 3-10 1.9 0 3 3 3 6Zm0 3v2a2.5 2.5 0 0 1-5 0v-2ZM15 10h5c0-5 0-8-3-8-2 0-3 3-3 5Zm0 3v2a2.5 2.5 0 0 0 5 0v-2Z',
  film: 'M3 10h18v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 10 2 6l17-4 1 4zM6 5l3 3m3-4 3 3',
  coffee: 'M4 9h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5ZM17 10h1a3 3 0 0 1 0 6h-1M6 3v2m4-2v2m4-2v2',
  team: 'M3 20v-1a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v1M9.5 4a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7ZM16 4a3.5 3.5 0 0 1 0 7m2 3a5 5 0 0 1 3 5v1',
  board: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM8 8v8m4-8v4m4-4v6',
  activity: 'M2 12h5l3-9 4 18 3-9h5',
  expand: 'M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4',
  collapse: 'M4 8h4V4m8 0v4h4M8 20v-4H4m12 4v-4h4',
  settings:
    'M3 6h9m4 0h5M3 12h3m4 0h11M3 18h11m4 0h3M16 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M10 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  replay: 'M3 4v6h6M3 10a9 9 0 1 1 1.6 7m7.4-10v5l3 2',
  down: 'm6 9 6 6 6-6',
  right: 'm9 6 6 6-6 6',
  left: 'm15 6-6 6 6 6',
  close: 'm6 6 12 12M6 18 18 6',
  folder: 'M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z',
  moon: 'M21 13A9 9 0 0 1 11 3a9.1 9.1 0 1 0 10 10Z',
  check: 'm5 12 4 4L19 6',
  play: 'M6 4v16l14-8z',
  next: 'M5 5v14l11-7zM19 5v14',
  pause: 'M7 5v14M17 5v14',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  alert: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v6m0 4v-.2',
  code: 'm7 7-5 5 5 5M17 7l5 5-5 5m-3-3-4 16',
  file: 'M5 3h9l5 5v13H5ZM14 3v6h5M9 13h6m-6 4h5',
  terminal: 'm4 6 6 6-6 6m9 0h7',
  pin: 'M8 3h8l-1 7 4 4v1H5v-1l4-4ZM12 15v6',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2',
  spark: 'M12 2v20M2 12h20M5 5l14 14M5 19 19 5',
  bell: 'M5 10a7 7 0 0 1 14 0v4l2 3H3l2-3ZM10 20a2 2 0 0 0 4 0',
  target: 'M3 12h4m10 0h4M12 3v4m0 10v4M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0',
}
export const icon = (id, size = 19) =>
  '<svg width="' +
  size +
  '" height="' +
  size +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' +
  (id === 'pause' ? 3 : 1.85) +
  '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
  icons[id] +
  '"/></svg>'
export function installIcons(parent = document) {
  for (const i of parent.querySelectorAll('[data-icon]'))
    i.innerHTML = icon(i.dataset.icon, i.dataset.size || 19)
}
