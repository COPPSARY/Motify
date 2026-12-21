/**
 * Server-side account gate for generation.
 *
 * The editor asks for a sign-in before it sends a prompt, but that check lives
 * in the browser and a request can be replayed without it. Every generation
 * spends provider budget, so the endpoints verify the caller's Motify session
 * against the API before calling a model.
 *
 * A deployment with no `MOTIFY_API_URL` has no session service to ask — the
 * self-hosted local editor running on its own key — and is left ungated.
 */
export class UnauthenticatedGenerationError extends Error {
  readonly status = 401;

  constructor(message = "Sign in to Motify to generate.") {
    super(message);
    this.name = "UnauthenticatedGenerationError";
  }
}

type EnvSource = Record<string, string | undefined>;

export function motifySessionApiUrl(env: EnvSource): string {
  const configured = (
    env["MOTIFY_API_URL"] ??
    env["VITE_MOTIFY_API_URL"] ??
    ""
  ).trim();
  return configured.replace(/\/+$/, "");
}

export async function requireMotifySession(
  cookieHeader: string | undefined,
  env: EnvSource,
): Promise<void> {
  const apiUrl = motifySessionApiUrl(env);
  if (!apiUrl) return;
  if (!cookieHeader) throw new UnauthenticatedGenerationError();

  let response: Response;
  try {
    response = await fetch(`${apiUrl}/v1/auth/me`, {
      headers: { Accept: "application/json", Cookie: cookieHeader },
    });
  } catch {
    throw new UnauthenticatedGenerationError(
      "Motify could not verify your session. Try signing in again.",
    );
  }
  if (!response.ok) throw new UnauthenticatedGenerationError();
}

/**
 * Whether this deployment serves `/api/ai/generate` at all.
 *
 * A deployment wired to the Motify API (MOTIFY_API_URL) generates through it,
 * where every request is priced and held against the account's credits. The
 * direct route checks only that a session exists and charges nothing, so on
 * such a deployment it would hand anyone signed in free generations on our
 * provider key. It is served only to the self-hosted editor, which has no
 * Motify API, or where an operator turns it on with DIRECT_AI_GENERATION=on.
 */
export function directGenerationServed(env: EnvSource): boolean {
  if ((env["DIRECT_AI_GENERATION"] ?? "").trim().toLowerCase() === "on")
    return true;
  return motifySessionApiUrl(env) === "";
}
