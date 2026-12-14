import { app } from "./lib/app.mjs";

const port = Number(process.env.PORT || 8010);
app.listen(port, () => {
  console.log(`DocuMind Node API listening on http://127.0.0.1:${port}`);
});
