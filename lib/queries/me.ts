import { useQuery } from "@tanstack/react-query";

import { api, unwrap } from "@/lib/query/api";
import { keys } from "@/lib/query/keys";

/** GET /v1/me: who is signed in, their name, language and income pattern. The query, apart, so it can be tested. */
export const meQuery = {
  queryKey: keys.me,
  queryFn: () => unwrap(api.GET("/v1/me")),
  retry: 1,
};

/** GET /v1/me as a hook. Components use this, never `api` itself. */
export const useMe = () => useQuery(meQuery);
