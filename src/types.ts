export interface MediaItem {
  url: string;
  extension: string;
  quality?: string;
  type: 'video' | 'audio' | 'image' | string;
  size?: string | null;
}

export interface ManifestFile {
  name: string;
  size: string | null;
  is_folder: boolean;
  extension: string;
  icon: string;
  type: string;
  url: string | null;
}

export interface SocialResult {
  title?: string;
  thumbnail?: string;
  statistics?: {
    play_count?: number | string;
    digg_count?: number | string;
    comment_count?: number | string;
    share_count?: number | string;
  };
  medias: MediaItem[];
}

export interface ManifestResult {
  total_file: number;
  total_folder: number;
  files: ManifestFile[];
}

export interface ApiSuccess {
  status: true;
  kind: 'social' | 'terabox';
  author?: string;
  result: SocialResult | ManifestResult;
}

export interface ApiFailure {
  status: false;
  message: string;
}

export type ApiResponse = ApiSuccess | ApiFailure;

export function isManifestResult(r: SocialResult | ManifestResult): r is ManifestResult {
  return Array.isArray((r as ManifestResult).files);
}
