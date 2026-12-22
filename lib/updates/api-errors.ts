/** Codes Postgres and the network give when the database cannot be reached or signed in to. */
const NO_DB = /^(ECONN|ENOTFOUND|ETIMEDOUT|EAI_AGAIN|08|28|3D|53|57P)/;
export const dbDown = (e: unknown) => NO_DB.test(String((e as { code?: unknown })?.code ?? '')) || (e instanceof Error && /timeout exceeded when trying to connect|connection terminated|connection timeout/i.test(e.message));
