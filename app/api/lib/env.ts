import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value && process.env.NODE_ENV === "production") {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value ?? "";
}

export const env = {
  appId: process.env.APP_ID || "ontos-demo",
  isProduction: process.env.NODE_ENV === "production",
  readOnly: true as const,
  databaseUrl: required("DATABASE_URL"),
  openOntologiesUrl:
    process.env.OPEN_ONTOLOGIES_URL ||
    `http://127.0.0.1:${process.env.OPEN_ONTOLOGIES_PORT || "8085"}`,
};
