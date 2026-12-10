import {
  MEDIA_CONTENT_TYPES,
  MEDIA_CONTENT_TYPE_MESSAGE,
  MEDIA_EXT_BY_TYPE,
  MEDIA_FOLDERS,
  MEDIA_MAX_BYTES,
  MEDIA_SIZE_MESSAGE,
  isMediaKey,
  type MediaContentType,
} from "./media-folders";
import { BadRequestException, Injectable, Logger, OnModuleInit } from "@nestjs/common";
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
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

function createS3Client(): S3Client {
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
  private publicUrl: string;
  private includeBucketInPublicUrl: boolean;

  constructor() {
    this.bucket = process.env.S3_BUCKET ?? "vh-media";
    this.publicUrl = process.env.S3_PUBLIC_URL ?? "http://vh-media.web.garage.localhost:3902";
    this.includeBucketInPublicUrl = process.env.S3_PUBLIC_INCLUDE_BUCKET === "true";
    this.client = createS3Client();
  }

  async onModuleInit() {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch {
      try {
        await this.client.send(new CreateBucketCommand({ Bucket: this.bucket }));
      } catch {
        // bucket may already exist or object storage not up yet in cold starts
      }
    }

    await this.ensureBucketPublicAccess();
  }

  /** CORS for browser PUT/GET; website endpoint for anonymous reads (Garage). */
  private async ensureBucketPublicAccess() {
    const isProd = process.env.NODE_ENV === "production";
    const origins = (process.env.S3_CORS_ORIGINS ?? (isProd ? "" : "http://localhost:3000"))
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .filter((o) => o !== "*");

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

  async createPresignedUpload(contentType: string, folder = "uploads", contentLength?: number) {
    const type = contentType.trim().toLowerCase();
    if (!ALLOWED_CONTENT_TYPES.has(type)) {
      throw new BadRequestException(MEDIA_CONTENT_TYPE_MESSAGE);
    }
    if (
      typeof contentLength !== "number" ||
      !Number.isInteger(contentLength) ||
      contentLength < 1 ||
      contentLength > MEDIA_MAX_BYTES
    ) {
      throw new BadRequestException(MEDIA_SIZE_MESSAGE);
    }

    const safeFolder = (folder ?? "uploads").trim().replace(/^\/+|\/+$/g, "");
    if (!ALLOWED_FOLDERS.has(safeFolder)) {
      throw new BadRequestException(
        `folder inválido — permitido: ${[...ALLOWED_FOLDERS].join(", ")}.`,
      );
    }

    const ext = MEDIA_EXT_BY_TYPE[type as MediaContentType];
    const key = `${safeFolder}/${randomUUID()}.${ext}`;
    const command = new PutObjectCommand({
      Bucket: this.bucket,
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
      publicUrl: this.getPublicUrl(key),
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
   * Delete a stored object. Only `avatars/` or `members/` keys that pass isMediaKey() —
   * never gallery/people/CMS folders.
   */
  async deleteObject(key: string): Promise<void> {
    const trimmed = key.trim();
    if (
      !isMediaKey(trimmed) ||
      !(trimmed.startsWith("avatars/") || trimmed.startsWith("members/"))
    ) {
      throw new BadRequestException("Só é permitido apagar objetos em avatars/ ou members/.");
    }
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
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

  /**
   * Best-effort object read for PDF receipts / similar. Returns null when the key is
   * missing, invalid, or storage is unavailable — never throws to the caller.
   */
  async tryGetObjectBuffer(key: string): Promise<Buffer | null> {
    const trimmed = key.trim();
    if (!trimmed || !isMediaKey(trimmed)) return null;
    try {
      const out = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: trimmed }),
      );
      const bytes = await out.Body?.transformToByteArray();
      if (!bytes?.length) return null;
      return Buffer.from(bytes);
    } catch (error) {
      this.logger.warn(`Não foi possível ler o objeto ${trimmed}: ${String(error)}`);
      return null;
    }
  }

  /** Used by /api/ready */
  async pingBucket(): Promise<boolean> {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
      return true;
    } catch {
      return false;
    }
  }
}
