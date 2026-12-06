import { loadConfig, type AppConfig } from '../config.js';
import { logger } from '../logger.js';

export class VpicClient {
  constructor(
    private readonly config: AppConfig = loadConfig(),
    private readonly fetchImpl: typeof fetch = fetch
  ) {}

  async fetchXml(url: string): Promise<string> {
    let lastError: unknown;
    for (let attempt = 0; attempt <= this.config.HTTP_RETRIES; attempt += 1) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.config.HTTP_TIMEOUT_MS);
      try {
        const response = await this.fetchImpl(url, {
          signal: controller.signal,
          headers: { accept: 'application/xml, text/xml' }
        });
        if (!response.ok) {
          throw new Error(`VPIC request failed with HTTP ${response.status}`);
        }
        return await response.text();
      } catch (error) {
        lastError = error;
        logger.warn({ err: error, url, attempt: attempt + 1 }, 'VPIC request failed');
        if (attempt < this.config.HTTP_RETRIES) {
          await new Promise((resolve) => setTimeout(resolve, Math.min(250 * 2 ** attempt, 2000)));
        }
      } finally {
        clearTimeout(timeout);
      }
    }
    throw new Error(`Unable to retrieve VPIC XML from ${url}`, { cause: lastError });
  }

  fetchAllMakes(): Promise<string> {
    return this.fetchXml(this.config.VPIC_ALL_MAKES_URL);
  }

  fetchVehicleTypes(makeId: string): Promise<string> {
    const url = this.config.VPIC_VEHICLE_TYPES_URL.replace('{makeId}', encodeURIComponent(makeId));
    return this.fetchXml(url);
  }
}
