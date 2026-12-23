/** Who holds the top of a company: chief executive, finance chief, chair or president. */
const TOP = /\b(chief executive|ceo|chief financial|cfo|chair(?:man|woman|person)?|president)\b/gi;
/** A vice president or a former chief is not the top. Only that post is set aside: "CEO and Vice Chairman" still runs the company. */
const LESSER = /\b(?:vice|deputy|assistant(?: to the)?|former|interim)[\s-]+(?:chief executive(?: officer)?|ceo|chief financial(?: officer)?|cfo|chair(?:man|woman|person)?|president)\b/g;
/** Every top post a title names: "Chairman, President and CEO" is three. */
export const posts = (t: string): string[] => [...new Set([...t.toLowerCase().replace(LESSER, ' ').matchAll(TOP)].map(([, m]) => (/exec|ceo/.test(m) ? 'chief executive' : /fin|cfo/.test(m) ? 'chief financial officer' : /^chair/.test(m) ? 'chair' : 'president')))];
const FILLER = /^(co|founder|president|and|of|the|chief|executive|operating|financial|technology|officer|ceo|cfo|coo|cto|chair|chairman|chairwoman|chairperson|managing|director|board|member|group|company|corporation|corp|inc|ltd|llc|plc)$/;
const UNIT = /^(division|operations|business|unit|segment|subsidiary|region|americas?|usa|us|uk|canada|europe|asia|africa|france|germany|japan|korea|china|india|australia)$/;
/**
 * The top posts at a company, unless the title names one part of it after a comma, "of" or "for": "President, Government
 * Operations" can sit beside the president, and "CEO, Orano USA" beside the chief executive of Orano. Any other extra
 * word leaves it the top post, so an odd title is held against whoever is on file.
 */
export const topJobs = (title: string, employer: string): string[] => {
  const p = posts(title), words = (t: string) => t.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean); if (!p.length) return p;
  const own = new Set(words(employer));
  return title.split(/[,(]|\s[-–—]\s|\s(?:of|for|at)\s/i).slice(1).some(t => { const w = words(t), more = w.filter(x => !own.has(x) && !FILLER.test(x)); return more.length > 0 && (w.some(x => UNIT.test(x) && !own.has(x)) || w.some(x => own.has(x) && !FILLER.test(x))); }) ? [] : p;
};
