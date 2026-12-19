import { ApiError, readApiJson } from './api-client';

export { ApiError as StatusError } from './api-client';
export type BackendStatus = { application: 'SecureTech'; status: 'UP' };

export async function fetchBackendStatus(
  configuredOrigin: string | undefined,
  development: boolean,
  signal?: AbortSignal,
): Promise<BackendStatus> {
  const data = await readApiJson('/api/status', configuredOrigin, development, signal);
  if (typeof data !== 'object' || data === null ||
      !('application' in data) || data.application !== 'SecureTech' ||
      !('status' in data) || data.status !== 'UP') {
    throw new ApiError('response');
  }
  return { application: data.application, status: data.status };
}
