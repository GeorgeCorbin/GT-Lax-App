import axios from 'axios';
import { getMobileApiKey, getMobileApiUrl } from '@/utils/config';

export type ApiResponse<T> = {
  success: boolean;
  data: T;
  count?: number;
  season?: string;
  timestamp?: string;
  error?: string;
};

const BASE_URL = getMobileApiUrl();
const API_KEY = getMobileApiKey();

// Asset URLs are absolute per the API docs; resolve any relative path against the API host just in case
export const resolveAssetUrl = (url?: string | null): string | null => {
  if (!url) return null;
  return /^https?:\/\//i.test(url) ? url : `${BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`;
};

export const apiGet = async <T>(
  path: string,
  params?: Record<string, string | number | boolean | undefined>
): Promise<ApiResponse<T>> => {
  if (!BASE_URL || !API_KEY) {
    throw new Error('Mobile API is not configured (MOBILE_API_URL / MOBILE_API_KEY)');
  }
  const response = await axios.get<ApiResponse<T>>(`${BASE_URL}/api/v1${path}`, {
    params,
    headers: { 'x-api-key': API_KEY },
    timeout: 15000,
  });
  if (!response.data?.success) {
    throw new Error(response.data?.error || `API request failed: ${path}`);
  }
  return response.data;
};
