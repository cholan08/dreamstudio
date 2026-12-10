import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { parseContentRange, rangeHeaderValue, type RangeRequest } from './byte-range';
import { checkKey, type StorageBackend, type StoredFile } from './storage.types';

/** Settings for Cloudflare R2 (S3-compatible). Secrets come from the environment only. */
export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
}

const R2_VARIABLES = {
  accountId: 'R2_ACCOUNT_ID',
  accessKeyId: 'R2_ACCESS_KEY_ID',
  secretAccessKey: 'R2_SECRET_ACCESS_KEY',
  bucket: 'R2_BUCKET',
} as const satisfies Record<keyof R2Config, string>;

/** Reads the `R2_*` variables; the error names missing ones (never values). */
export function r2ConfigFromEnv(env: NodeJS.ProcessEnv = process.env): R2Config {
  const values = Object.fromEntries(
    Object.entries(R2_VARIABLES).map(([field, name]) => [field, env[name]?.trim() ?? '']),
  ) as unknown as R2Config;
  const missing = Object.entries(R2_VARIABLES)
    .filter(([field]) => !values[field as keyof R2Config])
    .map(([, name]) => name);
  if (missing.length > 0) {
    throw new Error(`STORAGE_DRIVER=r2 needs these variables: ${missing.join(', ')}`);
  }
  return values;
}

const CONTENT_TYPES: Record<string, string> = {
  glb: 'model/gltf-binary',
  zip: 'application/zip',
  vok: 'application/zip',
  dae: 'model/vnd.collada+xml',
  dxf: 'image/vnd.dxf',
  json: 'application/json',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  mp4: 'video/mp4',
};

const contentTypeFor = (key: string): string =>
  CONTENT_TYPES[key.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';

const statusOf = (error: unknown): number | undefined =>
  (error as { $metadata?: { httpStatusCode?: number } } | null)?.$metadata?.httpStatusCode;

/** Files in a private Cloudflare R2 bucket. The server reads them for the browser (login checked). */
export class R2Storage implements StorageBackend {
  readonly description: string;
  private readonly client: S3Client;

  constructor(private readonly config: R2Config) {
    this.description = `Cloudflare R2 (bucket ${config.bucket})`;
    this.client = new S3Client({
      region: 'auto',
      endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
      // Checksums only where S3 requires them (Cloudflare's advice for the AWS SDK on R2).
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
      // Give up on a silent connection instead of hanging a request forever.
      requestHandler: { connectionTimeout: 10_000, requestTimeout: 120_000 },
    });
  }

  async put(key: string, data: Uint8Array | string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.config.bucket,
        Key: checkKey(key),
        Body: data,
        ContentType: contentTypeFor(key),
      }),
    );
  }

  /** Uploads a file from the disk without loading it into memory (`scripts/copy-to-r2.mjs`). */
  async putFile(key: string, filePath: string, size: number): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.config.bucket,
        Key: checkKey(key),
        Body: createReadStream(filePath),
        ContentLength: size,
        ContentType: contentTypeFor(key),
      }),
    );
  }

  /** Size in bytes, or null when the file is not in the bucket. */
  async sizeOf(key: string): Promise<number | null> {
    try {
      const out = await this.client.send(
        new HeadObjectCommand({ Bucket: this.config.bucket, Key: checkKey(key) }),
      );
      return out.ContentLength ?? 0;
    } catch (error) {
      if (statusOf(error) === 404) return null;
      throw error;
    }
  }

  async remove(key: string): Promise<void> {
    // S3 / R2 answer "deleted" also when the file does not exist.
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.config.bucket, Key: checkKey(key) }),
    );
  }

  async open(key: string, request?: RangeRequest): Promise<StoredFile | null> {
    try {
      const out = await this.client.send(
        new GetObjectCommand({
          Bucket: this.config.bucket,
          Key: checkKey(key),
          Range: request ? rangeHeaderValue(request) : undefined,
        }),
      );
      if (!(out.Body instanceof Readable)) throw new Error('R2 returned no readable file.');
      const partial = parseContentRange(out.ContentRange);
      if (partial) return { stream: out.Body, size: partial.size, range: partial.range };
      return { stream: out.Body, size: out.ContentLength ?? 0 };
    } catch (error) {
      const status = statusOf(error);
      if (status === 404) return null;
      // A range beyond the end of the file: send the whole file instead (as the disk does).
      if (status === 416 && request) return this.open(key);
      throw error;
    }
  }
}
