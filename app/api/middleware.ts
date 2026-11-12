import { initTRPC } from "@trpc/server";
import superjson from "superjson";
import type { TrpcContext } from "./context";
import { getDemoWorkspace } from "./services/audit";

const t = initTRPC.context<TrpcContext>().create({
  transformer: superjson,
  errorFormatter({ shape, error }) {
    const isProduction = process.env.NODE_ENV === "production";
    const isInternalError = error.code === "INTERNAL_SERVER_ERROR";

    if (isInternalError) {
      console.error("[server error]", error);
    }

    return {
      ...shape,
      data: {
        ...shape.data,
        stack: isProduction ? undefined : shape.data.stack,
      },
      message:
        isProduction && isInternalError
          ? "An unexpected internal server error occurred."
          : shape.message,
    };
  },
});

export const createRouter = t.router;
export const publicQuery = t.procedure;
export const publicProcedure = t.procedure;

export const requireWorkspace = t.middleware(async (opts) => {
  const { ctx, next } = opts;
  const workspace = ctx.workspace ?? (await getDemoWorkspace());
  return next({
    ctx: {
      ...ctx,
      workspace,
    },
  });
});

export const workspaceProcedure = t.procedure.use(requireWorkspace);
export const workspaceQuery = workspaceProcedure;
