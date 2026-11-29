"use client";

import { useState } from "react";

/** 메일 링크로 들어온 화면의 버튼 하나(구독 확인 · 구독 해지). 버튼을 눌러야 POST가 가요. */
export function TokenAction({ token, endpoint, label, busyLabel, doneText }: {
  token: string; endpoint: string; label: string; busyLabel: string; doneText: string;
}) {
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setState("sending");
    setError(null);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "처리하지 못했어요.");
      setState("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "처리하지 못했어요.");
      setState("idle");
    }
  }

  if (state === "done") return <p className="wl-sub-done" role="status">{doneText}</p>;
  return (
    <>
      <button type="button" className="btn primary" onClick={run} disabled={state === "sending"}>
        {state === "sending" ? busyLabel : label}
      </button>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}
