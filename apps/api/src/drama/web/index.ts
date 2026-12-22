// The web pages behind a share link, and what a browser and a TV need to play (VD-322).
import type { Controllers, Operation } from "../shared";
import { WebController } from "./routes";

export const CONTROLLERS: Controllers = [WebController];

const text = { type: "string" };
const inPath = (name: string) => [{ name, in: "path", required: true, schema: text }];
const page = (description: string) => ({ description, content: { "text/html": { schema: text } } });
export const OPERATIONS: readonly Operation[] = [
  {
    method: "get",
    path: "/api/v1/public/web/s/{code}",
    operationId: "getSharePage",
    summary:
      "The web page behind a share link, the same for everyone; the edge shows it at /s/<code>",
    parameters: inPath("code"),
    responses: {
      "200": page("Cover, title and the free episodes of the drama"),
      "404": page("Nobody ever had this code, or it never went out"),
      "410": page("It is gone; the page says why and not what it was"),
      "503": page("Try again in a few seconds"),
    },
  },
  {
    method: "get",
    path: "/api/v1/public/web/{file}",
    operationId: "getWebFile",
    summary: "A file of the web pages, a script or the sign; its name holds the hash of its text",
    parameters: inPath("file"),
    responses: {
      "200": {
        description: "The file",
        content: { "text/javascript": { schema: text }, "image/svg+xml": { schema: text } },
      },
      "404": page("No such file"),
    },
  },
];
