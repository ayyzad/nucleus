/**
 * Where the site sits on its domain. It lives under a path and not at the top, so that another site can show it as a
 * part of itself. To move it, change this and the paths of the jobs in vercel.json.
 */
export const BASE_PATH = '/investment-research';
/** Links, the router and redirects add the path by themselves. Anything that goes around them, such as fetch, needs this. */
export const full = (path: string) => BASE_PATH + path;

/** What the site is called, in the two lines beside its logo. Change it here and it changes everywhere. */
export const NAME = ['Neenan', 'Investment Research'] as const;
export const SITE = NAME.join(' ');
