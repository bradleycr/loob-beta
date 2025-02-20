export interface SupabaseStorageFile {
  name: string;
  bucket_id: string;
  owner: string;
  created_at: string;
  updated_at: string;
  last_accessed_at: string;
  metadata: {
    size: number;
    mimetype: string;
  };
}

export interface UploadResponse {
  url: string;
  path: string;
}

export interface StorageError {
  message: string;
  statusCode: number;
} 