import dotenv from "dotenv";
dotenv.config();
import { createApp } from "./app";

const PORT = parseInt(process.env.PORT || "4000", 10);
const app = createApp();

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Damy ERP backend listening on port ${PORT} (${process.env.NODE_ENV || "development"})`);
});
