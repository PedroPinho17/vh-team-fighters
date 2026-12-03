import {
  CallHandler,
  ExecutionContext,
  Inject,
  Injectable,
  Logger,
  NestInterceptor,
} from "@nestjs/common";
import { Observable, mergeMap } from "rxjs";
import { parsePublicLocale } from "./public-locale";
import { publicTextFields } from "./public-text-fields";
import { TranslateService } from "./translate.service";

@Injectable()
export class PublicLocaleInterceptor implements NestInterceptor {
  private readonly logger = new Logger(PublicLocaleInterceptor.name);

  constructor(@Inject(TranslateService) private readonly translate: TranslateService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<{
      path?: string;
      url?: string;
      query?: Record<string, unknown>;
    }>();
    const path = (req.path ?? req.url ?? "").split("?")[0];
    const fields = publicTextFields(path);
    if (!fields) return next.handle();
    const locale = parsePublicLocale(req.query?.lang);
    if (locale === "pt") return next.handle();
    return next.handle().pipe(
      mergeMap(async (data) => {
        try {
          return await this.translate.localize(data, locale, fields);
        } catch (error) {
          this.logger.warn(
            `Tradução pública ignorada (${error instanceof Error ? error.name : "erro"}).`,
          );
          return data;
        }
      }),
    );
  }
}
