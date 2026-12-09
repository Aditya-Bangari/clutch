/** Team page URL for a PandaScore team id ("ps-3240" → /cs2/teams/3240). Safe for client components. */
export const teamHref = (psId: string) => `/cs2/teams/${psId.replace(/^ps-/, "")}`;
