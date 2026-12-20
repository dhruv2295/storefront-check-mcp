import { App } from "@modelcontextprotocol/ext-apps";
import { createRoot } from "react-dom/client";
import { reportSchema } from "../src/model.js";
import { Comparison } from "./Comparison.js";

const host = new App({ name: "Storefront Check", version: "1.0.0" });
const root = createRoot(document.getElementById("app")!);
host.ontoolresult = result => {
  const parsed = reportSchema.safeParse(result.structuredContent);
  if (!parsed.success) {
    root.render(<p role="alert">Couldn’t display this check. See the text result for details.</p>);
    return;
  }
  root.render(<Comparison report={parsed.data} host={host} />);
};
host.onhostcontextchanged = context => {
  if (context.theme) document.documentElement.style.colorScheme = context.theme;
};
host.connect().then(() => {
  const theme = host.getHostContext()?.theme;
  if (theme) document.documentElement.style.colorScheme = theme;
}).catch(() => root.render(<p role="alert">Couldn’t connect to the chat.</p>));
