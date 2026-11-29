"use client";

import { useRef, useState } from "react";
import { AiMadePopup } from "@/components/ai-made-popup";
import { LinkPreview } from "@/components/link-preview";
import { ReportView, type Shot } from "@/components/report";
import { EMPTY_INFO, missingInfo, type ServiceInfo, ServiceInfoFields } from "@/components/service-info-fields";
import { Turnstile, type TurnstileHandle } from "@/components/turnstile";
import { CaptchaError, ensureAccessToken } from "@/lib/supabase/browser";
import type { Report } from "@/lib/schema";
import { SAMPLE_REPORT } from "@/lib/sample";
import { DIAGNOSE_CLOSED_TEXT, DIAGNOSE_OPEN } from "@/lib/ux-status";

type StepInput = { label: string; url: string };

const EMPTY: StepInput = { label: "", url: "" };
const FIRST_LABEL = "홈";
const MAX_STEPS = 6; // 서버 제한(api/diagnose RequestSchema)과 같게 맞춰요

export default function Home() {
  const [started, setStarted] = useState(false);
  const [heroUrl, setHeroUrl] = useState("");
  // 메인: 링크 입력 → (진단하기) → 서비스 정보 입력 → (진단 시작)
  const [heroStage, setHeroStage] = useState<"link" | "info">("link");
  const [heroError, setHeroError] = useState<string | null>(null);
  const [info, setInfo] = useState<ServiceInfo>(EMPTY_INFO);
  const [steps, setSteps] = useState<StepInput[]>([{ label: FIRST_LABEL, url: "" }]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [shots, setShots] = useState<(Shot | null)[]>([]);
  const [runId, setRunId] = useState(0);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null); // 24시간 안에 남은 진단 횟수
  // 봇 방지: 익명 계정을 처음 만들 때 함께 보내는 Turnstile 통과 증명
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const turnstile = useRef<TurnstileHandle>(null);

  const update = (i: number, key: keyof StepInput, value: string) =>
    setSteps((prev) => prev.map((s, j) => (j === i ? { ...s, [key]: value } : s)));

  async function runDiagnosis(input: StepInput[]) {
    if (!DIAGNOSE_OPEN) return setError(`진단하기는 ${DIAGNOSE_CLOSED_TEXT}.`);
    const filled = input.filter((s) => s.url.trim());
    if (!filled.length) return setError("진단할 링크를 하나 이상 입력해주세요.");
    const missing = missingInfo(info);
    if (missing) return setError(missing);
    setLoading(true);
    setError(null);
    try {
      // 진단할 때만 익명 계정을 만들어요. 결과는 이 계정(이 브라우저)에서만 볼 수 있어요.
      const token = await ensureAccessToken(captchaToken);
      const res = await fetch("/api/diagnose", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({
          steps: filled.map((s) => ({ url: s.url.trim(), label: s.label.trim() || undefined })),
          domain: info.domain,
          audience: info.audience.trim(),
          goal: info.goal.trim(),
        }),
      });
      const data = await res.json().catch(() => ({ error: "서버 응답을 읽을 수 없어요." }));
      if (typeof data.remaining === "number") setRemaining(data.remaining);
      if (!res.ok) throw new Error(data.error ?? "진단에 실패했어요.");
      setShots(data.captures ?? []);
      setReport(data.report);
      setRunId((n) => n + 1);
      setSavedId(data.id ?? null);
      // 저장됐으면 주소를 /r/{id}로 바꿔서 새로고침해도 다시 볼 수 있게 해요.
      if (data.id) window.history.replaceState(null, "", `/r/${data.id}`);
    } catch (err) {
      // 통과 증명은 한 번만 쓸 수 있어서, 봇 확인에 실패하면 새로 받아요.
      if (err instanceof CaptchaError) turnstile.current?.reset();
      setError(err instanceof Error ? err.message : "진단에 실패했어요.");
    } finally {
      setLoading(false);
    }
  }

  function startFromHero(e: React.FormEvent) {
    e.preventDefault();
    // 1) 링크를 넣고 진단하기 → 서비스 정보 입력으로
    if (heroStage === "link") {
      setHeroError(null);
      setHeroStage("info");
      // 아래쪽 CTA에서 눌렀어도 서비스 정보 입력은 맨 위에서 보여요.
      window.scrollTo({ top: 0 });
      return;
    }
    // 2) 서비스 정보까지 채우면 진단 시작
    const missing = missingInfo(info);
    if (missing) return setHeroError(missing);
    // 메인에서 넣은 링크는 1단계 "홈"으로 그대로 들어가요.
    const first = [{ label: FIRST_LABEL, url: heroUrl.trim() }];
    setSteps(first);
    setStarted(true);
    runDiagnosis(first);
  }

  // 링크 입력칸. 첫 화면과 맨 아래 CTA에서 같이 써요 (입력한 링크도 같이 바뀌어요).
  const linkForm = (where: string) => (
    <form className="hero-form" onSubmit={startFromHero}>
      <input
        type="url"
        required
        disabled={!DIAGNOSE_OPEN}
        placeholder="https://my-service.com"
        aria-label={`진단할 페이지 링크 (${where})`}
        value={heroUrl}
        onChange={(e) => setHeroUrl(e.target.value)}
      />
      <button type="submit" className="btn primary" disabled={!DIAGNOSE_OPEN}>{DIAGNOSE_OPEN ? "진단하기" : DIAGNOSE_CLOSED_TEXT}</button>
    </form>
  );

  if (!started && heroStage === "info") {
    return (
      <main className="hero">
        <h1>내 AI가 만들어준 UX,<br />괜찮을까?</h1>
        <form className="hero-info" onSubmit={startFromHero}>
          <LinkPreview url={heroUrl.trim()} />
          <div className="hero-info-url">
            <span>{heroUrl}</span>
            <button type="button" className="link-btn" onClick={() => setHeroStage("link")}>링크 바꾸기</button>
          </div>
          <ServiceInfoFields value={info} onChange={(v) => { setInfo(v); setHeroError(null); }} />
          {heroError && <p className="error" role="alert">{heroError}</p>}
          <Turnstile ref={turnstile} onToken={setCaptchaToken} />
          <button type="submit" className="btn primary lg">진단 시작</button>
        </form>
      </main>
    );
  }

  if (!started) {
    return (
      <main className="landing">
        <section className="hero landing-hero">
          <h1>내 AI가 만들어준 UXUI,<br />괜찮을까?</h1>
          {linkForm("위")}
          <p className="hero-note">{DIAGNOSE_OPEN ? "웹페이지 링크만 진단할 수 있어요. 앱은 안 돼요." : "진단하기는 준비 중이에요. 예시 리포트는 지금 볼 수 있어요."}</p>
          <button type="button" className="link-btn" onClick={() => setStarted(true)}>
            예시 리포트 먼저 보기
          </button>
          <a href="#why" className="scroll-hint">어떤 서비스인가요? <span aria-hidden="true">↓</span></a>
        </section>

        <section id="why" className="land-sec">
          <h2 className="land-title-xl">내가 기획한 서비스<br />빠르게 시장검증 가능한 시대</h2>
          <p className="land-body">
            코딩을 몰라도 내가 기획한 서비스를 빠르게 개발하고 시장검증이 가능해졌어요.
            특히 디자이너와 기획자는 개발자가 없어도 아이디어만 있으면 자유롭게 시도해볼 수 있게 됐고,
            개발자에게도 속도를 낼 수 있게 됐어요.
          </p>
        </section>

        <section className="land-sec">
          <p className="land-eyebrow">what</p>
          <h2 className="land-title-xl">만들어봤어요.<br />AX디자인 기준 세우기</h2>
        </section>

        <section className="land-sec">
          <p className="land-eyebrow">Why</p>
          <h2 className="land-title-xl">디자인도 사용성도<br />결과물이 마음에 안들어서요</h2>
          <p className="land-body land-body-narrow">
            여러 스킬과 MCP, AI의 디자인 퀄리티가 점점 올라가는 것도 사실이지만,
            아직은 사람의 정성적 심리를 파악해서 서비스에 맞는 사용성과 디자인을 만들어주는건 사람의 판단이 필요해요.
          </p>
        </section>

        <section className="land-sec">
          <p className="land-eyebrow">Expected Effect</p>
          <h2 className="land-title-xl">정성적 데이터를 기반으로<br />내 서비스를 진단하고 개선</h2>
        </section>

        <section className="land-sec land-ruled">
          <div className="land-head">
            <p className="land-eyebrow small">Show</p>
            <h2 className="land-title">어디를, 무엇을 개선해야할지<br />진단하고 해결책 제안</h2>
          </div>
          <ul className="land-grid">
            <li><h3>너무 많은 선택지</h3><p>선택지가 너무 많거나, 무엇을 눌러야 할지 헷갈리지 않는지</p></li>
            <li><h3>놓치는 법적 필수 사항</h3><p>법적검토가 필요한 부분과 꼭 명시해야하는데 놓친 부분</p></li>
            <li><h3>플로우가 자연스러운지</h3><p>사용자가 목표에 도달하기까지 플로우가 자연스러운지 예측</p></li>
            <li><h3>과잉 정보</h3><p>너무 많은 정보를 한 페이지에서 보여주면서 강조할 것을 놓치지 않는지</p></li>
            <li><h3>추가되었으면 하는 정보</h3><p>기획 부분에서 빠져있는 정보 제안</p></li>
            <li><h3>예상 이탈점</h3><p>어디에서 어떤 이유로 이탈할지 예측</p></li>
          </ul>
        </section>

        <section className="land-sec land-ruled land-tight">
          <p className="land-eyebrow small">How</p>
          <h2 className="land-title">3단계로 내 서비스 사용성 진단</h2>
          <ol className="land-flow">
            <li className="land-step">
              <span className="land-num">1</span>
              <h3>링크 넣기</h3>
              <p>회원가입 없이 AI로 만든 내 서비스 링크만 넣어요</p>
            </li>
            <li className="land-arrow" aria-hidden="true">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/landing-arrow.svg" alt="" width={21} height={15} />
            </li>
            <li className="land-step">
              <span className="land-num">2</span>
              <h3>서비스 화면 진단</h3>
              <p>실제 브라우저로 화면을 읽고, 지금 서비스에서 부족한 UX를 진단해줘요</p>
            </li>
            <li className="land-arrow" aria-hidden="true">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/landing-arrow.svg" alt="" width={21} height={15} />
            </li>
            <li className="land-step">
              <span className="land-num">3</span>
              <h3>문제와 고칠 방법 받기</h3>
              <p>유저가 망설일 만한 곳 3개를 골라, 무엇이 문제이고 어떻게 고치면 좋을지 알려줘요.</p>
            </li>
          </ol>
        </section>

        <section className="land-sec land-ruled land-tight land-cta">
          <h2 className="land-title">내 화면은 어떨까요?</h2>
          <p className="land-lead">링크를 넣으면 1분 안에 진단해 드려요.</p>
          {linkForm("아래")}
        </section>
      </main>
    );
  }

  // 첫 진단 중에는 진단 중 화면만 보여줘요. 끝나면 결과 화면으로 넘어가요.
  if (loading && !report) {
    const urls = steps.map((s) => s.url.trim()).filter(Boolean);
    return (
      <main className="hero" aria-busy="true">
        <span className="pulse lg" aria-hidden="true" />
        <h1 className="analyzing-title">페이지를 읽고<br />진단하고 있어요</h1>
        <p className="hero-note">30초~1분 정도 걸려요. 이 화면을 닫지 말아주세요.</p>
        <ul className="analyzing-urls">
          {urls.map((u, i) => <li key={i}>{u}</li>)}
        </ul>
      </main>
    );
  }

  return (
    <main className="wrap">
      <button
        type="button"
        className="link-btn back"
        onClick={() => { setStarted(false); window.history.replaceState(null, "", "/"); }}
      >
        ← 처음으로
      </button>

      <form className="form" onSubmit={(e) => { e.preventDefault(); runDiagnosis(steps); }}>
        <div className="form-head">
          <h2>진단할 페이지 링크</h2>
          <p className="hint">한 페이지만 넣어도 돼요. 랜딩 → 요금제 → 가입 → 결제처럼 순서대로 넣으면 단계별로 비교해요.</p>
        </div>
        <ServiceInfoFields value={info} onChange={setInfo} />
        {steps.map((s, i) => (
          <div className="row" key={i}>
            <span className="n">{i + 1}</span>
            <input
              className="lbl"
              placeholder="단계 이름 (선택)"
              aria-label={`${i + 1}단계 이름`}
              value={s.label}
              onChange={(e) => update(i, "label", e.target.value)}
            />
            <input
              className="url"
              type="url"
              disabled={!DIAGNOSE_OPEN}
              placeholder="https://example.com/pricing"
              aria-label={`${i + 1}단계 URL`}
              value={s.url}
              onChange={(e) => update(i, "url", e.target.value)}
            />
            <button
              type="button"
              className="icon-btn"
              aria-label={`${i + 1}단계 삭제`}
              disabled={steps.length === 1}
              onClick={() => setSteps((prev) => prev.filter((_, j) => j !== i))}
            >
              ×
            </button>
          </div>
        ))}
        <Turnstile ref={turnstile} onToken={setCaptchaToken} />
        <div className="actions">
          <button
            type="button"
            className="btn"
            disabled={steps.length >= MAX_STEPS}
            onClick={() => setSteps((prev) => [...prev, { ...EMPTY }])}
          >
            + 단계 추가 ({steps.length}/{MAX_STEPS})
          </button>
          <div className="submit-wrap">
            {remaining !== null && <span className="remaining">남은 진단 {remaining}회 · 24시간 기준</span>}
            <button type="submit" className="btn primary" disabled={!DIAGNOSE_OPEN || loading || remaining === 0}>
              {!DIAGNOSE_OPEN ? DIAGNOSE_CLOSED_TEXT : loading ? "진단 중…" : "진단하기"}
            </button>
          </div>
        </div>
      </form>

      {loading && (
        <div className="loading"><span className="pulse" />페이지를 읽고 분석하고 있어요. 30초~1분 정도 걸려요.</div>
      )}
      {error && <div className="error" role="alert">{error}</div>}

      {report ? (
        <>
          {savedId ? (
            <p className="saved">✓ 저장했어요. 이 브라우저에서 주소를 다시 열면 언제든 볼 수 있어요.</p>
          ) : (
            <p className="saved warn">저장하지 못했어요. 이 화면을 닫으면 결과가 사라져요.</p>
          )}
          <ReportView key={runId} report={report} isSample={false} shots={shots} />
          <button type="button" className="btn ghost" onClick={() => setReport(null)}>예시 리포트 다시 보기</button>
          {savedId && <AiMadePopup key={savedId} diagnosisId={savedId} />}
        </>
      ) : (
        <ReportView report={SAMPLE_REPORT} isSample />
      )}
    </main>
  );
}
