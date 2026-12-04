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
import { ContentTranslationResolver } from "../content-translations/content-translation.resolver";

/**
 * Set on a public response whose translation is incomplete (DeepL configured but down or
 * out of quota). The web app never keeps such a response in its long-lived cache.
 */
export const TRANSLATION_STATUS_HEADER = "X-VH-Translation";
export const TRANSLATION_FALLBACK = "fallback";

type HeaderTarget = { setHeader?: (name: string, value: string) => unknown; headersSent?: boolean };

@Injectable()
export class PublicLocaleInterceptor implements NestInterceptor {
  private readonly logger = new Logger(PublicLocaleInterceptor.name);

  constructor(
    @Inject(ContentTranslationResolver) private readonly resolver: ContentTranslationResolver,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<{
      path?: string;
      url?: string;
      query?: Record<string, unknown>;
    }>();
    const path = (req.path ?? req.url ?? "").split("?")[0];
    const fields = publicTextFields(path);
    if (!fields) return next.handle();
    const locale = parsePublicLocale(req.query?.lang);
    if (locale === "pt") return next.handle();
    const res = http.getResponse<HeaderTarget | undefined>();
    const markFallback = () => {
      if (res?.setHeader && !res.headersSent) {
        res.setHeader(TRANSLATION_STATUS_HEADER, TRANSLATION_FALLBACK);
      }
    };
    return next.handle().pipe(
      mergeMap(async (data) => {
        try {
          const result = await this.resolver.localize(data, path, locale, fields);
          if (!result.complete) markFallback();
          return result.value;
        } catch (error) {
          this.logger.warn(
            `Tradução pública ignorada (${error instanceof Error ? error.name : "erro"}).`,
          );
          markFallback();
          return data;
        }
      }),
    );
  }
}
