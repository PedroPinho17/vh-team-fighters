import {
  CV_CONTENT_TYPE,
  CV_EXT,
  CV_IMAGE_IN_CVS_MESSAGE,
  CV_KEY_INVALID_MESSAGE,
  CV_MAGIC,
  CV_MAGIC_MESSAGE,
  CV_MAX_BYTES,
  CV_OWNER_INVALID_MESSAGE,
  CV_OWNER_REQUIRED_MESSAGE,
  CV_PDF_FOLDER_MESSAGE,
  CV_PERSON_NOT_FOUND_MESSAGE,
  CV_SIZE_MESSAGE,
  MEDIA_CONTENT_TYPES,
  MEDIA_CONTENT_TYPE_MESSAGE,
  MEDIA_EXT_BY_TYPE,
  MEDIA_FOLDERS,
  MEDIA_MAX_BYTES,
  MEDIA_SIZE_MESSAGE,
  PERSON_CAREER_COACH_ONLY,
  VIDEO_CONTENT_TYPES,
  VIDEO_EXT_BY_TYPE,
  VIDEO_FOLDERS,
  VIDEO_FOLDER_MESSAGE,
  VIDEO_FORMAT_MESSAGE,
  VIDEO_KEY_INVALID_MESSAGE,
  VIDEO_MAX_BYTES,
  VIDEO_SIZE_MESSAGE,
  isVideoKey,
  sniffVideoType,
  type VideoContentType,
  isBrandingKey,
  isCvKey,
  isMediaKey,
  isPrivateKey,
  type MediaContentType,
} from "./media-folders";
import { ensureGarageGlobalAlias, garageAdminConfig } from "./garage-admin";
import { BadRequestException, Injectable, Logger, OnModuleInit, Optional } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Person, PersonRole } from "@vh/database";
import type { Repository } from "typeorm";
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutBucketCorsCommand,
  PutBucketWebsiteCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "crypto";
import sharp from "sharp";

const ALLOWED_CONTENT_TYPES = new Set<string>(MEDIA_CONTENT_TYPES);

const ALLOWED_FOLDERS = new Set<string>(MEDIA_FOLDERS);

const VIDEO_TYPES = new Set<string>(VIDEO_CONTENT_TYPES);

const VIDEO_FOLDER_SET = new Set<string>(VIDEO_FOLDERS);

/** Example / placeholder credentials that must never ship to real production. */
export const FORBIDDEN_S3_ACCESS_KEYS = new Set([
  "minioadmin",
  "GKabcdef0123456789abcdef01234567",
]);

export const FORBIDDEN_S3_SECRET_KEYS = new Set([
  "minioadmin",
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
]);

function requireS3Creds(): { accessKeyId: string; secretAccessKey: string } {
  const accessKeyId = process.env.S3_ACCESS_KEY?.trim();
  const secretAccessKey = process.env.S3_SECRET_KEY?.trim();
  const isProd = process.env.NODE_ENV === "production";

  if (!accessKeyId || !secretAccessKey) {
    if (isProd) {
      throw new Error("S3_ACCESS_KEY e S3_SECRET_KEY são obrigatórios em produção.");
    }
    return { accessKeyId: "minioadmin", secretAccessKey: "minioadmin" };
  }

  if (
    isProd &&
    (FORBIDDEN_S3_ACCESS_KEYS.has(accessKeyId) ||
      FORBIDDEN_S3_SECRET_KEYS.has(secretAccessKey))
  ) {
    throw new Error(
      "Credenciais S3 de exemplo / por omissão não são permitidas em produção.",
    );
  }

  return { accessKeyId, secretAccessKey };
}

export function createS3Client(): S3Client {
  return new S3Client({
    region: process.env.S3_REGION ?? "us-east-1",
    endpoint: process.env.S3_ENDPOINT,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
    credentials: requireS3Creds(),
    // AWS SDK v3 default flexible checksums break Garage/R2 presigned PUTs
    // (x-amz-checksum-crc32 of an empty body → InvalidDigest).
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
}

@Injectable()
export class MediaService implements OnModuleInit {
  private readonly logger = new Logger(MediaService.name);
  private client: S3Client;
  private bucket: string;
  /** athletes' photos, CVs and assistant documents: never readable anonymously. */
  private privateBucket: string;
  private publicUrl: string;
  private includeBucketInPublicUrl: boolean;
  private readonly people: Repository<Person> | null;

  constructor(
    @Optional() @InjectRepository(Person) people: Repository<Person> | null = null,
  ) {
    this.people = people;
    this.bucket = process.env.S3_BUCKET ?? "vh-media";
    this.privateBucket = process.env.S3_PRIVATE_BUCKET?.trim() || DEFAULT_PRIVATE_BUCKET;
    this.publicUrl = process.env.S3_PUBLIC_URL ?? "http://vh-media.web.garage.localhost:3902";
    this.includeBucketInPublicUrl = process.env.S3_PUBLIC_INCLUDE_BUCKET === "true";
    this.client = createS3Client();
  }

  async onModuleInit() {
    await this.ensureBucket(this.bucket);
    await this.ensureBucketPublicAccess();
    if (this.privateBucket !== this.bucket) {
      await this.ensureBucket(this.privateBucket);
      await this.ensurePrivateBucketGlobalAlias();
      await this.ensurePrivateBucketCors();
    }
  }

  /** Garage only (GARAGE_ADMIN_*): without a global alias the browser's CORS preflight fails. */
  private async ensurePrivateBucketGlobalAlias() {
    const config = garageAdminConfig();
    const accessKeyId = process.env.S3_ACCESS_KEY?.trim();
    if (!config || !accessKeyId) return;
    try {
      const result = await ensureGarageGlobalAlias(config, this.privateBucket, accessKeyId);
      if (result === "aliased") this.logger.log(`Bucket ${this.privateBucket}: alias global criado no Garage.`);
      if (result === "not-found") {
        this.logger.warn(`Bucket ${this.privateBucket} não encontrado na API de administração do Garage.`);
      }
    } catch (error) {
      this.logger.warn(`Alias global do bucket ${this.privateBucket} falhou: ${String(error)}`);
    }
  }

  private async ensureBucket(bucket: string) {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: bucket }));
    } catch {
      try {
        await this.client.send(new CreateBucketCommand({ Bucket: bucket }));
      } catch {
        // bucket may already exist or object storage not up yet in cold starts
      }
    }
  }

  /** Bucket that holds this key: private folders go to S3_PRIVATE_BUCKET. */
  bucketFor(key: string): string {
    return isPrivateKey(key) ? this.privateBucket : this.bucket;
  }

  private corsOrigins(): string[] {
    const isProd = process.env.NODE_ENV === "production";
    return (process.env.S3_CORS_ORIGINS ?? (isProd ? "" : "http://localhost:3000"))
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .filter((o) => o !== "*");
  }

  /**
   * Private bucket: CORS for the browser's presigned PUT only (no GET), and no website
   * configuration, so nothing in it is ever served without the API.
   */
  private async ensurePrivateBucketCors() {
    const origins = this.corsOrigins();
    if (origins.length === 0) return;
    try {
      await this.client.send(
        new PutBucketCorsCommand({
          Bucket: this.privateBucket,
          CORSConfiguration: {
            CORSRules: [
              {
                AllowedOrigins: origins,
                AllowedMethods: ["PUT"],
                AllowedHeaders: ["*"],
                ExposeHeaders: ["ETag"],
                MaxAgeSeconds: 3600,
              },
            ],
          },
        }),
      );
    } catch {
      // R2/S3 may already have CORS via console; ignore transient failures
    }
  }

  /** CORS for browser PUT/GET; website endpoint for anonymous reads (Garage). */
  private async ensureBucketPublicAccess() {
    const origins = this.corsOrigins();

    if (origins.length === 0) {
      // Produção: assertProductionEnv já exige S3_CORS_ORIGINS. Local sem env: skip CORS.
      return;
    }

    try {
      await this.client.send(
        new PutBucketCorsCommand({
          Bucket: this.bucket,
          CORSConfiguration: {
            CORSRules: [
              {
                AllowedOrigins: origins,
                AllowedMethods: ["GET", "PUT", "HEAD"],
                AllowedHeaders: ["*"],
                ExposeHeaders: ["ETag", "x-amz-request-id"],
                MaxAgeSeconds: 3600,
              },
            ],
          },
        }),
      );
    } catch {
      // R2/S3 may already have CORS via console; ignore transient failures
    }

    if (process.env.S3_ENABLE_WEBSITE === "false") return;

    try {
      await this.client.send(
        new PutBucketWebsiteCommand({
          Bucket: this.bucket,
          WebsiteConfiguration: {
            IndexDocument: { Suffix: "index.html" },
          },
        }),
      );
    } catch {
      // R2 public buckets use a different public URL; website API may be unsupported
    }
  }

  async createPresignedUpload(
    contentType: string,
    folder = "uploads",
    contentLength?: number,
    ownerId?: string,
  ) {
    const type = contentType.trim().toLowerCase();
    const safeFolder = (folder ?? "uploads").trim().replace(/^\/+|\/+$/g, "");
    if (!ALLOWED_FOLDERS.has(safeFolder)) {
      throw new BadRequestException(
        `folder inválido — permitido: ${[...ALLOWED_FOLDERS].join(", ")}.`,
      );
    }

    const isCvFolder = safeFolder === "cvs";
    const isVideo = VIDEO_TYPES.has(type);
    if (isVideo) {
      if (!VIDEO_FOLDER_SET.has(safeFolder)) throw new BadRequestException(VIDEO_FOLDER_MESSAGE);
    } else if (isCvFolder) {
      if (type !== CV_CONTENT_TYPE) {
        throw new BadRequestException(CV_IMAGE_IN_CVS_MESSAGE);
      }
    } else if (type === CV_CONTENT_TYPE) {
      throw new BadRequestException(CV_PDF_FOLDER_MESSAGE);
    } else if (!ALLOWED_CONTENT_TYPES.has(type)) {
      throw new BadRequestException(MEDIA_CONTENT_TYPE_MESSAGE);
    }

    const maxBytes = isVideo ? VIDEO_MAX_BYTES : isCvFolder ? CV_MAX_BYTES : MEDIA_MAX_BYTES;
    const sizeMessage = isVideo ? VIDEO_SIZE_MESSAGE : isCvFolder ? CV_SIZE_MESSAGE : MEDIA_SIZE_MESSAGE;
    if (
      typeof contentLength !== "number" ||
      !Number.isInteger(contentLength) ||
      contentLength < 1 ||
      contentLength > maxBytes
    ) {
      throw new BadRequestException(sizeMessage);
    }

    let key: string;
    if (isCvFolder) {
      const owner = ownerId?.trim() ?? "";
      if (!owner) throw new BadRequestException(CV_OWNER_REQUIRED_MESSAGE);
      if (!/^[A-Za-z0-9._-]+$/.test(owner)) {
        throw new BadRequestException(CV_OWNER_INVALID_MESSAGE);
      }
      if (!this.people) {
        throw new BadRequestException(CV_PERSON_NOT_FOUND_MESSAGE);
      }
      const person = await this.people.findOneBy({ id: owner });
      if (!person) throw new BadRequestException(CV_PERSON_NOT_FOUND_MESSAGE);
      if (person.role !== PersonRole.COACH) {
        throw new BadRequestException(PERSON_CAREER_COACH_ONLY);
      }
      // Person-scoped: confirmCv rejects keys that are not `cvs/{personId}_…`.
      key = `cvs/${owner}_${randomUUID()}.${CV_EXT}`;
    } else if (isVideo) {
      key = `${safeFolder}/${randomUUID()}.${VIDEO_EXT_BY_TYPE[type as VideoContentType]}`;
    } else {
      const ext = MEDIA_EXT_BY_TYPE[type as MediaContentType];
      key = `${safeFolder}/${randomUUID()}.${ext}`;
    }
    const command = new PutObjectCommand({
      Bucket: this.bucketFor(key),
      Key: key,
      ContentType: type,
      ContentLength: contentLength,
    });
    // Bind Content-Type and Content-Length into the signature: a PUT of text/html, or of
    // a larger file than the one validated here, fails with 403 SignatureDoesNotMatch.
    const uploadUrl = await getSignedUrl(this.client, command, {
      expiresIn: 600,
      signableHeaders: new Set(["content-type", "content-length"]),
    });
    return {
      key,
      uploadUrl,
      // Private keys have no public URL: the backoffice reads them through the API.
      publicUrl: isPrivateKey(key) ? null : this.getPublicUrl(key),
    };
  }

  /** webp/avif → PNG in storage (better client support); jpg/png keys unchanged. */
  async ensureEmailSafeImage(key: string): Promise<string> {
    const trimmed = key.trim();
    if (!isMediaKey(trimmed)) {
      throw new BadRequestException("Chave de imagem inválida.");
    }
    const lower = trimmed.toLowerCase();
    if (/\.(jpe?g|png)$/.test(lower)) return trimmed;
    if (!/\.(webp|avif)$/.test(lower)) return trimmed;

    if (isPrivateKey(trimmed)) throw new BadRequestException("Chave de imagem inválida.");
    const out = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: trimmed }));
    const bytes = await out.Body?.transformToByteArray();
    if (!bytes?.length) throw new BadRequestException("Não foi possível ler a imagem.");
    const png = await sharp(Buffer.from(bytes)).png().toBuffer();
    const newKey = trimmed.replace(/\.(webp|avif)$/i, "-email.png");
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: newKey,
        Body: png,
        ContentType: "image/png",
      }),
    );
    return newKey;
  }

  getPublicUrl(key: string) {
    const base = this.publicUrl.replace(/\/$/, "");
    if (this.includeBucketInPublicUrl) {
      return `${base}/${this.bucket}/${key}`;
    }
    return `${base}/${key}`;
  }

  /**
   * Delete a stored object. Only `avatars/`, `members/` or `cvs/` keys that pass isMediaKey() —
   * never gallery/people/CMS folders.
   */
  async deleteObject(key: string): Promise<void> {
    const trimmed = key.trim();
    if (
      !isMediaKey(trimmed) ||
      !(
        trimmed.startsWith("avatars/") ||
        trimmed.startsWith("members/") ||
        trimmed.startsWith("cvs/")
      )
    ) {
      throw new BadRequestException(
        "Só é permitido apagar objetos em avatars/, members/ ou cvs/.",
      );
    }
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucketFor(trimmed),
        Key: trimmed,
      }),
    );
  }

  /** Best-effort avatar cleanup — logs and swallows S3 failures. */
  async tryDeleteAvatar(key: string | null | undefined): Promise<void> {
    if (!key) return;
    try {
      await this.deleteObject(key);
    } catch (error) {
      this.logger.warn(`Falha ao apagar avatar ${key}: ${String(error)}`);
    }
  }

  /**
   * Ensure a media object exists in the bucket (HeadObject).
   * Throws BadRequest (pt-PT) when the key is missing or storage is unavailable.
   */
  async assertObjectExists(key: string): Promise<void> {
    const trimmed = key.trim();
    try {
      await this.client.send(new HeadObjectCommand({ Bucket: this.bucketFor(trimmed), Key: trimmed }));
    } catch {
      throw new BadRequestException(
        "A imagem indicada não existe no armazenamento. Carrega a imagem outra vez.",
      );
    }
  }

  /**
   * Best-effort branding cleanup — only `branding/` keys that pass isMediaKey.
   * Skips when `key` still appears in `stillReferenced`. Uses a dedicated DeleteObject
   * path (branding is not on the general deleteObject allowlist). Logs and swallows failures.
   */
  async tryDeleteBrandingIfUnreferenced(
    key: string | null | undefined,
    stillReferenced: Iterable<string | null | undefined>,
  ): Promise<void> {
    if (!key) return;
    const trimmed = key.trim();
    if (!isBrandingKey(trimmed)) return;

    const refs = new Set(
      [...stillReferenced]
        .map((v) => (typeof v === "string" ? v.trim() : ""))
        .filter(Boolean),
    );
    if (refs.has(trimmed)) return;

    try {
      await this.client.send(
        new DeleteObjectCommand({
          Bucket: this.bucket,
          Key: trimmed,
        }),
      );
    } catch (error) {
      this.logger.warn(`Falha ao apagar branding ${trimmed}: ${String(error)}`);
    }
  }

  /**
   * After the browser PUT a gallery video: the object must exist, fit the size limit and
   * really be mp4/webm (first bytes), matching its extension. Anything else is deleted and
   * refused (pt-PT), so the public bucket never serves a disguised file.
   */
  async assertVideoObjectValid(key: string): Promise<void> {
    const trimmed = key.trim();
    if (!isVideoKey(trimmed)) throw new BadRequestException(VIDEO_KEY_INVALID_MESSAGE);
    let size = 0;
    try {
      const head = await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: trimmed }));
      size = head.ContentLength ?? 0;
    } catch {
      throw new BadRequestException(VIDEO_KEY_INVALID_MESSAGE);
    }
    if (!Number.isInteger(size) || size < 1 || size > VIDEO_MAX_BYTES) {
      await this.tryDeleteVideo(trimmed);
      throw new BadRequestException(VIDEO_SIZE_MESSAGE);
    }
    let header: Uint8Array = new Uint8Array();
    try {
      const out = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: trimmed, Range: "bytes=0-15" }),
      );
      header = (await out.Body?.transformToByteArray()) ?? new Uint8Array();
    } catch (error) {
      this.logger.warn(`GetObject falhou para o vídeo ${trimmed}: ${String(error)}`);
    }
    const expected: VideoContentType = trimmed.endsWith(".webm") ? "video/webm" : "video/mp4";
    if (sniffVideoType(header) !== expected) {
      await this.tryDeleteVideo(trimmed);
      throw new BadRequestException(VIDEO_FORMAT_MESSAGE);
    }
  }

  /** Best-effort delete of a gallery video (`gallery/….mp4|webm` only). */
  async tryDeleteVideo(key: string | null | undefined): Promise<void> {
    if (!key || !isVideoKey(key.trim())) return;
    try {
      await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key.trim() }));
    } catch (error) {
      this.logger.warn(`Falha ao apagar vídeo ${key}: ${String(error)}`);
    }
  }

  /** Best-effort athlete photo cleanup (`members/…`) — logs and swallows S3 failures. */
  async tryDeleteMemberPhoto(key: string | null | undefined): Promise<void> {
    if (!key) return;
    const trimmed = key.trim();
    if (!trimmed.startsWith("members/")) return;
    try {
      await this.deleteObject(trimmed);
    } catch (error) {
      this.logger.warn(`Falha ao apagar fotografia do atleta ${trimmed}: ${String(error)}`);
    }
  }

  /** Best-effort CV PDF cleanup (`cvs/…`) — logs and swallows S3 failures. */
  async tryDeleteCv(key: string | null | undefined): Promise<void> {
    if (!key) return;
    const trimmed = key.trim();
    if (!trimmed.startsWith("cvs/")) return;
    try {
      await this.deleteObject(trimmed);
    } catch (error) {
      this.logger.warn(`Falha ao apagar CV ${trimmed}: ${String(error)}`);
    }
  }

  /**
   * After a client PUT to a presigned `cvs/` URL: verify size and `%PDF-` magic.
   * Invalid objects are deleted and a BadRequest is thrown (pt-PT).
   */
  async assertCvObjectValid(key: string): Promise<{ key: string; size: number }> {
    const trimmed = key.trim();
    if (!isCvKey(trimmed)) {
      throw new BadRequestException(CV_KEY_INVALID_MESSAGE);
    }

    let size = 0;
    try {
      const head = await this.client.send(
        new HeadObjectCommand({ Bucket: this.privateBucket, Key: trimmed }),
      );
      size = head.ContentLength ?? 0;
    } catch (error) {
      this.logger.warn(`HeadObject falhou para CV ${trimmed}: ${String(error)}`);
      throw new BadRequestException(CV_KEY_INVALID_MESSAGE);
    }

    if (!Number.isInteger(size) || size < 1 || size > CV_MAX_BYTES) {
      await this.tryDeleteCv(trimmed);
      throw new BadRequestException(CV_SIZE_MESSAGE);
    }

    let header: Buffer;
    try {
      const out = await this.client.send(
        new GetObjectCommand({
          Bucket: this.privateBucket,
          Key: trimmed,
          Range: `bytes=0-${CV_MAGIC.length - 1}`,
        }),
      );
      const bytes = await out.Body?.transformToByteArray();
      header = Buffer.from(bytes ?? []);
    } catch (error) {
      this.logger.warn(`GetObject falhou para CV ${trimmed}: ${String(error)}`);
      await this.tryDeleteCv(trimmed);
      throw new BadRequestException(CV_MAGIC_MESSAGE);
    }

    if (
      header.length < CV_MAGIC.length ||
      !header.subarray(0, CV_MAGIC.length).equals(CV_MAGIC)
    ) {
      await this.tryDeleteCv(trimmed);
      throw new BadRequestException(CV_MAGIC_MESSAGE);
    }

    return { key: trimmed, size };
  }

  /**
   * Best-effort object read for PDF receipts / similar. Returns null when the key is
   * missing, invalid, or storage is unavailable — never throws to the caller.
   */
  async tryGetObjectBuffer(key: string): Promise<Buffer | null> {
    const trimmed = key.trim();
    if (!trimmed || !isMediaKey(trimmed)) return null;
    try {
      const out = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucketFor(trimmed), Key: trimmed }),
      );
      const bytes = await out.Body?.transformToByteArray();
      if (!bytes?.length) return null;
      return Buffer.from(bytes);
    } catch (error) {
      this.logger.warn(`Não foi possível ler o objeto ${trimmed}: ${String(error)}`);
      return null;
    }
  }

  /**
   * Private object for the backoffice (athlete photo, CV). Null when the key is not a
   * private key, is missing, or storage is down.
   */
  async getPrivateObject(
    key: string,
  ): Promise<{ body: Buffer; contentType: string | undefined } | null> {
    const trimmed = key.trim();
    if (!isMediaKey(trimmed) || !isPrivateKey(trimmed)) return null;
    try {
      const out = await this.client.send(
        new GetObjectCommand({ Bucket: this.privateBucket, Key: trimmed }),
      );
      const bytes = await out.Body?.transformToByteArray();
      if (!bytes?.length) return null;
      return { body: Buffer.from(bytes), contentType: out.ContentType };
    } catch {
      return null;
    }
  }

  /** Used by /api/ready: both buckets must answer. */
  async pingBucket(): Promise<boolean> {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
      if (this.privateBucket !== this.bucket) {
        await this.client.send(new HeadBucketCommand({ Bucket: this.privateBucket }));
      }
      return true;
    } catch {
      return false;
    }
  }

  /**
   * «Documentos do assistente»: stores a PDF the API already checked, under a random key in
   * `assistant-docs/` (never offered by presign, never shown to anyone, served only by the
   * API). Returns the key.
   */
  async putAssistantDocument(body: Buffer): Promise<string> {
    const key = `${ASSISTANT_DOC_FOLDER}/${randomUUID()}.pdf`;
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.privateBucket,
        Key: key,
        Body: body,
        ContentType: CV_CONTENT_TYPE,
        ContentLength: body.length,
        ContentDisposition: "inline",
      }),
    );
    return key;
  }

  /** Reads an assistant document; null when the key is invalid, missing or storage is down. */
  async getAssistantDocument(key: string): Promise<Buffer | null> {
    if (!isAssistantDocKey(key)) return null;
    try {
      const out = await this.client.send(new GetObjectCommand({ Bucket: this.privateBucket, Key: key }));
      const bytes = await out.Body?.transformToByteArray();
      return bytes?.length ? Buffer.from(bytes) : null;
    } catch (error) {
      this.logger.warn(`Não foi possível ler o documento ${key}: ${String(error)}`);
      return null;
    }
  }

  /** Best-effort delete of an assistant document (logs and swallows storage failures). */
  async tryDeleteAssistantDocument(key: string | null | undefined): Promise<void> {
    if (!key || !isAssistantDocKey(key)) return;
    try {
      await this.client.send(new DeleteObjectCommand({ Bucket: this.privateBucket, Key: key }));
    } catch (error) {
      this.logger.warn(`Falha ao apagar documento ${key}: ${String(error)}`);
    }
  }
}

export const ASSISTANT_DOC_FOLDER = "assistant-docs";

/** Private bucket when S3_PRIVATE_BUCKET is not set (development only; required in production). */
export const DEFAULT_PRIVATE_BUCKET = "vh-private";

/** `assistant-docs/<uuid>.pdf` only. */
export function isAssistantDocKey(value: string): boolean {
  return /^assistant-docs\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$/.test(value);
}
