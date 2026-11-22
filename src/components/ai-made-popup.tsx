"use client";

import { useEffect, useRef, useState } from "react";
import { ensureAccessToken, supabaseBrowser } from "@/lib/supabase/browser";

// 값 목록·길이는 서버(api/diagnoses/[id]/ai-made)와 같게 맞춰요.
const AI_TOOLS = ["Lovable", "Bolt", "v0", "Cursor", "Claude Code", "Replit", "기타"];
const JOB_ROLES = ["프로덕트 디자이너", "개발자", "기획자", "빌더", "PM", "PO", "1인사업", "기타"];
const UX_HELPFUL = [
  { value: "yes", label: "네" },
  { value: "unsure", label: "잘 모르겠어요" },
  { value: "no", label: "아니요" },
] as const;
type UxHelpful = (typeof UX_HELPFUL)[number]["value"];
const FEEDBACK_MAX = 1000;
// 한 번이라도 피드백을 보낸 사람에게는 다시 묻지 않아요 (진단마다가 아니라 사람 기준).
const SENT_KEY = "feedback-sent";
const LEGACY_PREFIX = "ai-made-answered:"; // 예전에는 진단마다 저장했어요

function sentInThisBrowser(): boolean {
  try {
    if (localStorage.getItem(SENT_KEY) === "1") return true;
    return Object.keys(localStorage).some((k) => k.startsWith(LEGACY_PREFIX));
  } catch { return false; }
}
function rememberSent() {
  try { localStorage.setItem(SENT_KEY, "1"); } catch { /* 저장 안 돼도 서버 기록으로 확인해요 */ }
}
/** 이 브라우저(익명 계정)로 보낸 피드백이 DB에 있는지. RLS 때문에 내 것만 조회돼요. */
async function sentOnServer(): Promise<boolean> {
  try {
    const { data } = await supabaseBrowser().from("feedback").select("id").limit(1);
    return !!data?.length;
  } catch { return false; }
}

/** 칩 여러 개 중 하나를 고르는 버튼 묶음. 같은 걸 다시 누르면 선택이 풀려요. */
function Chips<T extends string>({ items, value, onChange, label, disabled, small }: {
  items: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (v: T | null) => void;
  label: string;
  disabled: boolean;
  small?: boolean;
}) {
  return (
    <div className={`seg${small ? " tools" : ""}`} role="group" aria-label={label}>
      {items.map((it) => (
        <button
          key={it.value}
          type="button"
          aria-pressed={value === it.value}
          className={value === it.value ? "on" : ""}
          onClick={() => onChange(value === it.value ? null : it.value)}
          disabled={disabled}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}
const asItems = (list: string[]) => list.map((v) => ({ value: v, label: v }));

/**
 * 리포트를 맨 아래까지 보면 여는 피드백 팝업.
 * 닫기(X)·"다음에 하기"·Esc로 닫으면 이번에는 닫히고, 다음에 이 리포트를 열면 다시 물어봐요.
 * 한 번 보내면 그 뒤로는 어떤 리포트에서도 다시 묻지 않아요. 이 컴포넌트를 리포트 맨 끝에 두세요.
 */
export function AiMadePopup({ diagnosisId }: { diagnosisId: string }) {
  const sentinel = useRef<HTMLDivElement>(null);
  const firstBtn = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [aiMade, setAiMade] = useState<boolean | null>(null);
  const [tool, setTool] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [helpful, setHelpful] = useState<UxHelpful | null>(null);
  const [feedback, setFeedback] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 피드백을 보낸 적이 없으면, 맨 아래(이 컴포넌트 위치)가 화면에 들어올 때 열어요.
  useEffect(() => {
    const el = sentinel.current;
    if (!el || sentInThisBrowser()) return;
    let io: IntersectionObserver | null = null;
    let cancelled = false;
    sentOnServer().then((sent) => {
      if (sent) rememberSent();
      if (sent || cancelled) return;
      io = new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) { setOpen(true); io?.disconnect(); }
      });
      io.observe(el);
    });
    return () => { cancelled = true; io?.disconnect(); };
  }, [diagnosisId]);

  // 열려 있는 동안 뒤 화면 스크롤을 막고, 첫 버튼에 포커스를 줘요. Esc로 닫혀요.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    firstBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function send() {
    if (aiMade === null) return setError("1번 질문에 답해주세요.");
    setSending(true);
    setError(null);
    try {
      const token = await ensureAccessToken();
      const res = await fetch(`/api/diagnoses/${diagnosisId}/ai-made`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({
          ai_made: aiMade,
          ai_tool: aiMade ? tool : null,
          job_role: role,
          ux_helpful: helpful,
          feedback: feedback.trim() || null,
        }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "저장하지 못했어요.");
      rememberSent();
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장하지 못했어요.");
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <div ref={sentinel} aria-hidden="true" className="popup-sentinel" />
      {open && (
        <div className="modal-backdrop">
          <form
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="feedback-title"
            onSubmit={(e) => { e.preventDefault(); send(); }}
          >
            <button type="button" className="modal-close" aria-label="닫기" onClick={() => setOpen(false)} disabled={sending}>
              ×
            </button>
            <h2 id="feedback-title">더 나은 서비스를 위해<br />피드백 부탁드려요</h2>

            <div className="modal-q">
              <p className="label">1. AI로 만든 서비스인가요?</p>
              <div className="seg" role="group" aria-label="AI로 만든 서비스인가요?">
                <button
                  ref={firstBtn}
                  type="button"
                  aria-pressed={aiMade === true}
                  className={aiMade === true ? "on" : ""}
                  onClick={() => { setAiMade(true); setError(null); }}
                  disabled={sending}
                >
                  네
                </button>
                <button
                  type="button"
                  aria-pressed={aiMade === false}
                  className={aiMade === false ? "on" : ""}
                  onClick={() => { setAiMade(false); setTool(null); setError(null); }}
                  disabled={sending}
                >
                  아니요
                </button>
              </div>
              {aiMade && (
                <div className="modal-sub-q">
                  <p className="hint">어떤 도구로 만들었나요?</p>
                  <Chips items={asItems(AI_TOOLS)} value={tool} onChange={setTool} label="사용한 도구" disabled={sending} />
                </div>
              )}
            </div>

            <div className="modal-q">
              <p className="label">2. 직무가 어떻게 되나요?</p>
              <Chips items={asItems(JOB_ROLES)} value={role} onChange={setRole} label="직무" disabled={sending} />
            </div>

            <div className="modal-q">
              <p className="label">3. 이 진단으로 사용성이 개선될 것 같나요?</p>
              <Chips items={UX_HELPFUL} value={helpful} onChange={setHelpful} label="사용성 개선 기대" disabled={sending} />
            </div>

            <div className="modal-q">
              <label className="label" htmlFor="feedback-text">4. 무엇이 개선되었으면 하나요?</label>
              <textarea
                id="feedback-text"
                className="modal-textarea"
                rows={4}
                maxLength={FEEDBACK_MAX}
                placeholder="자유롭게 적어주세요. (선택)"
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                disabled={sending}
              />
            </div>

            {error && <p className="modal-error" role="alert">{error}</p>}
            <button type="submit" className="btn primary modal-send" disabled={sending}>
              {sending ? "보내는 중…" : "보내기"}
            </button>
            <button type="button" className="modal-later" onClick={() => setOpen(false)} disabled={sending}>
              다음에 하기
            </button>
          </form>
        </div>
      )}
    </>
  );
}
