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
  publicBaseUrl: string;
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
    /** Presigned PUT; content type and exact size are signed. */
    signUpload(target: { key: string; contentType: string; size: number }) {
      const command = new PutObjectCommand({
        Bucket: config.bucket,
        Key: target.key,
        ContentType: target.contentType,
        ContentLength: target.size,
      });
      return getSignedUrl(client, command, {
        expiresIn: SIGN_TTL_SECONDS,
        // Without this the presigner leaves content-type unsigned.
        signableHeaders: new Set(['content-type', 'content-length']),
      });
    },
    /** First bytes of an object by ranged GET; null when it is missing. */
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
        if (name === 'InvalidRange') return { head: new Uint8Array() };
        throw err;
      }
    },
    async remove(key: string) {
      await client.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
    },
    publicUrl(key: string) {
      return `${config.publicBaseUrl}/${key}`;
    },
  };
}

export function storageConfigFromEnv(env = process.env): StorageConfig {
  const required = [
    'S3_REGION',
    'S3_BUCKET',
    'S3_ACCESS_KEY_ID',
    'S3_SECRET_ACCESS_KEY',
    'MEDIA_PUBLIC_URL',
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
    publicBaseUrl: (env.MEDIA_PUBLIC_URL ?? '').replace(/\/+$/, ''),
  };
}
