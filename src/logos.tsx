import netflix from './assets/logos/netflix.svg'; import hulu from './assets/logos/hulu.svg';
import disney from './assets/logos/disney.svg'; import prime from './assets/logos/prime.svg';
import apple from './assets/logos/apple.svg'; import hbomax from './assets/logos/hbomax.svg';
import peacock from './assets/logos/peacock.svg'; import paramount from './assets/logos/paramount.svg';
// The services' own wordmarks, in their own colours, built into the app (sources: docs/NOTES.md).
const LOGOS: Record<string, string> = {Netflix: netflix, Hulu: hulu, 'Disney+': disney, 'Prime Video': prime, 'Apple TV': apple, 'HBO Max': hbomax, Peacock: peacock, 'Paramount+': paramount};
export const Logo = ({name}: {name: string}) => <span class="logo-tile"><img src={LOGOS[name]} alt={name} data-logo={name} /></span>;
