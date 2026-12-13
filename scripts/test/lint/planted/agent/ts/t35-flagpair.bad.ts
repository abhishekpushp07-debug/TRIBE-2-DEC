export interface ScreenState {
  isLoading: boolean;
  error: string | null;
  data: readonly string[] | null;
}
export type UploadState = { done: boolean; failure: string | undefined };
