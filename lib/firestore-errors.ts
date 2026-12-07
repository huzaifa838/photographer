
export const FIRESTORE_INDEX_MESSAGE =
  "Some gallery views are unavailable until the site owner deploys the Firestore indexes.";

export function isMissingFirestoreIndexError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  if (!("code" in error) || !("message" in error)) {
    return false;
  }

  const code = error.code;
  const message = error.message;

  const normalizedCode =
    typeof code === "string"
      ? code.toLowerCase().replace(/_/g, "-")
      : code === 9
        ? "9"
        : "";

  return (
    (normalizedCode === "9" ||
      normalizedCode === "failed-precondition") &&
    typeof message === "string" &&
    /query requires an index/i.test(message)
  );
}
