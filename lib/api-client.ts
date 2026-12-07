function getErrorMessage(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (Array.isArray(value)) {
    const messages = value.filter((item): item is string => typeof item === "string");
    return messages.length ? messages.join(" ") : undefined;
  }
  if (typeof value !== "object" || value === null) return undefined;
  if ("message" in value && typeof value.message === "string") {
    return value.message;
  }

  const fieldMessages = Object.values(value)
    .flatMap((item) => Array.isArray(item) ? item : [item])
    .filter((item): item is string => typeof item === "string");
  return fieldMessages.length ? fieldMessages.join(" ") : undefined;
}

export async function readApiJson(
  response: Response,
): Promise<Record<string, unknown>> {
  const text = await response.text();
  let payload: unknown;

  try {
    payload = JSON.parse(text);
  } catch {
    const description = text.trim()
      ? "The server returned an unreadable response."
      : "The server returned an empty response.";
    throw new Error(
      response.ok
        ? description
        : `${description} (HTTP ${response.status}).`,
    );
  }

  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    throw new Error("The server returned an unexpected response.");
  }

  const body = payload as Record<string, unknown>;
  if (!response.ok) {
    const message = getErrorMessage(body.error);
    throw new Error(message ?? `The request failed (HTTP ${response.status}).`);
  }
  return body;
}
