import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AssistantSqlScopeView, AuditLog } from "@vh/database";
import { AuditService } from "../billing/audit.service";
import { AssistantSqlService } from "./assistant-sql.service";
import { AssistantSqlAllowlistService } from "./sql-allowlist.service";
import { AssistantSqlExecutor } from "./sql-executor";

/**
 * Read-only SQL over the assistant views, shared by the internal assistant and the public
 * chat. One instance of the access cache for both, so a change saved in «Acessos do
 * assistente» reaches both. Reads nothing but the views (as the scope's NOLOGIN role) and
 * the per-scope access rows; writes only those rows and their audit entry.
 */
@Module({
  imports: [TypeOrmModule.forFeature([AssistantSqlScopeView, AuditLog])],
  providers: [AssistantSqlExecutor, AssistantSqlAllowlistService, AssistantSqlService, AuditService],
  exports: [AssistantSqlService, AssistantSqlAllowlistService],
})
export class AssistantSqlModule {}
