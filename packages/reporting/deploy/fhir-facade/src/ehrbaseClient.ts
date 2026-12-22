export type FlatMap = Record<string, unknown>;

export function objectUid(compositionUid: string): string {
  return String(compositionUid || '').split('::')[0];
}

export class EhrbaseClient {
  constructor(public readonly baseUrl: string) {}

  private rest(path: string): string {
    return `${this.baseUrl.replace(/\/$/, '')}/rest/openehr/v1${path}`;
  }

  async aql(q: string): Promise<unknown> {
    const res = await fetch(this.rest('/query/aql'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ q }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`AQL ${res.status}: ${body.slice(0, 300)}`);
    }
    return res.json();
  }

  /**
   * Resolve ehrId + versioned composition uid for an object UID.
   */
  async findComposition(
    compositionUidOrObject: string
  ): Promise<{ ehrId: string; compositionUid: string } | null> {
    const want = objectUid(compositionUidOrObject);
    // EHRbase demo does not support LIKE on uid; scan and match in process.
    const all = (await this.aql(
      `SELECT e/ehr_id/value, c/uid/value FROM EHR e CONTAINS COMPOSITION c`
    )) as { rows?: unknown[][] };
    for (const row of all.rows || []) {
      if (!row || row.length < 2) continue;
      const ehrCell = row[0];
      const uidCell = row[1];
      const ehrId =
        typeof ehrCell === 'object' && ehrCell && 'value' in ehrCell
          ? String((ehrCell as { value: unknown }).value)
          : String(ehrCell || '');
      const compositionUid =
        typeof uidCell === 'object' && uidCell && 'value' in uidCell
          ? String((uidCell as { value: unknown }).value)
          : String(uidCell || '');
      if (
        ehrId &&
        compositionUid &&
        (compositionUid === want ||
          compositionUid.startsWith(`${want}::`) ||
          objectUid(compositionUid) === want)
      ) {
        return { ehrId, compositionUid };
      }
    }
    return null;
  }

  async getCompositionFlat(
    ehrId: string,
    compositionUid: string
  ): Promise<FlatMap> {
    const uid = encodeURIComponent(objectUid(compositionUid));
    const res = await fetch(
      this.rest(`/ehr/${encodeURIComponent(ehrId)}/composition/${uid}?format=FLAT`),
      { headers: { Accept: 'application/json' } }
    );
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`FLAT GET ${res.status}: ${body.slice(0, 300)}`);
    }
    return (await res.json()) as FlatMap;
  }
}
