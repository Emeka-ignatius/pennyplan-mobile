import { useEffect } from "react";

import type { MeResponse } from "@/lib/auth/types";
import { langOf } from "@/lib/lang";
import { saveProfile } from "@/lib/offline-sync/owner";
import { getDb } from "@/lib/offline-sync/runtime";

import { getUserId, setProfile, type SessionState } from "./session";
import { startPhone, stopPhoneSync } from "./phone";

/**
 * Runs in the root layout. Once the session knows its user id: claim the phone and start the sync (phone.ts). When
 * GET /v1/me answers: remember the profile for offline use (`saveProfile`, only once the phone is theirs) and keep the
 * session's email current. When the session ends or changes: stop the sync (nothing is deleted).
 */
export function useSignedInWork(session: SessionState, me: MeResponse | undefined, claimed: boolean): void {
  const userId = session.status === "signed-in" ? session.userId : null;

  useEffect(() => {
    if (!userId) return;
    let live = true;
    void getDb()
      .then((db) => (live ? startPhone(db, userId) : undefined))
      .catch(() => undefined);
    return () => {
      live = false;
      stopPhoneSync();
    };
  }, [userId]);

  useEffect(() => {
    if (!me || !claimed || me.id !== getUserId()) return;
    void setProfile(me.id, me.email);
    void getDb()
      .then((db) => saveProfile(db, { id: me.id, name: me.name, lang: langOf(me.language) }))
      .catch(() => undefined);
  }, [me, claimed]);
}
