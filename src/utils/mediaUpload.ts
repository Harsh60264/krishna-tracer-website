import { getMediaFileMetadataError } from './mediaValidation';

export interface UploadedMedia {
  url: string;
  filename: string;
  size: number;
}

interface UploadUrlResponse {
  mode?: unknown;
  uploadUrl?: unknown;
  filename?: unknown;
  size?: unknown;
  error?: unknown;
}

interface UploadResponse {
  url?: unknown;
  filename?: unknown;
  size?: unknown;
  error?: unknown;
}

async function readJsonResponse<T extends UploadUrlResponse | UploadResponse>(response: Response): Promise<T> {
  try {
    return await response.json() as T;
  } catch {
    throw new Error('The upload response was not understood. Please retry.');
  }
}

function getErrorMessage(data: { error?: unknown }, fallback: string): string {
  return typeof data.error === 'string' && data.error.length > 0 ? data.error : fallback;
}

function uploadWithProgress(
  file: File,
  url: string,
  method: 'POST' | 'PUT',
  onProgress: (progress: number) => void,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open(method, url);
    request.timeout = 120_000;
    if (method === 'PUT') {
      request.setRequestHeader('Content-Type', file.type);
      request.setRequestHeader('cache-control', 'max-age=3600');
    }
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    request.onerror = () => reject(new Error('Upload failed because the server could not be reached. Please retry.'));
    request.ontimeout = () => reject(new Error('The upload took too long. Please check your connection and retry.'));
    request.onload = () => {
      if (request.status < 200 || request.status >= 300) {
        let responseError: string | null = null;
        try {
          const data = JSON.parse(request.responseText) as { error?: unknown; message?: unknown };
          if (typeof data.error === 'string') responseError = data.error;
          else if (typeof data.message === 'string') responseError = data.message;
        } catch {
          responseError = null;
        }
        reject(new Error(
          responseError || `Media storage rejected the upload (HTTP ${request.status}). Check the file and retry.`,
        ));
        return;
      }
      resolve(request.responseText);
    };

    if (method === 'POST') {
      const formData = new FormData();
      formData.append('image', file);
      request.send(formData);
    } else {
      request.send(file);
    }
  });
}

function toUploadedMedia(data: UploadResponse, fallbackSize: number): UploadedMedia {
  if (typeof data.url !== 'string' || typeof data.filename !== 'string') {
    throw new Error('The upload response was missing the saved media details. Please retry.');
  }
  return {
    url: data.url,
    filename: data.filename,
    size: typeof data.size === 'number' && Number.isSafeInteger(data.size) ? data.size : fallbackSize,
  };
}

export async function uploadMediaFile(
  file: File,
  onProgress: (progress: number) => void = () => undefined,
): Promise<UploadedMedia> {
  const metadataError = getMediaFileMetadataError(file.name, file.type, file.size);
  if (metadataError) throw new Error(metadataError);

  const urlResponse = await fetch('/api/admin/media/upload-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename: file.name, mimeType: file.type, size: file.size }),
  });
  const uploadDetails = await readJsonResponse<UploadUrlResponse>(urlResponse);
  if (!urlResponse.ok) {
    throw new Error(getErrorMessage(uploadDetails, 'Could not prepare the media upload. Please retry.'));
  }

  if (uploadDetails.mode === 'proxy') {
    const proxyResponse = await uploadWithProgress(file, '/api/admin/upload', 'POST', onProgress);
    let uploaded: UploadResponse;
    try {
      uploaded = JSON.parse(proxyResponse) as UploadResponse;
    } catch {
      throw new Error('The upload response was not understood. Please retry.');
    }
    if (typeof uploaded.error === 'string') throw new Error(uploaded.error);
    return toUploadedMedia(uploaded, file.size);
  }

  if (uploadDetails.mode !== 'signed' || typeof uploadDetails.uploadUrl !== 'string' ||
      typeof uploadDetails.filename !== 'string') {
    throw new Error('The upload service returned invalid upload details. Please retry.');
  }

  await uploadWithProgress(file, uploadDetails.uploadUrl, 'PUT', onProgress);
  const completeResponse = await fetch('/api/admin/media/upload-complete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      filename: uploadDetails.filename,
      mimeType: file.type,
      size: file.size,
    }),
  });
  const completedUpload = await readJsonResponse<UploadResponse>(completeResponse);
  if (!completeResponse.ok) {
    throw new Error(getErrorMessage(completedUpload, 'The uploaded file could not be verified. Please retry.'));
  }
  return toUploadedMedia(completedUpload, file.size);
}
