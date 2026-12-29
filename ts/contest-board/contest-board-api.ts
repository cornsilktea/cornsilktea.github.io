class ContestRecorderKey {
  static of(email: string): string {
    return email.trim().toLowerCase().replace(/\./g, ",");
  }

  static emailOf(key: string): string {
    return key.replace(/,/g, ".");
  }
}

class ContestBoardPaths {
  static readonly ROOT = "contestBoard";
  static readonly CURRENT = "contestBoard/current";

  static tournament(id: string): string {
    return ContestBoardPaths.ROOT + "/tournaments/" + id;
  }

  static recorder(email: string): string {
    return ContestBoardPaths.ROOT + "/recorders/" + ContestRecorderKey.of(email);
  }

  static recorders(): string {
    return ContestBoardPaths.ROOT + "/recorders";
  }
}

class ContestWriteError extends Error {
  constructor(readonly status: number) {
    super("write " + status);
  }

  isNetworkProblem(): boolean {
    return this.status === 0 || this.status >= 500;
  }
}

class ContestBoardApi {
  private static readonly TIMEOUT_MS = 8000;

  constructor(private readonly dbUrl: string) {}

  private async request(address: string, options: RequestInit): Promise<Response> {
    const limit = new AbortController();
    const timer = window.setTimeout(() => limit.abort(), ContestBoardApi.TIMEOUT_MS);
    try {
      return await fetch(address, Object.assign({ signal: limit.signal }, options));
    } finally {
      window.clearTimeout(timer);
    }
  }

  private address(path: string, token: string | null): string {
    const base = this.dbUrl.replace(/\/+$/, "") + "/" + path + ".json";
    return token ? base + "?auth=" + encodeURIComponent(token) : base;
  }

  streamAddress(path: string): string {
    return this.address(path, null);
  }

  async read<T>(path: string, token: string | null = null): Promise<T | null> {
    const response = await this.request(this.address(path, token), { cache: "no-store" });
    if (!response.ok) throw new Error(String(response.status));
    return (await response.json()) as T | null;
  }

  async readRange<T>(path: string, orderBy: string, from: number, until: number, limit: number, token: string): Promise<T | null> {
    const range = "&orderBy=" + encodeURIComponent(JSON.stringify(orderBy)) + "&startAt=" + from + (until ? "&endAt=" + until : "") + "&limitToLast=" + limit;
    const response = await this.request(this.address(path, token) + range, { cache: "no-store" });
    if (!response.ok) throw new Error(String(response.status));
    return (await response.json()) as T | null;
  }

  async put(path: string, value: unknown, token: string): Promise<void> {
    await this.write("PUT", path, value, token);
  }

  async patch(path: string, updates: Record<string, unknown>, token: string): Promise<void> {
    await this.write("PATCH", path, updates, token);
  }

  private async write(method: "PUT" | "PATCH", path: string, value: unknown, token: string): Promise<void> {
    const response = await this.request(this.address(path, token) + "&print=silent", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(value)
    });
    if (!response.ok) throw new ContestWriteError(response.status);
  }
}
