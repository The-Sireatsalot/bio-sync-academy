/**
 * Shared in-memory admin settings store.
 *
 * Toggled via PATCH /admin/settings and read at request time by any route that
 * needs to enforce a platform toggle. Resets to defaults on server restart; a
 * future task will persist these to the database.
 */
export const adminSettings: Record<string, boolean> = {
  maiaEnabled: true,
  communityPosting: true,
  contentDiscovery: true,
  newRegistrations: true,
  maintenanceMode: false,
};
