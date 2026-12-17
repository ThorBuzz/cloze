import "server-only";

const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || "quecreator-22932";
const baseUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;

type FirestoreValue =
  | { nullValue: null }
  | { stringValue: string }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { timestampValue: string }
  | { mapValue: { fields: Record<string, FirestoreValue> } }
  | { arrayValue: { values: FirestoreValue[] } };

function toFirestoreValue(value: unknown): FirestoreValue {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === "string") return { stringValue: value };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toFirestoreValue) } };
  if (typeof value === "object") return { mapValue: { fields: Object.fromEntries(Object.entries(value).map(([key, item]) => [key, toFirestoreValue(item)])) } };
  return { stringValue: String(value) };
}

function fromFirestoreValue(value: FirestoreValue): unknown {
  if ("nullValue" in value) return null;
  if ("stringValue" in value) return value.stringValue;
  if ("booleanValue" in value) return value.booleanValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return value.doubleValue;
  if ("timestampValue" in value) return value.timestampValue;
  if ("arrayValue" in value) return (value.arrayValue.values ?? []).map(fromFirestoreValue);
  if ("mapValue" in value) return Object.fromEntries(Object.entries(value.mapValue.fields ?? {}).map(([key, item]) => [key, fromFirestoreValue(item)]));
  return undefined;
}

async function request(idToken: string, path: string, init: RequestInit = {}) {
  const response = await fetch(`${baseUrl}/${path.replace(/^\//, "")}`, {
    ...init,
    headers: {
      authorization: `Bearer ${idToken}`,
      "content-type": "application/json",
      ...init.headers,
    },
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Firestore REST failed (${response.status}): ${text}`);
  }
  if (response.status === 204) return null;
  return response.json();
}

function documentData(document: { fields?: Record<string, FirestoreValue> }) {
  return Object.fromEntries(Object.entries(document.fields ?? {}).map(([key, value]) => [key, fromFirestoreValue(value)]));
}

class RestDocumentSnapshot {
  constructor(private idToken: string, public exists: boolean, public id: string, public path: string, private document: { fields?: Record<string, FirestoreValue> } | null) {}
  data() { return this.document ? documentData(this.document) : undefined; }
  get(field: string) { return this.data()?.[field]; }
  async set(data: Record<string, unknown>) {
    const fields = Object.fromEntries(Object.entries(data).map(([key, value]) => [key, toFirestoreValue(value)]));
    await request(this.idToken, `${this.path}?${Object.keys(data).map((field) => `updateMask.fieldPaths=${encodeURIComponent(field)}`).join("&")}`, { method: "PATCH", body: JSON.stringify({ fields }) });
  }
  async delete() { await request(this.idToken, this.path, { method: "DELETE" }); }
}

class RestDocumentRef {
  constructor(private idToken: string, public path: string) {}
  get id() { return this.path.split("/").pop() ?? this.path; }
  collection(collectionId: string) { return new RestCollectionRef(this.idToken, `${this.path}/${collectionId}`); }
  async get() {
    try {
      const document = await request(this.idToken, this.path) as { fields?: Record<string, FirestoreValue> };
      return new RestDocumentSnapshot(this.idToken, true, this.id, this.path, document);
    } catch (error) {
      if (error instanceof Error && error.message.includes("(404)")) return new RestDocumentSnapshot(this.idToken, false, this.id, this.path, null);
      throw error;
    }
  }
  async set(data: Record<string, unknown>, options?: { merge?: boolean }) {
    const fields = Object.fromEntries(Object.entries(data).map(([key, value]) => [key, toFirestoreValue(value)]));
    const urlPath = this.path;
    const params = options?.merge ? `?${Object.keys(data).map((field) => `updateMask.fieldPaths=${encodeURIComponent(field)}`).join("&")}` : "";
    await request(this.idToken, `${urlPath}${params}`, { method: "PATCH", body: JSON.stringify({ fields }) });
  }
  async delete() { await request(this.idToken, this.path, { method: "DELETE" }); }
}

class RestQuerySnapshot {
  constructor(public docs: RestDocumentSnapshot[]) {}
}

class RestCollectionRef {
  constructor(private idToken: string, public path: string) {}
  collection(collectionId: string) { return new RestCollectionRef(this.idToken, `${this.path}/${collectionId}`); }
  doc(id: string) { return new RestDocumentRef(this.idToken, `${this.path}/${id}`); }
  async get() {
    const response = await request(this.idToken, this.path) as { documents?: Array<{ name: string; fields?: Record<string, FirestoreValue> }> };
    const docs = (response.documents ?? []).map((document) => {
      const id = document.name.split("/").pop() ?? "";
      const path = document.name.split("/documents/")[1] ?? document.name;
      return new RestDocumentSnapshot(this.idToken, true, id, path, document);
    });
    return new RestQuerySnapshot(docs);
  }
  where(field: string, operator: "==", value: unknown) {
    const firestoreOperator = operator === "==" ? "EQUAL" : "EQUAL";
    return new RestFilteredCollection(this.idToken, this.path, field, firestoreOperator, value);
  }
  async select() { return this.get(); }
}

class RestFilteredCollection {
  constructor(private idToken: string, private path: string, private field: string, private operator: string, private value: unknown) {}
  async get() {
    const parentPath = this.path.split("/").slice(0, -1).join("/");
    const response = await request(this.idToken, `${parentPath}:runQuery`, {
      method: "POST",
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: this.path.split("/").pop() }],
          where: { fieldFilter: { field: { fieldPath: this.field }, op: this.operator, value: toFirestoreValue(this.value) } },
        },
      }),
    }) as Array<{ document?: { name: string; fields?: Record<string, FirestoreValue> } }>;
    const docs = response.filter((row) => row.document).map((row) => {
      const document = row.document!;
      const id = document.name.split("/").pop() ?? "";
      const path = document.name.split("/documents/")[1] ?? document.name;
      return new RestDocumentSnapshot(this.idToken, true, id, path, document);
    });
    return new RestQuerySnapshot(docs);
  }
}

export function firestoreForToken(idToken: string) {
  return {
    collection(path: string) { return new RestCollectionRef(idToken, path); },
  };
}
