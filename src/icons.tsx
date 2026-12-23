// One hand-drawn set: 24 px, round 2 px strokes.
const D = {
  home: 'M4 11.500 12 5l8 6.500M6.500 10v9h11v-9', search: 'M10.500 4.500a6 6 0 1 1 0 12 6 6 0 0 1 0-12M15 15l5 5', library: 'M7 4.500h10V20l-5-3.800L7 20z', services: 'M4 6h16v11H4zM8.500 20.500h7',
  saved: 'M7 4.500h10V20l-5-3.800L7 20z', watched: 'M5 12.500l4.500 4.500L19 7.500', skip: 'M6.500 6.500l11 11M17.500 6.500l-11 11', play: 'M8 5.500v13l11-6.500z', watching: 'M8 5.500v13l11-6.500z', back: 'M14.500 5.500 8 12l6.500 6.500',
  one: 'M8 3.500h8a1.500 1.500 0 0 1 1.500 1.500v14a1.500 1.500 0 0 1-1.500 1.500H8A1.500 1.500 0 0 1 6.500 19V5A1.500 1.500 0 0 1 8 3.500zM11 17.500h2', two: 'M4 5h5.500a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM14.500 5H20a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-5.500a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM6.500 16h.5M17 16h.5', send: 'M12 15.500V4M7.500 8 12 3.500 16.500 8M5 13v6.500h14V13',
  yes: 'M5 12.500l4.500 4.500L19 7.500', maybe: 'M4 13.500c2.500-5 5.500-5 8-1.500s5.500 3.500 8-1.500', no: 'M6.500 6.500l11 11M17.500 6.500l-11 11',
  trailer: 'M4 6.500h16v11H4zM10.500 9.500v5l4-2.500z', close: 'M6 6l12 12M18 6L6 18',
  like: 'M12 4v16M4 12h16M6.500 6.500l11 11M17.500 6.500l-11 11', heart: 'M12 20s-7.500-4.600-7.500-10.200A4.300 4.300 0 0 1 12 7.200a4.300 4.300 0 0 1 7.500 2.600C19.500 15.400 12 20 12 20z', Favorites: 'M12 20s-7.500-4.600-7.500-10.200A4.300 4.300 0 0 1 12 7.200a4.300 4.300 0 0 1 7.500 2.600C19.500 15.400 12 20 12 20z',
  Funny: 'M12 3.500a8.500 8.500 0 1 1 0 17 8.500 8.500 0 0 1 0-17M8 13.500c1.200 3.800 6.800 3.800 8 0zM9 9v.5M15 9v.5', Relaxed: 'M19 14.500A8 8 0 1 1 9.500 5a6.500 6.500 0 0 0 9.500 9.500z', Suspenseful: 'M3 12s3.500-5.500 9-5.500S21 12 21 12s-3.500 5.500-9 5.500S3 12 3 12zM12 10v4', Exciting: 'M13 3.500 5.500 13.500H11l-1 7 7.500-10H12z', Clever: 'M9.500 17.500h5M10.500 20.500h3M9.500 17.500c0-2-3-3.500-3-7a5.500 5.500 0 0 1 11 0c0 3.500-3 5-3 7',
};
export type IconName = keyof typeof D;
export const Icon = ({name}: {name: IconName}) => <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={D[name]} pathLength={1} /></svg>;
/** The mark: a ticket with a crescent moon punched out. Same drawing as public icons (scripts/build-icons.mjs). */
export const Mark = () => <svg class="mark" viewBox="0 0 40 28" aria-hidden="true"><path fill-rule="evenodd" d="M4 2h32a2 2 0 0 1 2 2v5.500a4.500 4.500 0 0 0 0 9V24a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-5.500a4.500 4.500 0 0 0 0-9V4a2 2 0 0 1 2-2zM25.500 17A7 7 0 1 1 19 7a5.600 5.600 0 0 0 6.500 10z" /></svg>;
