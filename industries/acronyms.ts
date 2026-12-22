/** Casing for machine names such as "leu_plus" or "q3_2026". Shared by every industry. Letters with a number, such as "ab1", become "AB-1" without being listed. */
export const ACRONYMS: Record<string, string> = {
  us: 'US', usd: 'USD', doe: 'DOE', nrc: 'NRC', nnsa: 'NNSA', haleu: 'HALEU', leu: 'LEU', heu: 'HEU', triso: 'TRISO',
  uf6: 'UF6', smr: 'SMR', lwr: 'LWR', htgr: 'HTGR', fcm: 'FCM', mou: 'MOU', jv: 'JV', ppa: 'PPA', lcoe: 'LCOE', ipo: 'IPO',
  sec: 'SEC', mwe: 'MWe', mwth: 'MWth', mtu: 'MTU', u235: 'U-235', hobeg: 'HOBEG',
  q1: 'Q1', q2: 'Q2', q3: 'Q3', q4: 'Q4', '9m': '9M', h1: 'H1', h2: 'H2', ard: 'ARD', ardp: 'ARDP', xe100: 'Xe-100',
  id: 'ID',
};
