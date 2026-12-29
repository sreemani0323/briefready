// Runs the app with a throwaway in-memory database, for browser tests and local tries.
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { spawn } from "node:child_process";

const db = await PGlite.create();
await new PGLiteSocketServer({ db, port: 54330, host: "127.0.0.1", maxConnections: 5 }).start();
const env = { ...process.env, DATABASE_URL: "postgres://postgres:postgres@127.0.0.1:54330/postgres" };
spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-p", "3000"], { stdio: "inherit", env }).on("exit", (code) => process.exit(code ?? 0));
