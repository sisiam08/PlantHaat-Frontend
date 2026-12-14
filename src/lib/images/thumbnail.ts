import { isCloudinaryUrl } from "./cloudinary-loader";

/**
 * Small preview URL for user-generated attachments. Cloudinary images get a
 * resized/format-negotiated transform; local, external, raw and PDF/document
 * URLs are returned untouched so private or non-image delivery never changes.
 */
export function attachmentThumbnailUrl(
  url: string | null | undefined,
  width = 160,
): string | null | undefined {
  if (!url) return url;
  if (!isCloudinaryUrl(url)) return url;
  if (!/\/image\/upload\//i.test(url)) return url;
  if (/\/raw\/upload\//i.test(url) || /\.pdf(?:$|[?#])/i.test(url)) return url;
  // A signed delivery URL's signature covers the transformation path. Leave it
  // untouched rather than inserting a transform before the signature.
  if (/\/upload\/s--[^/]+--\//i.test(url)) return url;

  const targetWidth = Math.max(1, Math.round(width));
  const transform = `/upload/f_auto,q_auto,c_limit,w_${targetWidth}/`;
  const existing = url.match(/\/upload\/([^/]+)\//);

  // Replace an existing transformation segment instead of chaining another one.
  if (existing && /(?:^|,)(?:w_|h_|c_|q_|f_)/.test(existing[1])) {
    return url.replace(existing[0], transform);
  }
  // No transform segment yet: insert one before the version/public id.
  return url.replace(/\/upload\//, transform);
}
