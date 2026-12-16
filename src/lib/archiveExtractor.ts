import JSZip from 'jszip';
import { compressImageFileForFirestore, sanitizeExternalUrl, sanitizeImageSrc } from './imageUtils';

export interface ExtractedBulkMedia {
  images: string[]; // Direct URLs or compressed data:image/* strings
  imageNames?: string[]; // Original filenames / hints aligned 1:1 with images
  links: string[]; // Target ad/sponsor http(s) URLs
  skippedCount: number;
  sourceLabel: string;
}

const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|gif)$/i;
const TEXT_EXT_REGEX = /\.(txt|csv)$/i;

export function extractUrlsFromText(rawText: string): string[] {
  const matches = (rawText || '').match(/https?:\/\/[^\s"'<>]+/gi) || [];
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const raw of matches) {
    const cleaned = sanitizeExternalUrl(raw.replace(/[),.;]+$/, '').trim());
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      unique.push(cleaned);
    }
  }
  return unique;
}

export async function compressDataUrlForFirestore(
  dataUrl: string,
  maxWidth = 860,
  maxHeight = 480
): Promise<string> {
  if (!dataUrl.startsWith('data:image/')) return sanitizeImageSrc(dataUrl);
  // Keep small animated GIFs intact under 350KB
  if (dataUrl.startsWith('data:image/gif') && dataUrl.length < 360000) {
    return dataUrl;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const ratio = Math.min(maxWidth / Math.max(1, img.width), maxHeight / Math.max(1, img.height), 1);
      const targetW = Math.max(1, Math.round(img.width * ratio));
      const targetH = Math.max(1, Math.round(img.height * ratio));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl.slice(0, 440000));
        return;
      }
      ctx.drawImage(img, 0, 0, targetW, targetH);
      let out = canvas.toDataURL('image/webp', 0.72);
      if (!out.startsWith('data:image/webp') || out.length > 140000) {
        out = canvas.toDataURL('image/jpeg', 0.68);
      }
      resolve(out);
    };
    img.onerror = () => resolve(dataUrl.slice(0, 440000));
    img.src = dataUrl;
  });
}

export async function extractFromTextFile(file: File): Promise<ExtractedBulkMedia> {
  const text = await file.text();
  const links = extractUrlsFromText(text);
  return {
    images: [],
    imageNames: [],
    links,
    skippedCount: 0,
    sourceLabel: file.name,
  };
}

export async function extractFromLocalFolderFiles(fileList: FileList | File[]): Promise<ExtractedBulkMedia> {
  const files = Array.from(fileList);
  const images: string[] = [];
  const imageNames: string[] = [];
  const links: string[] = [];
  let skippedCount = 0;

  // Sort naturally so banner order is predictable
  files.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

  for (const file of files) {
    if (file.name.startsWith('.') || file.name.startsWith('._')) {
      skippedCount++;
      continue;
    }
    if (IMAGE_EXT_REGEX.test(file.name) || file.type.startsWith('image/')) {
      try {
        const res = await compressImageFileForFirestore(file, {
          maxWidth: 860,
          maxHeight: 480,
          maxBase64Chars: 140_000,
        });
        if (res?.dataUrl) {
          images.push(res.dataUrl);
          imageNames.push(file.name);
        }
      } catch {
        skippedCount++;
      }
    } else if (TEXT_EXT_REGEX.test(file.name) || file.type === 'text/plain') {
      try {
        const txt = await file.text();
        for (const u of extractUrlsFromText(txt)) {
          if (!links.includes(u)) links.push(u);
        }
      } catch {
        skippedCount++;
      }
    } else {
      skippedCount++;
    }
  }

  return {
    images,
    imageNames,
    links,
    skippedCount,
    sourceLabel: `Local Folder (${files.length} files)`,
  };
}

export async function extractFromZipFile(file: File): Promise<ExtractedBulkMedia> {
  const zip = await JSZip.loadAsync(file);
  const images: string[] = [];
  const imageNames: string[] = [];
  const links: string[] = [];
  let skippedCount = 0;

  const entries = Object.values(zip.files).filter(
    (entry) =>
      !entry.dir &&
      !entry.name.includes('__MACOSX/') &&
      !entry.name.includes('..') &&
      !entry.name.split('/').pop()?.startsWith('._')
  );

  entries.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

  for (const entry of entries) {
    const baseName = entry.name.split('/').pop() || entry.name;
    if (IMAGE_EXT_REGEX.test(baseName)) {
      try {
        const blob = await entry.async('blob');
        const ext = baseName.split('.').pop()?.toLowerCase() || 'jpg';
        const mime =
          ext === 'png'
            ? 'image/png'
            : ext === 'webp'
              ? 'image/webp'
              : ext === 'gif'
                ? 'image/gif'
                : 'image/jpeg';
        const imgFile = new File([blob], baseName, { type: mime });
        const res = await compressImageFileForFirestore(imgFile, {
          maxWidth: 860,
          maxHeight: 480,
          maxBase64Chars: 140_000,
        });
        if (res?.dataUrl) {
          images.push(res.dataUrl);
          imageNames.push(baseName);
        }
      } catch {
        skippedCount++;
      }
    } else if (TEXT_EXT_REGEX.test(baseName)) {
      try {
        const text = await entry.async('string');
        for (const u of extractUrlsFromText(text)) {
          if (!links.includes(u)) links.push(u);
        }
      } catch {
        skippedCount++;
      }
    } else {
      skippedCount++;
    }
  }

  return {
    images,
    imageNames,
    links,
    skippedCount,
    sourceLabel: file.name,
  };
}

export async function extractFromRarFile(file: File): Promise<ExtractedBulkMedia> {
  if (file.size > 25 * 1024 * 1024) {
    throw new Error('ឯកសារ .rar ធំជាង 25MB ។ សូមបំបែកជាផ្នែកតូចៗ (ក្រោម 25MB)។');
  }
  const buffer = await file.arrayBuffer();
  const res = await fetch('/api/extract-rar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: buffer,
  });

  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    images?: Array<{ name: string; mimeType: string; dataUrl: string }>;
    textContents?: string[];
    skippedCount?: number;
  };

  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'មិនអាចពន្លាឯកសារ .rar បានទេ។');
  }

  const images: string[] = [];
  const imageNames: string[] = [];
  for (const img of data.images || []) {
    const compressed = await compressDataUrlForFirestore(img.dataUrl, 860, 480);
    if (compressed) {
      images.push(compressed);
      imageNames.push(img.name || '');
    }
  }

  const links: string[] = [];
  for (const text of data.textContents || []) {
    for (const u of extractUrlsFromText(text)) {
      if (!links.includes(u)) links.push(u);
    }
  }

  return {
    images,
    imageNames,
    links,
    skippedCount: data.skippedCount || 0,
    sourceLabel: file.name,
  };
}

export async function scanCloudFolderForBanners(folderUrl: string): Promise<ExtractedBulkMedia> {
  const res = await fetch('/api/scan-cloud-folder', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: folderUrl.trim() }),
  });

  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    provider?: string;
    folderTitle?: string;
    images?: Array<{ id: string; name: string; url: string }>;
  };

  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'មិនអាចស្កេន Cloud Folder រូបភាពបានទេ។');
  }

  const images: string[] = [];
  const imageNames: string[] = [];
  for (const img of data.images || []) {
    const sanitized = sanitizeImageSrc(img.url);
    if (sanitized) {
      images.push(sanitized);
      imageNames.push(img.name || data.folderTitle || '');
    }
  }

  return {
    images,
    imageNames,
    links: [],
    skippedCount: 0,
    sourceLabel: data.folderTitle || (data.provider === 'terabox' ? 'TeraBox Folder' : 'Google Drive Folder'),
  };
}
