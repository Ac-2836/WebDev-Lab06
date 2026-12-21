import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export const SIGN_TTL_SECONDS = 120;

export interface StorageConfig {
  endpoint?: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
  cdnBaseUrl: string;
}

export interface UploadTarget {
  key: string;
  mimeType: string;
  size: number;
}

export type Storage = ReturnType<typeof createStorage>;

// One S3-compatible client for RustFS (local) and Cloudflare R2 / AWS S3.
export function createStorage(config: StorageConfig) {
  const client = new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    forcePathStyle: config.forcePathStyle,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });

  return {
    /** Presigned PUT; type and exact size are part of the signature. */
    signUpload({ key, mimeType, size }: UploadTarget): Promise<string> {
      const command = new PutObjectCommand({
        Bucket: config.bucket,
        Key: key,
        ContentType: mimeType,
        ContentLength: size,
      });
      return getSignedUrl(client, command, {
        expiresIn: SIGN_TTL_SECONDS,
        // Without this the presigner leaves content-type unsigned.
        signableHeaders: new Set(['content-type', 'content-length']),
      });
    },

    async putObject(key: string, body: Buffer, mimeType: string) {
      await client.send(
        new PutObjectCommand({
          Bucket: config.bucket,
          Key: key,
          Body: body,
          ContentType: mimeType,
        })
      );
    },

    /**
     * First `bytes` bytes of an object (ranged GET, never the whole file)
     * and its stored content type; null when the object does not exist.
     */
    async readHead(
      key: string,
      bytes: number
    ): Promise<{ head: Uint8Array; contentType?: string } | null> {
      try {
        const res = await client.send(
          new GetObjectCommand({
            Bucket: config.bucket,
            Key: key,
            Range: `bytes=0-${bytes - 1}`,
          })
        );
        const head = (await res.Body?.transformToByteArray()) ?? new Uint8Array();
        return { head, contentType: res.ContentType };
      } catch (err) {
        const name = (err as { name?: string }).name;
        if (name === 'NoSuchKey') return null;
        // A range on an empty object: there are no bytes to sniff.
        if (name === 'InvalidRange') return { head: new Uint8Array() };
        throw err;
      }
    },

    async remove(key: string) {
      await client.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
    },

    publicUrl(key: string): string {
      return `${config.cdnBaseUrl}/${key}`;
    },
  };
}

export function storageConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env
): StorageConfig {
  const required = [
    'S3_REGION',
    'S3_BUCKET',
    'S3_ACCESS_KEY_ID',
    'S3_SECRET_ACCESS_KEY',
    'CDN_BASE_URL',
  ] as const;
  const missing = required.filter((name) => !env[name]);
  if (missing.length > 0) {
    throw new Error(`Missing storage env: ${missing.join(', ')}`);
  }
  return {
    endpoint: env.S3_ENDPOINT || undefined,
    region: env.S3_REGION ?? '',
    bucket: env.S3_BUCKET ?? '',
    accessKeyId: env.S3_ACCESS_KEY_ID ?? '',
    secretAccessKey: env.S3_SECRET_ACCESS_KEY ?? '',
    forcePathStyle: env.S3_FORCE_PATH_STYLE === 'true',
    cdnBaseUrl: (env.CDN_BASE_URL ?? '').replace(/\/+$/, ''),
  };
}
