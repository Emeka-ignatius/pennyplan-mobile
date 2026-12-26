import { createContext, useContext } from "react";

import type { Gate } from "./gate";

/** The gate the root layout worked out (gate.ts), for `app/index.tsx` and any screen that needs it. */
export const GateContext = createContext<Gate>("loading");
export const useGate = (): Gate => useContext(GateContext);
