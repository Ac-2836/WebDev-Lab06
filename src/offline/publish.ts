import { createPost, putWithProgress, requestSignature } from '../api/upload.ts';
import type { Post } from '../types/post.ts';

interface Publish {
  file: File;
  caption: string;
  clientRequestId: string;
}

// sign -> direct PUT to object storage -> POST the CDN URL to the API.
// Shared by the form and the queue flush; its own module so tests that mock
// the three steps also mock this sequence.
export async function publishUpload(
  { file, caption, clientRequestId }: Publish,
  token: string,
  onProgress: (fraction: number) => void = () => {},
  signal?: AbortSignal
): Promise<Post> {
  const { uploadUrl, publicUrl } = await requestSignature(file, token, signal);
  await putWithProgress(uploadUrl, file, onProgress, signal);
  return createPost({ caption, mediaUrl: publicUrl, clientRequestId }, token, signal);
}
