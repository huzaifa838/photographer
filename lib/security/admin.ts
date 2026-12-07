import "server-only";

export function hasAdminClaim(identity: object | null): boolean {
  return identity !== null && "admin" in identity && identity.admin === true;
}
