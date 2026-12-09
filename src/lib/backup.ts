// 앱 데이터는 전부 브라우저 localStorage에만 있다. 사이트 데이터를 지우거나 브라우저를 바꾸면
// 기준선·ETF/펀딩비 입력·매매 장부·직접 판단이 사라지므로 파일로 내보내고 복원할 수 있게 한다.

const PREFIX = "btc-app-";
// 다시 받아오면 되는 캐시, 그리고 파일로 남기면 안 되는 비밀(API 키)은 백업에서 뺀다.
const EXCLUDED = ["btc-app-candle-cache-v1", "btc-app-binance-price-cache-v1", "btc-app-finnhub-price-cache-v1", "btc-app-finnhub-api-key-v1"];
const FORMAT = "gamnja-backup";
const VERSION = 1;

export interface BackupFile {
  format: typeof FORMAT;
  version: number;
  exportedAt: string;
  data: Record<string, string>;
}

export function isBackupKey(key: string): boolean {
  return key.startsWith(PREFIX) && !EXCLUDED.some((ex) => key === ex || key.startsWith(`${ex}:`));
}

export function buildBackup(storage: Pick<Storage, "length" | "key" | "getItem">, now = new Date()): BackupFile {
  const data: Record<string, string> = {};
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key && isBackupKey(key)) {
      const value = storage.getItem(key);
      if (value !== null) data[key] = value;
    }
  }
  return { format: FORMAT, version: VERSION, exportedAt: now.toISOString(), data };
}

export type ParseResult = { ok: true; data: Record<string, string> } | { ok: false; error: string };

/** 파일 내용을 검사한다. 이 앱의 키만 받고, 값은 JSON으로 읽혀야 한다 — 낯선 파일이 앱 저장소를 망가뜨리지 못하게. */
export function parseBackup(text: string): ParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: "백업 파일이 아니거나 내용이 깨져 있어요." };
  }
  const file = parsed as Partial<BackupFile> | null;
  if (!file || file.format !== FORMAT || typeof file.data !== "object" || file.data === null) {
    return { ok: false, error: "가늠자 백업 파일이 아니에요." };
  }
  if (typeof file.version !== "number" || file.version > VERSION) {
    return { ok: false, error: "더 새로운 버전에서 만든 백업이라 읽을 수 없어요." };
  }
  const data: Record<string, string> = {};
  for (const [key, value] of Object.entries(file.data)) {
    if (!isBackupKey(key) || typeof value !== "string") continue;
    try {
      JSON.parse(value);
    } catch {
      return { ok: false, error: `항목 "${key}"의 값이 깨져 있어요. 복원하지 않았습니다.` };
    }
    data[key] = value;
  }
  if (Object.keys(data).length === 0) return { ok: false, error: "복원할 데이터가 없어요." };
  return { ok: true, data };
}

/** 백업에 든 키만 덮어쓴다(없는 키는 그대로 둔다). 쓰기에 실패하면 이미 쓴 만큼 되돌린다. */
export function applyBackup(storage: Pick<Storage, "getItem" | "setItem" | "removeItem">, data: Record<string, string>): void {
  const previous = Object.fromEntries(Object.keys(data).map((k) => [k, storage.getItem(k)]));
  try {
    for (const [key, value] of Object.entries(data)) storage.setItem(key, value);
  } catch (e) {
    for (const [key, old] of Object.entries(previous)) {
      if (old === null) storage.removeItem(key);
      else storage.setItem(key, old);
    }
    throw e;
  }
}

export function backupFileName(now = new Date()): string {
  return `gamnja-backup-${now.toISOString().slice(0, 10)}.json`;
}
