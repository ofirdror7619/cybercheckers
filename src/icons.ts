const paths = {
  home: 'M2 11 12 2l10 9 M5 9v12h5v-7h4v7h5V9',
  users: 'M2 20v-2a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v2z M8.5 3a3.5 3.5 0 1 0 .01 0 M16 4a3.5 3.5 0 0 1 0 7 M18 14a5 5 0 0 1 4 5v1h-3',
  cpu: 'M5 5h14v14H5z M9 9h6v6H9z M8 2v3m4-3v3m4-3v3M8 19v3m4-3v3m4-3v3M2 8h3m-3 4h3m-3 4h3M19 8h3m-3 4h3m-3 4h3',
  arrow: 'M20 12H4m7-7-7 7 7 7',
  chevrons: 'M12 5l-7 7 7 7m7-14-7 7 7 7',
  check: 'M4 12l5 5L20 6',
  volume: 'M3 9h4l5-4v14l-5-4H3z M16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
  mute: 'M3 9h4l5-4v14l-5-4H3z M16 9l6 6m0-6-6 6',
  book: 'M12 6C9 4 6 4 2 4.6v14C6 18 9 18 12 20c3-2 6-2 10-1.4v-14C18 4 15 4 12 6v14',
  restart: 'M3 4v6h6 M3.5 9.8a9 9 0 1 1 .5 6.2',
  settings:
    'M10 2h4l.8 2.7 2.3 1.2 2.7-.6 2 3.5-2 2.1v2.3l2 2-2 3.5-2.7-.6-2.3 1.2L14 22h-4l-.8-2.7-2.3-1.2-2.7.6-2-3.5 2-2v-2.3l-2-2.1 2-3.5 2.7.6 2.3-1.2z M15.2 12a3.2 3.2 0 1 0-6.4 0 3.2 3.2 0 1 0 6.4 0',
  close: 'M5 5l14 14M19 5 5 19',
  helmet: 'M3 13V7l5-4h8l5 4v6l-2 1v4l-5 3v-6l4-3V9l-6 3-6-3v3l4 3v6l-5-3v-4z',
  crown: 'M4 17 2 6l6 5 4-8 4 8 6-5-2 11z M5 21h14',
  mouse: 'M5 9a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0z M12 6v5',
  orbit: 'M7 7C3 8 1 10 1 12s3 4 7 5m9-10c4 1 6 3 6 5 0 3-5 5-11 5m3-3-3 3 3 3 M12 5a3 3 0 1 0 .01 0',
  camera:
    'M3 7h4l2-3h6l2 3h4a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1 M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  flame: 'M12 22c6 0 9-4 8-10-1 1-2 2-4 2 1-6-3-10-7-12 2 5-3 8-4 11-2 5 2 9 7 9z',
  cursor: 'M4 3l5 17 3-7 7-4z M12 13l7 7',
}
export const icon = (key: string) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[key as keyof typeof paths]}"/></svg>`
