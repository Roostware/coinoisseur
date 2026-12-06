import { DeleteObjectCommand, GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export interface PresignedUpload {
  url: string;
  fields: Record<string, string>;
}

export interface ReceiptStorage {
  /** Presigned POST that only accepts this exact key, content type and size range. */
  createUpload(key: string, contentType: string, maxBytes: number): Promise<PresignedUpload>;
  viewUrl(key: string): Promise<string>;
  delete(key: string): Promise<void>;
  read(key: string): Promise<{ bytes: Uint8Array; contentType: string | undefined }>;
}

const UPLOAD_EXPIRY_SECONDS = 300;
const VIEW_EXPIRY_SECONDS = 300;

export class S3ReceiptStorage implements ReceiptStorage {
  constructor(
    private readonly bucket: string,
    private readonly s3 = new S3Client({}),
  ) {}

  async createUpload(key: string, contentType: string, maxBytes: number): Promise<PresignedUpload> {
    // A presigned POST (unlike a presigned PUT) can enforce a maximum size.
    const { url, fields } = await createPresignedPost(this.s3, {
      Bucket: this.bucket,
      Key: key,
      Conditions: [
        ["content-length-range", 1, maxBytes],
        ["eq", "$Content-Type", contentType],
      ],
      Fields: { "Content-Type": contentType },
      Expires: UPLOAD_EXPIRY_SECONDS,
    });
    return { url, fields };
  }

  viewUrl(key: string): Promise<string> {
    return getSignedUrl(this.s3, new GetObjectCommand({ Bucket: this.bucket, Key: key }), {
      expiresIn: VIEW_EXPIRY_SECONDS,
    });
  }

  async delete(key: string): Promise<void> {
    await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  async read(key: string): Promise<{ bytes: Uint8Array; contentType: string | undefined }> {
    const res = await this.s3.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    if (!res.Body) throw new Error(`Empty object ${key}`);
    return { bytes: await res.Body.transformToByteArray(), contentType: res.ContentType };
  }
}
