import type { FetchCreateContextFnOptions } from "@trpc/server/adapters/fetch";
import type { Workspace } from "@db/schema";

export type DemoViewer = {
  id: number;
  email: string;
  name: string;
  role: "viewer";
};

export const DEMO_VIEWER: DemoViewer = {
  id: 0,
  email: "viewer@acme.example",
  name: "Demo Viewer",
  role: "viewer",
};

export type TrpcContext = {
  req: Request;
  resHeaders: Headers;
  user: DemoViewer;
  workspace?: Workspace;
  readOnly: true;
};

export async function createContext(
  opts: FetchCreateContextFnOptions,
): Promise<TrpcContext> {
  return {
    req: opts.req,
    resHeaders: opts.resHeaders,
    user: DEMO_VIEWER,
    readOnly: true,
  };
}
