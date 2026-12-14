import axios, { type AxiosResponse } from 'axios';
import { Platform } from 'react-native';
import { getMobileApiKey, getMobileApiUrl } from '@/utils/config';
import { trackApiError } from '@/utils/analytics';

export type ApiResponse<T> = {
  success: boolean;
  data: T;
  count?: number;
  season?: string;
  timestamp?: string;
  error?: string;
};

const CONFIGURED_BASE_URL = getMobileApiUrl();
const USE_DEV_WEB_PROXY = Platform.OS === 'web' && __DEV__;
const BASE_URL = USE_DEV_WEB_PROXY ? '' : CONFIGURED_BASE_URL;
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
  if (!CONFIGURED_BASE_URL || !API_KEY) {
    throw new Error('Mobile API is not configured (MOBILE_API_URL / MOBILE_API_KEY)');
  }
  let response: AxiosResponse<ApiResponse<T>>;
  try {
    response = await axios.get<ApiResponse<T>>(`${BASE_URL}/api/v1${path}`, {
      params,
      headers: { 'x-api-key': API_KEY },
      timeout: 15000,
    });
  } catch (error) {
    trackApiError(`/api/v1${path}`, axios.isAxiosError(error) ? error.response?.status : undefined);
    throw error;
  }
  if (!response.data?.success) {
    trackApiError(`/api/v1${path}`, response.status);
    throw new Error(response.data?.error || `API request failed: ${path}`);
  }
  return response.data;
};

export const apiSend = async <T>(
  method: 'post' | 'patch' | 'delete',
  path: string,
  body?: unknown
): Promise<ApiResponse<T>> => {
  if (!CONFIGURED_BASE_URL || !API_KEY) {
    throw new Error('Mobile API is not configured (MOBILE_API_URL / MOBILE_API_KEY)');
  }
  let response: AxiosResponse<ApiResponse<T>>;
  try {
    response = await axios.request<ApiResponse<T>>({
      method,
      url: `${BASE_URL}/api/v1${path}`,
      data: body,
      headers: { 'x-api-key': API_KEY },
      timeout: 15000,
    });
  } catch (error) {
    trackApiError(`/api/v1${path}`, axios.isAxiosError(error) ? error.response?.status : undefined);
    throw error;
  }
  if (!response.data?.success) {
    trackApiError(`/api/v1${path}`, response.status);
    throw new Error(response.data?.error || `API request failed: ${path}`);
  }
  return response.data;
};
