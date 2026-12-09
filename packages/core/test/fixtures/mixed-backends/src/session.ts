export type Fetch = (token: string) => Promise<string>;

export async function refreshSession(token: string, fetchToken: Fetch, attempts: number): Promise<string | undefined> {
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      return await fetchToken(token);
    } catch {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
  }
  return undefined;
}
