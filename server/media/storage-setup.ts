// npm run storage:setup: creates the bucket, a public-read policy for
// objects and CORS for the client origin. Safe to run more than once.
import {
  CreateBucketCommand,
  PutBucketCorsCommand,
  PutBucketPolicyCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { storageConfigFromEnv } from './storage.ts';

const config = storageConfigFromEnv();
const origin = process.env.CLIENT_ORIGIN;
if (!origin) throw new Error('CLIENT_ORIGIN missing');

const client = new S3Client({
  endpoint: config.endpoint,
  region: config.region,
  forcePathStyle: config.forcePathStyle,
  credentials: {
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
  },
});
const Bucket = config.bucket;

try {
  await client.send(new CreateBucketCommand({ Bucket }));
  console.log(`created bucket ${Bucket}`);
} catch (err) {
  const name = (err as Error).name;
  if (name !== 'BucketAlreadyOwnedByYou' && name !== 'BucketAlreadyExists') {
    throw err;
  }
  console.log(`bucket ${Bucket} already exists`);
}

// Anyone may read objects (the feed shows them); nobody may list or write.
await client.send(
  new PutBucketPolicyCommand({
    Bucket,
    Policy: JSON.stringify({
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Allow',
          Principal: { AWS: ['*'] },
          Action: ['s3:GetObject'],
          Resource: [`arn:aws:s3:::${Bucket}/*`],
        },
      ],
    }),
  })
);

// Browsers may PUT only from the client origin, with the signed headers.
await client.send(
  new PutBucketCorsCommand({
    Bucket,
    CORSConfiguration: {
      CORSRules: [
        {
          AllowedOrigins: origin.split(',').map((o) => o.trim()),
          AllowedMethods: ['PUT', 'GET'],
          AllowedHeaders: ['content-type'],
          MaxAgeSeconds: 3000,
        },
      ],
    },
  })
);
console.log(`public-read policy and CORS for ${origin} set on ${Bucket}`);
