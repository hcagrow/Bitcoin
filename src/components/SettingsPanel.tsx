import { useRef, useState } from "react";
import { applyBackup, backupFileName, buildBackup, parseBackup } from "../lib/backup";
import type { Zone, ZoneTone } from "../types";

const TONES: ZoneTone[] = ["위험", "경계", "관망", "긍정", "과열주의"];

interface Props {
  zones: Zone[];
  onSave: (zones: Zone[]) => void;
  onClose: () => void;
  finnhubApiKey: string;
  onSaveFinnhubApiKey: (key: string) => void;
}

export function SettingsPanel({ zones, onSave, onClose, finnhubApiKey, onSaveFinnhubApiKey }: Props) {
  const [draft, setDraft] = useState<Zone[]>(() =>
    zones.map((z) => ({ ...z, max: Number.isFinite(z.max) ? z.max : Infinity })),
  );
  const [keyDraft, setKeyDraft] = useState(finnhubApiKey);

  const fileRef = useRef<HTMLInputElement | null>(null);
  const [backupMsg, setBackupMsg] = useState<{ text: string; error: boolean } | null>(null);

  function handleExport() {
    const json = JSON.stringify(buildBackup(localStorage), null, 2);
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = backupFileName();
    a.click();
    URL.revokeObjectURL(url);
    setBackupMsg({ text: "백업 파일을 저장했어요. Finnhub 키는 파일에 넣지 않습니다.", error: false });
  }

  async function handleImport(file: File | undefined) {
    if (!file) return;
    const result = parseBackup(await file.text());
    if (!result.ok) {
      setBackupMsg({ text: result.error, error: true });
      return;
    }
    const n = Object.keys(result.data).length;
    if (!window.confirm(`백업의 ${n}개 항목으로 현재 기록을 덮어씁니다. 계속할까요?`)) return;
    try {
      applyBackup(localStorage, result.data);
    } catch {
      setBackupMsg({ text: "저장 공간이 부족해 복원하지 못했어요. 기존 기록은 그대로입니다.", error: true });
      return;
    }
    window.location.reload();
  }

  function updateZone(id: string, patch: Partial<Zone>) {
    setDraft((prev) => prev.map((z) => (z.id === id ? { ...z, ...patch } : z)));
  }

  function addZone() {
    const lastMax = draft.reduce((acc, z) => (Number.isFinite(z.max) ? Math.max(acc, z.max) : acc), 0);
    setDraft((prev) => [
      ...prev,
      { id: `z${Date.now()}`, min: lastMax, max: lastMax + 5000, label: "새 구간", tone: "관망" },
    ]);
  }

  function removeZone(id: string) {
    setDraft((prev) => prev.filter((z) => z.id !== id));
  }

  function handleSave() {
    const sorted = [...draft].sort((a, b) => a.min - b.min);
    onSave(sorted);
    onClose();
  }

  return (
    <div className="settings-overlay" role="dialog" aria-label="기준선 설정">
      <div className="settings-panel">
        <h2>Finnhub API 키</h2>
        <p className="settings-note">
          QQQ·SOXL·EWY·EWJ·SPY 2X 같은 미국 상장 종목을 자동으로 조회하려면 무료 Finnhub 키가 필요합니다.{" "}
          <a href="https://finnhub.io/register" target="_blank" rel="noreferrer">
            무료 발급
          </a>
          . 이 키는 본인 브라우저에만 저장되고 어디로도 전송되지 않습니다.
        </p>
        <div className="settings-row">
          <input
            type="text"
            value={keyDraft}
            onChange={(e) => setKeyDraft(e.target.value)}
            placeholder="Finnhub API 키"
            aria-label="Finnhub API 키"
            autoComplete="off"
            spellCheck={false}
          />
          <button type="button" className="primary" onClick={() => onSaveFinnhubApiKey(keyDraft)}>
            키 저장
          </button>
        </div>

        <h2>데이터 백업</h2>
        <p className="settings-note">
          기준선·ETF/펀딩비 입력·매매 장부·직접 판단은 이 브라우저에만 저장돼요. 사이트 데이터를 지우거나 다른
          브라우저로 옮기기 전에 파일로 받아 두세요.
        </p>
        <div className="settings-row">
          <button type="button" onClick={handleExport}>
            백업 파일 받기
          </button>
          <button type="button" onClick={() => fileRef.current?.click()}>
            백업 불러오기
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              void handleImport(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>
        {backupMsg && (
          <p className="settings-note" role={backupMsg.error ? "alert" : "status"}>
            {backupMsg.text}
          </p>
        )}

        <h2>기준선 설정</h2>
        <p className="settings-note">
          가격 구간(기준선)을 직접 수정할 수 있습니다. 한번 세운 기준은 감정적으로 자주 바꾸지 않는 것을
          권장합니다.
        </p>
        <div className="settings-list">
          {draft.map((z) => (
            <div className="settings-row" key={z.id}>
              <input
                type="number"
                value={z.min}
                onChange={(e) => updateZone(z.id, { min: Number(e.target.value) })}
                aria-label="최소 가격"
              />
              <span>~</span>
              <input
                type="number"
                value={Number.isFinite(z.max) ? z.max : ""}
                placeholder="무제한"
                onChange={(e) =>
                  updateZone(z.id, { max: e.target.value === "" ? Infinity : Number(e.target.value) })
                }
                aria-label="최대 가격"
              />
              <input
                type="text"
                value={z.label}
                onChange={(e) => updateZone(z.id, { label: e.target.value })}
                aria-label="구간 이름"
              />
              <select
                value={z.tone}
                onChange={(e) => updateZone(z.id, { tone: e.target.value as ZoneTone })}
                aria-label="톤"
              >
                {TONES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <button type="button" className="remove-btn" onClick={() => removeZone(z.id)}>
                삭제
              </button>
            </div>
          ))}
        </div>
        <button type="button" className="add-zone-btn" onClick={addZone}>
          + 구간 추가
        </button>
        <div className="settings-actions">
          <button type="button" onClick={onClose}>
            취소
          </button>
          <button type="button" className="primary" onClick={handleSave}>
            저장
          </button>
        </div>
      </div>
    </div>
  );
}
