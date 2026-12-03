import { SetMetadata } from "@nestjs/common";
import { UserRole } from "@vh/database";

export const ROLES_KEY = "roles";

/** Restrict a route to one or more backoffice roles (SUPER_ADMIN always passes). */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
