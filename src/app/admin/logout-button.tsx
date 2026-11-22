"use client";

export function LogoutButton() {
  return (
    <button
      type="button"
      className="link-btn"
      onClick={async () => {
        await fetch("/api/admin/login", { method: "DELETE" }).catch(() => {});
        window.location.href = "/admin/login";
      }}
    >
      로그아웃
    </button>
  );
}
