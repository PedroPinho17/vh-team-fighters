import { Injectable, OnApplicationShutdown } from "@nestjs/common";
import { closeAuthPool } from "./auth";

/** Closes the Better Auth pg pool when Nest shuts down (needs enableShutdownHooks). */
@Injectable()
export class AuthPoolShutdown implements OnApplicationShutdown {
  async onApplicationShutdown(): Promise<void> {
    await closeAuthPool();
  }
}
