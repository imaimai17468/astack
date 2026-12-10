"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

/** 開発用のデモのサインイン。本番では自分のセッションに替える（reactive-state の guides/authentication.md）。 */
const USERS = [
  { id: "alice", label: "Alice としてサインイン" },
  { id: "bob", label: "Bob としてサインイン" },
  { id: "carol", label: "Carol としてサインイン" },
] as const;

export function DemoSignIn() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const signIn = (user: string) => {
    startTransition(async () => {
      await fetch("/api/reactive-state/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user }),
      });
      router.refresh();
    });
  };
  return (
    <nav
      aria-label="デモのサインイン"
      aria-busy={pending}
      className="flex gap-2 text-sm"
    >
      {USERS.map((user) => (
        <button
          key={user.id}
          type="button"
          className="rounded border px-2"
          onClick={() => {
            signIn(user.id);
          }}
        >
          {user.label}
        </button>
      ))}
    </nav>
  );
}
