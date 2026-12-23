// The services' own marks, built into the app (sources: docs/NOTES.md): full wordmarks for the first eight,
// the app icon with the name beside it for the rest.
const files = import.meta.glob<string>('./assets/logos/*', {eager: true, import: 'default'});
const slug = (s: string) => s.toLowerCase().replace(/\+/g, '-plus').replace(/ /g, '-');
const WORD: Record<string, string> = {Netflix: 'netflix', Hulu: 'hulu', 'Disney+': 'disney', 'Prime Video': 'prime', 'Apple TV': 'apple', 'HBO Max': 'hbomax', Peacock: 'peacock', 'Paramount+': 'paramount'};
export const Logo = ({name}: {name: string}) => WORD[name] ? <span class="logo-tile"><img src={files[`./assets/logos/${WORD[name]}.svg`]} alt={name} data-logo={name} /></span>
  : <span class="logo-tile named"><img src={files[`./assets/logos/${slug(name)}.jpg`]} alt="" data-logo={name} />{name.replace(/^The /, '')}</span>;
