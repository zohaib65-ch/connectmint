/**
 * M3: the shared HomeConnect API is addressed by a camp id for camp households, or by "hh:<householdId>" for a
 * standalone household (real paths: /households/{householdId}/home-connect/...). Safe for client and server.
 */
export const standaloneScope = (householdId: string) => `hh:${householdId}`;
