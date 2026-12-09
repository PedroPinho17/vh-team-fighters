import { SetMetadata } from "@nestjs/common";
import type { PermissionArea } from "@vh/shared";

export const PERMISSION_KEY = "permission";

/** Route requires `can(actorRole, area)` from the shared permissions matrix. */
export const RequirePermission = (area: PermissionArea) => SetMetadata(PERMISSION_KEY, area);

export const BACKOFFICE_ACCESS_KEY = "backoffice_access";

/** Any backoffice role (SUPER_ADMIN, ADMIN, PRESIDENT, EDITOR). AdminGuard still applies. */
export const RequireBackoffice = () => SetMetadata(BACKOFFICE_ACCESS_KEY, true);