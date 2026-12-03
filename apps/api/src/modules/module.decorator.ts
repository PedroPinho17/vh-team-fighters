import { SetMetadata } from "@nestjs/common";
import type { ModuleFlagKey } from "@vh/database";

export const REQUIRE_MODULE_KEY = "require_module";

/** Require the named ModuleFlag to be enabled (ModuleFlagGuard). */
export const RequireModule = (key: ModuleFlagKey) =>
  SetMetadata(REQUIRE_MODULE_KEY, key);
