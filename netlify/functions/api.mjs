import serverless from "serverless-http";
import { app } from "../lib/app.mjs";

export const handler = serverless(app);
