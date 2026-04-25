"use client";

import { FormEvent, useMemo, useState } from "react";
import { createClient, hasSupabaseConfig } from "@/lib/supabase/client";

export default function LoginPage() {
  const configured = hasSupabaseConfig();
  const allowedEmail = process.env.NEXT_PUBLIC_ALLOWED_EMAIL ?? "";
  const [email, setEmail] = useState(allowedEmail);
  const [status, setStatus] = useState("");
  const supabase = useMemo(() => createClient(), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("");
    if (!supabase) {
      setStatus("Supabase is not configured yet. Add the environment variables in deployment.md.");
      return;
    }
    if (allowedEmail && email.trim().toLowerCase() !== allowedEmail.trim().toLowerCase()) {
      setStatus("That email is not allowed to access this private app.");
      return;
    }

    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`
      }
    });

    setStatus(error ? error.message : "Magic link sent. Open it on this device to continue.");
  }

  return (
    <main className="login-screen">
      <section className="login-panel">
        <p className="eyebrow">Private study vault</p>
        <h1>Technical Mastery</h1>
        <p className="muted">
          Sign in with your allowlisted email. The deployed app blocks all other accounts at the
          middleware and database policy layers.
        </p>
        <form onSubmit={submit} className="login-form">
          <label htmlFor="email">Email</label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            required
          />
          <button type="submit" disabled={!configured}>
            Send magic link
          </button>
        </form>
        {!configured ? (
          <p className="warning">
            Supabase environment variables are missing. Local development can still run, but
            deployment must be configured before private access works.
          </p>
        ) : null}
        {status ? <p className="status-line">{status}</p> : null}
      </section>
    </main>
  );
}
