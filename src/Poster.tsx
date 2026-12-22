import {useEffect, useRef, useState} from 'preact/hooks';

type Art = {name: string; poster: string; posterAlt?: string};
const CDN = 'https://image.tmdb.org/t/p/';
/** Every address this exact title's cover can come from, in order. The last is a late second try at the first. */
export const covers = (t: Art) => [CDN + 'w500' + t.poster, CDN + 'w342' + t.poster, ...(t.posterAlt ? [t.posterAlt] : []), CDN + 'w500' + t.poster + '?again'];

/** The title's own cover. Only when every address has failed does it say so, with the name. */
export function Poster({title, eager}: {title: Art; eager?: boolean}) {
  const list = covers(title), [at, setAt] = useState(0), [ready, setReady] = useState(false), timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const failed = () => { if (at === list.length - 2) timer.current = window.setTimeout(() => setAt(at + 1), 1500); else setAt(at + 1); };
  if (at >= list.length) return <div class="poster missing" role="img" aria-label={`${title.name}, cover not loaded`}><b>{title.name}</b><span>Cover didn’t load</span></div>;
  return <div class={'poster' + (ready ? ' ready' : '')}><span class="back" aria-hidden="true" /><img key={at} src={list[at]} alt={`${title.name} poster`} loading={eager ? 'eager' : 'lazy'} decoding="async" onLoad={() => setReady(true)} onError={failed} /></div>;
}
